const notes = [196,261.63,293.66,329.63,392,440,523.25];
const voices = [138,191,293,256,363,168,482,110];

export class SoundEngine {
  private context?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private drone?: { output: GainNode; sources: OscillatorNode[] };
  private nextBeat = 0;
  private beat = 0;
  muted = false;
  party = false;

  unlock() {
    if (!this.context) {
      const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Audio) return;
      const ctx = this.context = new Audio();
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : .48;
      this.master.connect(ctx.destination);
      this.noise = ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
  }

  toggle() {
    this.unlock();
    this.muted = !this.muted;
    if (this.context && this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : .48,this.context.currentTime,.04);
  }

  private tone(freq: number, duration: number, volume: number, type: OscillatorType = 'triangle', delay = 0, end = freq) {
    if (!this.context || !this.master || this.muted) return;
    const t = this.context.currentTime+delay;
    const osc = this.context.createOscillator(), gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq,t);
    osc.frequency.exponentialRampToValueAtTime(end,t+duration);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(volume,t+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t+duration);
  }

  private crackle(freq: number, volume: number, duration: number) {
    if (!this.context || !this.master || !this.noise || this.muted) return;
    const t=this.context.currentTime;
    const source=this.context.createBufferSource(), filter=this.context.createBiquadFilter(), gain=this.context.createGain();
    source.buffer=this.noise;
    filter.type='bandpass';
    filter.frequency.value=freq;
    gain.gain.setValueAtTime(volume,t);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(t,Math.random()*.7,duration);
  }

  blip(voice: number, index: number) {
    const f=voices[voice % voices.length]*(1+(index%3)*.035);
    this.tone(f,.045,.043,voice%2 ? 'square' : 'triangle');
  }

  play(kind: 'tap'|'catch'|'kick'|'alert'|'flip'|'land'|'party') {
    switch (kind) {
      case 'tap': this.tone(265,.09,.09,'triangle',0,420); break;
      case 'catch': [392,493.88,587.33,784].forEach((f,i)=>this.tone(f,.33,.11,'triangle',i*.045)); break;
      case 'kick': this.tone(660,.26,.12,'square',0,63); this.crackle(950,.17,.10); break;
      case 'alert': this.tone(73,.53,.15,'sawtooth'); this.tone(77,.57,.09); break;
      case 'flip':
        this.tone(816,.51,.19,'sine',0,541);
        this.tone(1777,.32,.10,'triangle',0,1353);
        this.tone(2471,.29,.07,'sine',.02,1960);
        this.crackle(3100,.26,.05); break;
      case 'land': this.tone(104,.23,.21,'sine',0,48); this.crackle(430,.24,.17); break;
      case 'party': [262,330,392,523,659].forEach((f,i)=>this.tone(f,.56,.105,'triangle',i*.10)); break;
    }
  }

  tension(on: boolean) {
    const ctx=this.context;
    if (!ctx || !this.master) return;
    if (!on && this.drone) {
      const {output,sources}=this.drone;
      output.gain.setTargetAtTime(.0001,ctx.currentTime,.15);
      for (const source of sources) source.stop(ctx.currentTime+.75);
      const last=sources.at(-1);
      if (last) last.onended=()=>output.disconnect();
      this.drone=undefined;
    }
    if (!on || this.drone) return;
    const filter=ctx.createBiquadFilter(), output=ctx.createGain(), reverb=ctx.createConvolver();
    const impulse=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.8),ctx.sampleRate);
    const samples=impulse.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=(Math.random()*2-1)*(1-i/samples.length)**3*.09;
    reverb.buffer=impulse;
    filter.frequency.value=145;
    filter.connect(output);
    filter.connect(reverb).connect(output);
    output.gain.setValueAtTime(.0001,ctx.currentTime);
    output.gain.setTargetAtTime(.12,ctx.currentTime,.25);
    output.connect(this.master);
    const sources=[49,50.25,73.4].map(frequency=>{
      const osc=ctx.createOscillator();
      osc.type='sawtooth'; osc.frequency.value=frequency; osc.connect(filter); osc.start();
      return osc;
    });
    this.drone={output,sources};
  }

  update() {
    if (!this.context || this.muted || this.drone || this.context.state!=='running') return;
    if (this.context.currentTime < this.nextBeat) return;
    const melody=[1,3,4,3,0,2,5,2,1,3,6,4,0,2,3,2];
    const beat=this.beat++;
    const f=notes[melody[beat%melody.length]];
    this.nextBeat=this.context.currentTime+(this.party ? .25:.62);
    this.tone(f,this.party ? .18:.50,this.party ? .10:.05,this.party?'square':'triangle');
    if (beat%2===0) this.tone(notes[beat%8<4?0:1]/2,.25,.065);
    if (Math.random()>.35) this.crackle(this.party?2400:860,.035,.08);
  }
}
