import { playlist, trackUrl, type Station } from './playlist';

type Deck = { media: HTMLAudioElement; gain?: GainNode };
const fadeSeconds = 2.2;
const uiFadeSeconds = .22;
const level = .78;

export class Player extends EventTarget {
  private readonly decks: Deck[] = [{ media: new Audio() }, { media: new Audio() }];
  private context?: AudioContext;
  private output?: GainNode;
  private beforePlay?: () => void;
  private active = 0;
  private index = 0;
  private timer = 0;
  private pauseTimer = 0;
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
  get playing() { return !this.current.media.paused && !this.current.media.ended && !this.pauseTimer; }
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

  bind(context?: AudioContext, destination?: AudioNode) {
    if (!context || this.context) return;
    this.context = context;
    const now = context.currentTime;
    this.output = context.createGain();
    this.output.gain.setValueAtTime(.0001, now);
    this.output.gain.linearRampToValueAtTime(this.muted ? .0001 : level, now + uiFadeSeconds);
    this.output.connect(destination ?? context.destination);
    for (const deck of this.decks) {
      deck.media.volume = 1;
      deck.media.muted = false;
      deck.gain = context.createGain();
      deck.gain.gain.setValueAtTime(1, now);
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
    if (this.context && this.output) {
      const now = this.context.currentTime;
      const g = this.output.gain;
      const current = Math.max(.0001, g.value);
      g.cancelScheduledValues(now);
      g.setValueAtTime(current, now);
      g.linearRampToValueAtTime(value ? .0001 : level, now + uiFadeSeconds);
    } else {
      for (const { media } of this.decks) media.muted = value;
    }
    this.notify();
  }

  private clearPauseTimer() {
    if (this.pauseTimer) {
      window.clearTimeout(this.pauseTimer);
      this.pauseTimer = 0;
    }
  }

  private stopFade() {
    window.clearTimeout(this.timer);
    this.timer = 0;
    const standby = this.decks[1 - this.active];
    standby.media.pause();
    const now = this.context?.currentTime;
    if (now !== undefined && standby.gain) {
      standby.gain.gain.cancelScheduledValues(now);
      standby.gain.gain.setValueAtTime(.0001, now);
    }
    const curGain = this.current.gain?.gain;
    if (curGain && now !== undefined) {
      const cur = Math.max(.0001, curGain.value);
      curGain.cancelScheduledValues(now);
      curGain.setValueAtTime(cur, now);
      curGain.linearRampToValueAtTime(1, now + .08);
    }
  }

  toggle() {
    this.beforePlay?.();
    this.attempted = true;
    if (this.playing || this.pending) {
      const generation = ++this.generation;
      this.pending = false;
      this.clearPauseTimer();
      window.clearTimeout(this.timer);
      this.timer = 0;
      const deck = this.current;
      const standby = this.decks[1 - this.active];
      standby.media.pause();
      if (this.context && deck.gain) {
        const now = this.context.currentTime;
        const g = deck.gain.gain;
        const cur = Math.max(.0001, g.value);
        g.cancelScheduledValues(now);
        g.setValueAtTime(cur, now);
        g.linearRampToValueAtTime(.0001, now + uiFadeSeconds);
        this.pauseTimer = window.setTimeout(() => {
          this.pauseTimer = 0;
          if (generation === this.generation) {
            deck.media.pause();
            this.notify();
          }
        }, Math.round(uiFadeSeconds * 1000) + 15);
      } else {
        deck.media.pause();
      }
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

  private play(retried = false) {
    this.beforePlay?.();
    this.clearPauseTimer();
    const deck = this.current;
    const url = trackUrl(this.track);
    if (deck.media.getAttribute('src') !== url) {
      deck.media.src = url;
      deck.media.load();
    }
    this.error = false;
    this.blocked = false;
    const generation = ++this.generation;
    this.pending = true;
    if (this.context && deck.gain) {
      const now = this.context.currentTime;
      deck.gain.gain.cancelScheduledValues(now);
      deck.gain.gain.setValueAtTime(.0001, now);
    }
    void deck.media.play().then(() => {
      if (generation === this.generation) {
        this.pending = false;
        this.blocked = false;
        this.error = false;
        if (this.context && deck.gain) {
          const now = this.context.currentTime;
          deck.gain.gain.cancelScheduledValues(now);
          deck.gain.gain.setValueAtTime(.0001, now);
          deck.gain.gain.linearRampToValueAtTime(1, now + uiFadeSeconds);
        }
        this.notify();
      }
    }).catch((err: unknown) => {
      if (generation !== this.generation) return;
      const name = err instanceof DOMException ? err.name : (err as { name?: string })?.name;
      if (!retried && name !== 'NotAllowedError' && name !== 'AbortError') {
        deck.media.src = url;
        deck.media.load();
        this.play(true);
        return;
      }
      this.pending = false;
      this.handleReject(err, deck.media.src);
      this.notify();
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
    this.clearPauseTimer();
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
    const nextUrl = trackUrl(playlist[station][index]);
    next.media.src = nextUrl;
    next.media.load();
    next.media.muted = this.muted && !this.context;
    const fadeDur = Math.max(uiFadeSeconds, seconds);
    if (next.gain && this.context) {
      const now = this.context.currentTime;
      next.gain.gain.cancelScheduledValues(now);
      next.gain.gain.setValueAtTime(.0001, now);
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
      if (next.gain && previous.gain && this.context) {
        const outgoing = previous.gain.gain, incoming = next.gain.gain;
        const outStart = Math.max(.0001, outgoing.value);
        outgoing.cancelScheduledValues(now);
        incoming.cancelScheduledValues(now);
        outgoing.setValueAtTime(outStart, now);
        incoming.setValueAtTime(.0001, now);
        outgoing.linearRampToValueAtTime(.0001, now + fadeDur);
        incoming.linearRampToValueAtTime(1, now + fadeDur);
        this.timer = window.setTimeout(() => this.stopFade(), Math.round(fadeDur * 1000) + 30);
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
