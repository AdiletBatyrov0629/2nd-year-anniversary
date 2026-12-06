const blipNotes = [180, 215, 250, 232, 276, 196, 294, 168];

const SFX_KEYS = [
  'coin-flip',
  'tnt',
  'meow',
  'cat-ginger',
  'murr_tiho',
  'onigiri',
  'fish',
  'jelly',
  'bird1',
  'bird2',
  'duck',
  'eat',
  'burp',
  'chest',
  'boing',
  'splash',
  'firework',
  'pop',
  'ui-click',
] as const;

export type SfxKey = typeof SFX_KEYS[number];
export type SoundKind = 'tap' | 'catch' | 'kick' | 'alert' | 'flip' | 'land' | 'party' | 'tnt' | 'firework' | 'eat' | 'burp';

const COOLDOWN_MS: Record<SfxKey, number> = {
  'ui-click': 65,
  'pop': 65,
  'meow': 110,
  'cat-ginger': 110,
  'murr_tiho': 150,
  'onigiri': 110,
  'fish': 110,
  'jelly': 110,
  'bird1': 110,
  'bird2': 110,
  'duck': 110,
  'eat': 95,
  'burp': 140,
  'boing': 110,
  'splash': 110,
  'chest': 110,
  'coin-flip': 160,
  'tnt': 160,
  'firework': 160,
};

const CREATURE_RATE: Record<string, number> = {
  catA: 1.0,
  catB: 1.12,
  rice: 1.0,
  octopus: 1.0,
  bird: 1.0,
  duck: 1.0,
  fish: 1.0,
  boss: .94,
  sweet: 1.08,
  chocolate: .80,
  chocolateB: .76,
};

const MASTER_LEVEL = .88;
const MAX_PER_KEY = 2;
const MAX_TOTAL_VOICES = 6;
const STEAL_FADE_SEC = .025;
const MUTE_FADE_SEC = .22;
const PURR_FADE_SEC = .22;
const BLIP_COOLDOWN_MS = 55;

type ActiveVoice = {
  key: SfxKey;
  source: AudioBufferSourceNode;
  gain: GainNode;
  startedAt: number;
  stopping: boolean;
};

export class SoundEngine {
  private context?: AudioContext;
  private master?: GainNode;
  private compressor?: DynamicsCompressorNode;
  private bgmBus?: GainNode;
  private sfxBus?: GainNode;
  private blipFilter?: BiquadFilterNode;
  private drone?: { output: GainNode; sources: OscillatorNode[] };
  private purrLoop?: { source: AudioBufferSourceNode; gain: GainNode };
  private purrWanted = false;

  private readonly buffers = new Map<SfxKey, AudioBuffer>();
  private readonly lastPlayed = new Map<SfxKey, number>();
  private readonly voices: ActiveVoice[] = [];
  private loadingStarted = false;
  private lastBlip = 0;

  muted = false;
  get audioContext() { return this.context; }
  get bgmInput() { return this.bgmBus; }
  get state(): AudioContextState | 'uninitialized' { return this.context?.state ?? 'uninitialized'; }
  get loadedCount() { return this.buffers.size; }
  get totalSfxCount() { return SFX_KEYS.length; }
  get activeVoiceCount() { return this.voices.length; }

  unlock() {
    if (!this.context) {
      const AudioCtor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      const ctx = this.context = new AudioCtor();
      const now = ctx.currentTime;

      // Master bus: bgmBus + sfxBus -> DynamicsCompressor (soft limiter) -> master -> destination
      const master = this.master = ctx.createGain();
      master.gain.setValueAtTime(.0001, now);
      master.gain.linearRampToValueAtTime(this.muted ? .0001 : MASTER_LEVEL, now + .18);
      master.connect(ctx.destination);

      const comp = this.compressor = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-12, now);
      comp.knee.setValueAtTime(18, now);
      comp.ratio.setValueAtTime(6, now);
      comp.attack.setValueAtTime(.003, now);
      comp.release.setValueAtTime(.15, now);
      comp.connect(master);

      const bgm = this.bgmBus = ctx.createGain();
      bgm.gain.setValueAtTime(1, now);
      bgm.connect(comp);

      const sfx = this.sfxBus = ctx.createGain();
      sfx.gain.setValueAtTime(.92, now);
      sfx.connect(comp);

      const blipFilter = this.blipFilter = ctx.createBiquadFilter();
      blipFilter.type = 'lowpass';
      blipFilter.frequency.setValueAtTime(850, now);
      blipFilter.Q.setValueAtTime(.7, now);
      blipFilter.connect(sfx);
    }

