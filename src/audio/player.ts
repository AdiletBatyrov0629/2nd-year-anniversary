import { playlist, trackUrl, type Station } from './playlist';

type Deck={media:HTMLAudioElement; gain?:GainNode};
const fadeSeconds=2.5;
const level=.46;

export class Player extends EventTarget {
  private readonly decks:Deck[]=[{media:new Audio()},{media:new Audio()}];
  private context?:AudioContext;
  private output?:GainNode;
  private active=0;
  private index=0;
  private timer=0;
  private generation=0;
  private pending=false;
  private attempted=false;
  private requestStation:Station='cozy';
  station:Station='cozy';
  muted=false;
  error=false;

  constructor() {
    super();
    for(const deck of this.decks) {
      deck.media.preload='none';
      deck.media.addEventListener('timeupdate',()=>{
        if(deck!==this.current) return;
        this.notify();
        const remaining=deck.media.duration-deck.media.currentTime;
        if(!this.pending && !this.timer && this.playing && remaining>0 && remaining<=fadeSeconds) this.next(1,remaining);
      });
      deck.media.addEventListener('ended',()=>{
        if(deck===this.current && !this.pending) this.next(1,0,true);
      });
    }
  }

  private get current() {return this.decks[this.active];}
  get track() {return playlist[this.station][this.index];}
  get playing() {return !this.current.media.paused && !this.current.media.ended;}
  get progress() {
    const audio=this.current.media;
    return Number.isFinite(audio.duration)&&audio.duration>0?audio.currentTime/audio.duration:0;
  }

  private notify() {this.dispatchEvent(new Event('change'));}

  bind(context?:AudioContext) {
    if(!context || this.context) return;
    this.context=context;
    this.output=context.createGain();
    this.output.gain.value=this.muted?0:level;
    this.output.connect(context.destination);
    for(const deck of this.decks) {
      deck.gain=context.createGain();
      context.createMediaElementSource(deck.media).connect(deck.gain);
      deck.gain.connect(this.output);
    }
  }

  firstGesture() {
    if(this.attempted) return;
    this.attempted=true;
    this.play();
  }

  setMuted(value:boolean) {
    this.muted=value;
    if(this.context && this.output) this.output.gain.setTargetAtTime(value?0:level,this.context.currentTime,.045);
    else for(const {media} of this.decks) media.muted=value;
    this.notify();
  }

  private stopFade() {
    window.clearTimeout(this.timer);this.timer=0;
    this.decks[1-this.active].media.pause();
    const gain=this.current.gain?.gain;
    if(gain && this.context) {
      gain.cancelScheduledValues(this.context.currentTime);
      gain.value=1;
    }
  }

  toggle() {
    this.attempted=true;
    if(this.playing || this.pending) {
      this.generation++;this.pending=false;
      this.stopFade();this.current.media.pause();this.notify();
    } else this.play();
  }

  private play() {
    const deck=this.current;
    if(!deck.media.getAttribute('src')) deck.media.src=trackUrl(this.track);
    this.error=false;
    const generation=++this.generation;
    this.pending=true;
    void deck.media.play().then(()=>{
      if(generation===this.generation) {this.pending=false;this.notify();}
    }).catch(()=>{
      if(generation===this.generation) {this.pending=false;this.error=true;this.notify();}
    });
  }

  next(direction:number,seconds=fadeSeconds,ended=false) {
    const list=playlist[this.station];
    this.change(this.station,(this.index+list.length+direction)%list.length,seconds,ended);
  }

  tune(station:Station) {
    if(station===this.requestStation) return;
    this.change(station,0,fadeSeconds);
  }

  private change(station:Station,index:number,seconds:number,ended=false) {
    this.requestStation=station;
    const play=this.playing || ended || this.pending;
    const previous=this.current;
    this.stopFade();
    const generation=++this.generation;
    this.error=false;
    if(!play) {
      this.station=station;this.index=index;
      previous.media.src=trackUrl(this.track);
      this.pending=false;this.notify();
      return;
    }

    const next=this.decks[1-this.active];
    next.media.src=trackUrl(playlist[station][index]);
    next.media.muted=this.muted && !this.context;
    if(next.gain && this.context) {
      next.gain.gain.cancelScheduledValues(this.context.currentTime);
      next.gain.gain.value=seconds>0?0:1;
    }
    this.pending=true;
    void next.media.play().then(()=>{
      if(generation!==this.generation) return;
      this.pending=false;
      this.station=station;this.index=index;this.active=1-this.active;
      const now=this.context?.currentTime??0;
      if(next.gain && previous.gain && seconds>0) {
        const outgoing=previous.gain.gain,incoming=next.gain.gain;
        outgoing.cancelScheduledValues(now);incoming.cancelScheduledValues(now);
        outgoing.setValueAtTime(1,now);incoming.setValueAtTime(0,now);
        outgoing.linearRampToValueAtTime(0,now+seconds);
        incoming.linearRampToValueAtTime(1,now+seconds);
        this.timer=window.setTimeout(()=>this.stopFade(),seconds*1000);
      } else previous.media.pause();
      this.notify();
    }).catch(()=>{
      if(generation!==this.generation) return;
      this.pending=false;this.requestStation=this.station;this.error=true;this.notify();
    });
  }
}
