const voices = [138, 191, 293, 256, 363, 168, 482, 110];

const pitch: Record<string, number> = {
  catA: 400, catB: 360, boss: 315, rice: 470, octopus: 590, bird: 720,
  duck: 205, fish: 290, pinata: 570, sweet: 260, chocolate: 180, chocolateB: 190,
};

const sfxFiles = {
  coinFlip: 'coin-flip.mp3',
  tnt: 'tnt.mp3',
  meow: 'meow.mp3',
  chest: 'chest.mp3',
  boing: 'boing.mp3',
  splash: 'splash.mp3',
  firework: 'firework.mp3',
  pop: 'pop.mp3',
  uiClick: 'ui-click.mp3',
  voiceBlip: 'voice-blip.mp3',
} as const;
export type SfxName = keyof typeof sfxFiles;

export class SoundEngine {
  private context?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private drone?: { output: GainNode; sources: OscillatorNode[] };
  private readonly buffers = new Map<SfxName, AudioBuffer>();
  private readonly failed = new Set<SfxName>();
  private loading?: Promise<void>;
  private nextCrackle = 0;
  private lastBlipTime = 0;

  muted = false;
  get audioContext() { return this.context; }
  get state(): AudioContextState | 'uninitialized' { return this.context?.state ?? 'uninitialized'; }
  get sfxStatus() {
    return {
      total: Object.keys(sfxFiles).length,
      loaded: this.buffers.size,
      failed: [...this.failed],
      names: [...this.buffers.keys()],
    };
  }

  unlock() {
    if (!this.context) {
      const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Audio) return;
      const ctx = this.context = new Audio();
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : .52;
      this.master.connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (this.context.state !== 'running') {
      void this.context.resume().catch(err => console.warn('[audio] resume failed', err));
    }
    void this.loadAll();
  }

  private loadAll() {
    const ctx = this.context;
    if (!ctx || this.loading) return this.loading;
    const entries = Object.entries(sfxFiles) as [SfxName, string][];
    this.loading = Promise.all(entries.map(async ([name, file]) => {
      try {
        const url = new URL('./audio/sfx/' + file, document.baseURI).href;
        const response = await fetch(url);
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const data = await response.arrayBuffer();
        const decoded = await ctx.decodeAudioData(data);
        this.buffers.set(name, decoded);
      } catch (err) {
        this.failed.add(name);
        console.warn('[sfx] load failed:', name, err);
      }
    })).then(() => {});
    return this.loading;
  }

  toggle() {
    this.unlock();
    this.muted = !this.muted;
    if (this.context && this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : .52, this.context.currentTime, .04);
  }

  private ensureRunning() {
    if (!this.context) this.unlock();
    else if (this.context.state !== 'running') void this.context.resume().catch(() => {});
  }