    if (this.context.state !== 'running') {
      void this.context.resume().catch(err => console.warn('[audio] resume failed', err));
    }

    if (!this.loadingStarted) {
      this.loadingStarted = true;
      this.preloadAll();
    }
  }

  private preloadAll() {
    const ctx = this.context;
    if (!ctx) return;
    for (const key of SFX_KEYS) {
      const url = new URL(`./audio/sfx/${key}.mp3`, document.baseURI).href;
      void fetch(url)
        .then(res => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        })
        .then(buf => ctx.decodeAudioData(buf))
        .then(decoded => {
          this.buffers.set(key, decoded);
          if (key === 'murr_tiho' && this.purrWanted && !this.purrLoop) this.startPurrLoop();
        })
        .catch(err => console.warn(`[audio] failed to load sfx "${key}":`, err));
    }
  }

  toggle() {
    this.unlock();
    this.muted = !this.muted;
    if (this.context && this.master) {
      const now = this.context.currentTime;
      const g = this.master.gain;
      const current = Math.max(.0001, g.value);
      g.cancelScheduledValues(now);
      g.setValueAtTime(current, now);
      g.linearRampToValueAtTime(this.muted ? .0001 : MASTER_LEVEL, now + MUTE_FADE_SEC);
    }
  }

  private ensureRunning() {
    if (!this.context) this.unlock();
    else if (this.context.state !== 'running') void this.context.resume().catch(() => { });
  }

  private stealVoice(voice: ActiveVoice) {
    if (voice.stopping || !this.context) return;
    voice.stopping = true;
    const now = this.context.currentTime;
    const g = voice.gain.gain;
    const cur = Math.max(.0001, g.value);
    g.cancelScheduledValues(now);
    g.setValueAtTime(cur, now);
    g.linearRampToValueAtTime(.0001, now + STEAL_FADE_SEC);
    try {
      voice.source.stop(now + STEAL_FADE_SEC + .005);
    } catch {
      // already stopped
    }
    const idx = this.voices.indexOf(voice);
    if (idx >= 0) this.voices.splice(idx, 1);
  }

  private trigger(key: SfxKey, volume = .72, baseRate = 1, rateMin = .95, rateMax = 1.06) {
    this.ensureRunning();
    const ctx = this.context;
    if (!ctx || !this.sfxBus || this.muted) return;
    const buffer = this.buffers.get(key);
    if (!buffer) return;

    const nowMs = performance.now();
    const last = this.lastPlayed.get(key) ?? -Infinity;
    if (nowMs - last < COOLDOWN_MS[key]) return;
    this.lastPlayed.set(key, nowMs);

    const sameKey = this.voices.filter(v => v.key === key && !v.stopping);
    if (sameKey.length >= MAX_PER_KEY) this.stealVoice(sameKey[0]);
    if (this.voices.length >= MAX_TOTAL_VOICES) this.stealVoice(this.voices[0]);

    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const rateJitter = rateMin + Math.random() * (rateMax - rateMin);
    const volJitter = .92 + Math.random() * .16;
    source.playbackRate.setValueAtTime(Math.max(.55, Math.min(1.65, baseRate * rateJitter)), now);

    const gain = ctx.createGain();
    const peak = Math.min(1, Math.max(.02, volume * volJitter));
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + .008);

    source.connect(gain).connect(this.sfxBus);
    const voice: ActiveVoice = { key, source, gain, startedAt: now, stopping: false };
    this.voices.push(voice);

    source.onended = () => {
      const idx = this.voices.indexOf(voice);
      if (idx >= 0) this.voices.splice(idx, 1);
      gain.disconnect();
    };
    source.start(now);
  }

  private startPurrLoop() {
    const ctx = this.context;
    const buffer = this.buffers.get('murr_tiho');
    if (!ctx || !this.sfxBus || !buffer || this.purrLoop) return;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.linearRampToValueAtTime(.55, now + PURR_FADE_SEC);
    source.connect(gain).connect(this.sfxBus);
    source.start(now);
    this.purrLoop = { source, gain };
  }

  setPurr(on: boolean) {
    this.purrWanted = on;
    if (on) {
      this.ensureRunning();
      if (!this.muted) this.startPurrLoop();
      return;
    }
    if (this.purrLoop && this.context) {
      const { source, gain } = this.purrLoop;
      this.purrLoop = undefined;
      const now = this.context.currentTime;
      const cur = Math.max(.0001, gain.gain.value);
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(cur, now);
      gain.gain.linearRampToValueAtTime(.0001, now + PURR_FADE_SEC);
      source.onended = () => gain.disconnect();
      try {
        source.stop(now + PURR_FADE_SEC + .03);
      } catch {
        // already stopped
      }
    }
  }

  blip(voice: number, index: number) {
    this.ensureRunning();
    const ctx = this.context;
    if (!ctx || !this.blipFilter || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastBlip < BLIP_COOLDOWN_MS) return;
    this.lastBlip = nowMs;

    const now = ctx.currentTime;
    const freq = blipNotes[voice % blipNotes.length] * (1 + (index % 3) * .028);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(.0001, now);
    gain.gain.linearRampToValueAtTime(.032, now + .006);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .034);

    osc.connect(gain).connect(this.blipFilter);
    osc.onended = () => gain.disconnect();
    osc.start(now);
    osc.stop(now + .038);
  }

  play(kind: SoundKind) {
    this.ensureRunning();
    switch (kind) {
      case 'tap': this.trigger('ui-click', .56, 1.0); break;
      case 'catch': this.trigger('pop', .72, 1.14); break;
      case 'kick': this.trigger('boing', .74, .96); break;
      case 'alert': this.trigger('pop', .50, .94); break;
      case 'flip': this.trigger('coin-flip', .86, 1.0); break;
      case 'land': this.trigger('ui-click', .62, .64); break;
      case 'party': this.trigger('firework', .78, 1.04); break;
      case 'firework': this.trigger('firework', .72, 1.0); break;
      case 'tnt': this.trigger('tnt', .80, 1.0); break;
      case 'eat': this.trigger('eat', .78, 1.0); break;
      case 'burp': this.trigger('burp', .80, 1.0); break;
    }
  }

  splash() {
    this.trigger('splash', .68, 1.0);
  }

  wood() {
    this.trigger('chest', .74, 1.0);
  }

  playWispChime() {
    this.ensureRunning();
    const ctx = this.context;
    if (!ctx || !this.sfxBus || this.muted) return;
    const now = ctx.currentTime;
    const freqs = [783.99, 1046.5];
    freqs.forEach((f, i) => {
      const t = now + i * .045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * (.97 + Math.random() * .06), t);
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.linearRampToValueAtTime(.075, t + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, t + .32);
      osc.connect(gain).connect(this.sfxBus!);
      osc.onended = () => gain.disconnect();
      osc.start(t);
      osc.stop(t + .35);
    });
  }

  campfireChime(level: number) {
    this.ensureRunning();
    const ctx = this.context;
    if (!ctx || !this.sfxBus || this.muted) return;
    const scale = [523.25, 587.33, 659.25, 783.99, 1046.5];
    const base = scale[Math.min(scale.length - 1, Math.max(0, level - 1))];
    const now = ctx.currentTime;
    const notes = level >= 5 ? [base, base * 1.25, base * 1.5] : [base, base * 1.5];
    notes.forEach((f, i) => {
      const t = now + i * .04;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.linearRampToValueAtTime(level >= 5 ? .095 : .07, t + .01);
      gain.gain.exponentialRampToValueAtTime(.0001, t + (level >= 5 ? .48 : .28));
      osc.connect(gain).connect(this.sfxBus!);
      osc.onended = () => gain.disconnect();
      osc.start(t);
      osc.stop(t + .52);
    });
  }

  private playUnicornSparkle() {
    const ctx = this.context;
    if (!ctx || !this.sfxBus || this.muted) return;
    const now = ctx.currentTime;
    [987.77, 1318.5].forEach((f, i) => {
      const t = now + i * .04;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.linearRampToValueAtTime(.048, t + .01);
      gain.gain.exponentialRampToValueAtTime(.0001, t + .22);
      osc.connect(gain).connect(this.sfxBus!);
      osc.onended = () => gain.disconnect();
      osc.start(t);
      osc.stop(t + .25);
    });
  }

  moonChime(phase: number) {
    this.ensureRunning();
    const ctx = this.context;
    if (!ctx || !this.sfxBus || this.muted) return;
    const now = ctx.currentTime;
    const notes = phase === 4 ? [523.25, 659.25, 987.77] : [440, 587.33, 880];
    notes.forEach((freq, idx) => {
      const start = now + idx * .055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * (1 + phase * .02), start);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.linearRampToValueAtTime(.055, start + .018);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .42);
      osc.connect(gain).connect(this.sfxBus!);
      osc.onended = () => gain.disconnect();
      osc.start(start);
      osc.stop(start + .45);
    });
  }

  creature(id: string, action: 'tap' | 'grab' | 'land' | 'void' | 'respawn') {
    this.ensureRunning();
    if (action === 'void') { this.trigger('boing', .54, .74); return; }
    if (action === 'respawn') { this.trigger('pop', .54, 1.18); return; }
    if (action === 'land') {
      if (id === 'fish') this.trigger('splash', .64, 1.02);
      else this.trigger('pop', .42, .78);
      return;
    }
    const lift = action === 'grab' ? 1.06 : 1;
    const baseRate = (CREATURE_RATE[id] ?? 1) * lift;
    switch (id) {
      case 'catA':
        // Pharaoh ONLY plays meow.mp3 on short tap (0.90..1.12 pitch); holding plays murr_tiho loop without meow!
        if (action === 'tap') this.trigger('meow', .76, 1.0, .90, 1.12);
        return;
      case 'catB':
        // Ginger cat uses its own classic cat-ginger.mp3, completely separate from Pharaoh!
        this.trigger('cat-ginger', .72, baseRate);
        return;
      case 'rice':
        this.trigger('onigiri', .72, baseRate);
        return;
      case 'fish':
        this.trigger('fish', .72, baseRate);
        return;
      case 'octopus':
        this.trigger('jelly', .72, baseRate);
        return;
      case 'bird':
        this.trigger(Math.random() < .5 ? 'bird1' : 'bird2', .72, baseRate);
        return;
      case 'duck':
        this.trigger('duck', .72, baseRate);
        return;
      case 'boss':
        // Bright sparkly magical unicorn bounce (1.22..1.35) + gentle sparkle shimmer
        this.trigger('boing', .60, 1.0, 1.22, 1.35);
        this.playUnicornSparkle();
        return;
      case 'sweet':
        // Warm gentle high pop (1.15..1.25)
        this.trigger('pop', .62, 1.0, 1.15, 1.25);
        return;
      case 'chocolate':
      case 'chocolateB':
        // Playful crisp pop (0.88..0.96), no spooky low ghast groan!
        this.trigger('pop', .64, 1.0, .88, .96);
        return;
      case 'wispA':
      case 'wispB':
        this.playWispChime();
        return;
      default:
        if (action === 'tap') this.trigger('ui-click', .54, 1.0);
    }
  }

  tension(on: boolean) {
    this.ensureRunning();
    const ctx = this.context;
    if (!ctx || !this.sfxBus) return;
    if (!on && this.drone) {
      const { output, sources } = this.drone;
      const now = ctx.currentTime;
      const cur = Math.max(.0001, output.gain.value);
      output.gain.cancelScheduledValues(now);
      output.gain.setValueAtTime(cur, now);
      output.gain.linearRampToValueAtTime(.0001, now + .35);
      for (const source of sources) source.stop(now + .38);
      const last = sources.at(-1);
      if (last) last.onended = () => output.disconnect();
      this.drone = undefined;
    }
    if (!on || this.drone) return;

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    const output = ctx.createGain();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(125, now);
    filter.connect(output);
    output.gain.setValueAtTime(.0001, now);
    output.gain.linearRampToValueAtTime(.075, now + .32);
    output.connect(this.sfxBus);

    const sources = [55, 82.41].map((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(filter);
      osc.start(now);
      return osc;
    });
    this.drone = { output, sources };
  }

  update() {
    // Clean, hiss-free soundscape.
  }
}
