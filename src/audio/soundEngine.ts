const blipNotes = [180, 215, 250, 232, 276, 196, 294, 168];

const SFX_KEYS = [
  'coin-flip',
  'tnt',
  'meow',
  'chest',
  'boing',
  'splash',
  'firework',
  'pop',
  'ui-click',
] as const;

export type SfxKey = typeof SFX_KEYS[number];
export type SoundKind = 'tap' | 'catch' | 'kick' | 'alert' | 'flip' | 'land' | 'party' | 'tnt' | 'firework';

const COOLDOWN_MS: Record<SfxKey, number> = {
  'ui-click': 65,
  'pop': 65,
  'meow': 110,
  'boing': 110,
  'splash': 110,
  'chest': 110,
  'coin-flip': 160,
  'tnt': 160,
  'firework': 160,
};

const CREATURE_RATE: Record<string, number> = {
  catA: .95,
  catB: 1.07,
  rice: 1.22,
  octopus: 1.10,
  bird: 1.24,
  duck: .86,
  fish: 1.05,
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
        .then(decoded => { this.buffers.set(key, decoded); })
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

  private trigger(key: SfxKey, volume = .72, baseRate = 1) {
    this.ensureRunning();
    const ctx = this.context;
    if (!ctx || !this.sfxBus || this.muted) return;
    const buffer = this.buffers.get(key);
    if (!buffer) return;

    // Anti-spam per-sound cooldown
    const nowMs = performance.now();
    const last = this.lastPlayed.get(key) ?? -Infinity;
    if (nowMs - last < COOLDOWN_MS[key]) return;
    this.lastPlayed.set(key, nowMs);

    // Smooth voice stealing when per-key or global polyphony limit is reached
    const sameKey = this.voices.filter(v => v.key === key && !v.stopping);
    if (sameKey.length >= MAX_PER_KEY) this.stealVoice(sameKey[0]);
    if (this.voices.length >= MAX_TOTAL_VOICES) this.stealVoice(this.voices[0]);

    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    // Natural pitch variation (0.95..1.06) and subtle volume variation (+/- 8%)
    const rateJitter = .95 + Math.random() * .11;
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

    // Ultra-soft envelope: 6ms attack, 28ms release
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
      case 'alert': this.trigger('pop', .52, .74); break;
      case 'flip': this.trigger('coin-flip', .86, 1.0); break;
      case 'land': this.trigger('ui-click', .62, .64); break;
      case 'party': this.trigger('firework', .78, 1.04); break;
      case 'firework': this.trigger('firework', .72, 1.0); break;
      case 'tnt': this.trigger('tnt', .80, 1.0); break;
    }
  }

  splash() {
    this.trigger('splash', .68, 1.0);
  }

  wood() {
    this.trigger('chest', .74, 1.0);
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
    const baseRate = (CREATURE_RATE[id] ?? 1) * (action === 'grab' ? 1.07 : 1);
    if (id === 'catA' || id === 'catB' || id === 'rice') {
      this.trigger('meow', .68, baseRate);
      return;
    }
    if (id === 'fish') {
      this.trigger('splash', .56, baseRate);
      return;
    }
    if (CREATURE_RATE[id]) {
      this.trigger(action === 'grab' ? 'boing' : 'pop', .66, baseRate);
      return;
    }
    if (action === 'tap') this.trigger('ui-click', .54, 1.0);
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
    // Procedural white-noise campfire crackle removed for a clean, hiss-free soundscape.
  }
}
