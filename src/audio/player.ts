import { playlist, trackUrl, type Station } from './playlist';

type Deck = { media: HTMLAudioElement; gain?: GainNode };
const fadeSeconds = 2.5;
const level = .48;

export class Player extends EventTarget {
  private readonly decks: Deck[] = [{ media: new Audio() }, { media: new Audio() }];
  private context?: AudioContext;
  private output?: GainNode;
  private beforePlay?: () => void;
  private active = 0;
  private index = 0;
  private timer = 0;
  private generation = 0;
  private pending = false;
  private attempted = false;
  private requestStation: Station = 'cozy';
  station: Station = 'cozy';
  muted = false;
  blocked = false;
  error = false;

  constructor() {
    super();
    for (const deck of this.decks) {
      deck.media.preload = 'metadata';
      deck.media.crossOrigin = 'anonymous';
      deck.media.setAttribute('playsinline', '');
      deck.media.volume = level;
      deck.media.addEventListener('timeupdate', () => {
        if (deck !== this.current) return;
        this.notify();
        const dur = deck.media.duration;
        const remaining = dur - deck.media.currentTime;
        if (
          !this.pending && !this.timer && this.playing &&
          Number.isFinite(dur) && dur > fadeSeconds * 2 &&
          deck.media.currentTime > 1 && remaining > 0 && remaining <= fadeSeconds
        ) {
          this.next(1, remaining);
        }
      });
      deck.media.addEventListener('ended', () => {
        if (deck === this.current && !this.pending) this.next(1, 0, true);
      });
      deck.media.addEventListener('play', () => { if (deck === this.current) this.notify(); });
      deck.media.addEventListener('pause', () => { if (deck === this.current) this.notify(); });
    }
  }

  private get current() { return this.decks[this.active]; }
  get track() { return playlist[this.station][this.index]; }
  get playing() { return !this.current.media.paused && !this.current.media.ended; }
  get currentTime() { return this.current.media.currentTime; }
  get duration() { return this.current.media.duration; }
  get progress() {
    const audio = this.current.media;
    return Number.isFinite(audio.duration) && audio.duration > 0 ? audio.currentTime / audio.duration : 0;
  }

  private notify() { this.dispatchEvent(new Event('change')); }

  setUnlock(fn: () => void) {
    this.beforePlay = fn;
  }

  bind(context?: AudioContext) {
    if (!context || this.context) return;
    this.context = context;
    this.output = context.createGain();
    this.output.gain.value = this.muted ? 0 : level;
    this.output.connect(context.destination);
    for (const deck of this.decks) {
      deck.media.volume = 1;
      deck.media.muted = false;
      deck.gain = context.createGain();
      context.createMediaElementSource(deck.media).connect(deck.gain);
      deck.gain.connect(this.output);
    }
  }

  firstGesture() {
    if (this.attempted || this.playing || this.pending) return;
    this.attempted = true;
    this.play();
  }

  setMuted(value: boolean) {
    this.beforePlay?.();
    this.muted = value;
    if (this.context && this.output) this.output.gain.setTargetAtTime(value ? 0 : level, this.context.currentTime, .045);
    else for (const { media } of this.decks) media.muted = value;
    this.notify();
  }

  private stopFade() {
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.decks[1 - this.active].media.pause();
    const gain = this.current.gain?.gain;
    if (gain && this.context) {
      gain.cancelScheduledValues(this.context.currentTime);
      gain.value = 1;
    }
  }

  toggle() {
    this.beforePlay?.();
    this.attempted = true;
    if (this.playing || this.pending) {
      this.generation++;
      this.pending = false;
      this.stopFade();
      this.current.media.pause();
      this.notify();
    } else {
      this.play();
    }
  }

  private handleReject(err: unknown, src: string) {
    const name = err instanceof DOMException ? err.name : (err as { name?: string })?.name;
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[player] play rejected:', name, message, src);
    if (name === 'NotAllowedError' || name === 'AbortError') {
      this.blocked = true;
      this.error = false;
      this.attempted = false;
    } else {
      this.error = true;
      this.blocked = false;
    }
  }

  private play() {
    this.beforePlay?.();
    const deck = this.current;
    if (!deck.media.getAttribute('src')) deck.media.src = trackUrl(this.track);
    this.error = false;
    this.blocked = false;
    const generation = ++this.generation;
    this.pending = true;
    void deck.media.play().then(() => {
      if (generation === this.generation) {
        this.pending = false;
        this.blocked = false;
        this.error = false;
        this.notify();
      }
    }).catch((err: unknown) => {
      if (generation === this.generation) {
        this.pending = false;
        this.handleReject(err, deck.media.src);
        this.notify();
      }
    });
  }

  next(direction: number, seconds = fadeSeconds, ended = false) {
    const list = playlist[this.station];
    this.change(this.station, (this.index + list.length + direction) % list.length, seconds, ended);
  }

  tune(station: Station) {
    if (station === this.requestStation) return;
    this.change(station, 0, fadeSeconds);
  }

  private change(station: Station, index: number, seconds: number, ended = false) {
    this.beforePlay?.();
    this.requestStation = station;
    const play = this.playing || ended || this.pending;
    const previous = this.current;
    this.stopFade();
    const generation = ++this.generation;
    this.error = false;
    this.blocked = false;
    if (!play) {
      this.station = station;
      this.index = index;
      previous.media.src = trackUrl(this.track);
      this.pending = false;
      this.notify();
      return;
    }

    const next = this.decks[1 - this.active];
    next.media.src = trackUrl(playlist[station][index]);
    next.media.muted = this.muted && !this.context;
    if (next.gain && this.context) {
      next.gain.gain.cancelScheduledValues(this.context.currentTime);
      next.gain.gain.value = seconds > 0 ? 0 : 1;
    }
    this.pending = true;
    void next.media.play().then(() => {
      if (generation !== this.generation) return;
      this.pending = false;
      this.blocked = false;
      this.error = false;
      this.station = station;
      this.index = index;
      this.active = 1 - this.active;
      const now = this.context?.currentTime ?? 0;
      if (next.gain && previous.gain && seconds > 0) {
        const outgoing = previous.gain.gain, incoming = next.gain.gain;
        outgoing.cancelScheduledValues(now);
        incoming.cancelScheduledValues(now);
        outgoing.setValueAtTime(1, now);
        incoming.setValueAtTime(0, now);
        outgoing.linearRampToValueAtTime(0, now + seconds);
        incoming.linearRampToValueAtTime(1, now + seconds);
        this.timer = window.setTimeout(() => this.stopFade(), seconds * 1000);
      } else {
        previous.media.pause();
      }
      this.notify();
    }).catch((err: unknown) => {
      if (generation !== this.generation) return;
      this.pending = false;
      this.requestStation = this.station;
      this.handleReject(err, next.media.src);
      this.notify();
    });
  }
}