  private sample(name: SfxName, volume = .72, rate = 1): boolean {
    this.ensureRunning();
    if (!this.context || !this.master || this.muted) return false;
    const buf = this.buffers.get(name);
    if (!buf) return false;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buf;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain).connect(this.master);
    source.start();
    return true;
  }

  private tone(freq: number, duration: number, volume: number, type: OscillatorType = 'triangle', delay = 0, end = freq) {
    this.ensureRunning();
    if (!this.context || !this.master || this.muted) return;
    const t = this.context.currentTime + delay;
    const osc = this.context.createOscillator(), gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + duration);
    gain.gain.setValueAtTime(.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration);
  }

  private crackle(freq: number, volume: number, duration: number) {
    this.ensureRunning();
    if (!this.context || !this.master || !this.noise || this.muted) return;
    const t = this.context.currentTime;
    const source = this.context.createBufferSource(), filter = this.context.createBiquadFilter(), gain = this.context.createGain();
    source.buffer = this.noise;
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(t, Math.random() * .7, duration);
  }

  blip(voice: number, index: number) {
    this.ensureRunning();
    if (this.context) {
      if (this.context.currentTime - this.lastBlipTime < .048) return;
      this.lastBlipTime = this.context.currentTime;
    }
    if (this.sample('voiceBlip', .24, .88 + (voice % 5) * .08 + (index % 3) * .03)) return;
    const f = voices[voice % voices.length] * (1 + (index % 3) * .035);
    this.tone(f, .045, .043, voice % 2 ? 'square' : 'triangle');
  }

  play(kind: 'tap' | 'catch' | 'kick' | 'alert' | 'flip' | 'land' | 'party') {
    this.ensureRunning();
    switch (kind) {
      case 'tap':
        if (!this.sample('uiClick', .55)) this.tone(265, .09, .09, 'triangle', 0, 420);
        break;
      case 'catch':
        if (!this.sample('pop', .75, 1.05)) [392, 493.88, 587.33, 784].forEach((f, i) => this.tone(f, .33, .11, 'triangle', i * .045));
        break;
      case 'kick':
        if (!this.sample('tnt', .72)) { this.tone(660, .26, .12, 'square', 0, 63); this.crackle(950, .17, .10); }
        break;
      case 'alert':
        this.tone(73, .53, .15, 'sawtooth'); this.tone(77, .57, .09);
        break;
      case 'flip':
        if (!this.sample('coinFlip', .78)) {
          this.tone(816, .51, .19, 'sine', 0, 541);
          this.tone(1777, .32, .10, 'triangle', 0, 1353);
          this.tone(2471, .29, .07, 'sine', .02, 1960);
          this.crackle(3100, .26, .05);
        }
        break;
      case 'land':
        if (!this.sample('boing', .62, .92)) { this.tone(104, .23, .21, 'sine', 0, 48); this.crackle(430, .24, .17); }
        break;
      case 'party':
        if (!this.sample('firework', .85)) [262, 330, 392, 523, 659].forEach((f, i) => this.tone(f, .56, .105, 'triangle', i * .10));
        break;
    }
  }

  tension(on: boolean) {
    this.ensureRunning();
    const ctx = this.context;
    if (!ctx || !this.master) return;
    if (!on && this.drone) {
      const { output, sources } = this.drone;
      output.gain.setTargetAtTime(.0001, ctx.currentTime, .15);
      for (const source of sources) source.stop(ctx.currentTime + .75);
      const last = sources.at(-1);
      if (last) last.onended = () => output.disconnect();
      this.drone = undefined;
    }
    if (!on || this.drone) return;
    const filter = ctx.createBiquadFilter(), output = ctx.createGain(), reverb = ctx.createConvolver();
    const impulse = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .8), ctx.sampleRate);
    const samples = impulse.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3 * .09;
    reverb.buffer = impulse;
    filter.frequency.value = 145;
    filter.connect(output);
    filter.connect(reverb).connect(output);
    output.gain.setValueAtTime(.0001, ctx.currentTime);
    output.gain.setTargetAtTime(.12, ctx.currentTime, .25);
    output.connect(this.master);
    const sources = [49, 50.25, 73.4].map(frequency => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth'; osc.frequency.value = frequency; osc.connect(filter); osc.start();
      return osc;
    });
    this.drone = { output, sources };
  }

  creature(id: string, action: 'tap' | 'grab' | 'land' | 'void' | 'respawn') {
    this.ensureRunning();
    if (action === 'void') { this.tone(785, .48, .080, 'sine', 0, 119); return; }
    if (action === 'respawn') { this.tone(680, .21, .052, 'sine', 0, 1100); return; }

    const f = pitch[id];
    if (!f) { if (action === 'tap') this.play('tap'); return; }
    if (action === 'land') {
      const ok = (id === 'fish' || id === 'octopus')
        ? this.sample('splash', .68)
        : this.sample('boing', .58, id === 'pinata' ? 1.12 : .98);
      if (ok) return;
      this.tone(f * .6, .23, .14, 'sine', 0, Math.max(46, f * .16));
      this.crackle(id === 'fish' ? 1180 : 590, .085, .13);
      return;
    }

    const lift = action === 'grab' ? 1.08 : 1;
    let played = false;
    if (id === 'catA' || id === 'catB' || id === 'boss') {
      const base = id === 'catA' ? 1.06 : id === 'catB' ? .96 : .86;
      played = this.sample('meow', .68, base * lift);
    } else if (id === 'fish' || id === 'octopus') {
      played = this.sample('splash', .64, action === 'grab' ? 1.12 : 1);
    } else {
      const rate = (.9 + (f - 200) / 1400) * (action === 'grab' ? 1.1 : 1);
      played = this.sample('pop', .66, rate);
    }
    if (played) return;

    const synthLift = action === 'grab' ? 1.25 : 1;
    if (id === 'pinata') this.crackle(1700, .19, .11);
    if (id === 'bird') this.crackle(2150, .080, .055);
    if (id === 'fish' || id === 'octopus') this.tone(f * 1.5 * synthLift, .12, .065, 'sine', .09, f * .83);
    this.tone(f * synthLift, id === 'duck' ? .13 : .19, .11, id === 'duck' ? 'sawtooth' : 'triangle', 0, f * (id === 'rice' ? 1.65 : .63));
  }

  wood() {
    this.ensureRunning();
    if (this.sample('chest', .75)) return;
    this.crackle(460, .15, .12);
    this.tone(95, .16, .11, 'triangle', 0, 69);
  }

  update() {
    const ctx = this.context;
    if (!ctx || this.muted || ctx.state !== 'running' || ctx.currentTime < this.nextCrackle) return;
    this.nextCrackle = ctx.currentTime + .25 + Math.random() * .85;
    this.crackle(560 + Math.random() * 540, .025, .045 + Math.random() * .08);
  }
}
