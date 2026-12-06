import { story, snacks, type Snack } from '../content/story';
import { getAnniversaryElapsed } from '../content/time';
import { heartIcon, helpIcon, snackIcon, soundIcon, wardrobeIcon } from './icons';
import { SoundEngine } from '../audio/soundEngine';

const s = story;
const sparkVectors: readonly [number, number, string][] = [
  [-16, -14, '#F4CC84'],
  [16, -13, '#F6A8C8'],
  [-19, 6, '#B8E5D4'],
  [18, 8, '#F4CC84'],
  [0, -21, '#EFE5D4'],
];

const PIRATE_LINES: readonly [string, string, string][] = [
  ['ВЫ НАШЛИ', 'ПИРАТСКИЙ ТОКЕН', 'Пиратская треуголка ждёт в Гардеробе'],
  ['ВЫ (ОПЯТЬ) НАШЛИ', 'ПИРАТСКИЙ ТОКЕН', 'Пиратская треуголка уже давно ждёт в Гардеробе'],
  ['ВЫ СНОВА НАШЛИ', 'ТОТ ЖЕ САМЫЙ ТОКЕН', 'Нет, второй треуголки там не появилось'],
  ['ВЫ УПОРНО НАХОДИТЕ', 'ПИРАТСКИЙ ТОКЕН #4', 'Сундук подозревает, что вам просто нравится звук'],
  ['ВЫ НАШЛИ', 'ЕЩЁ ОДИН ТОКЕН??', 'Серьёзно, кнопка Гардероба прямо наверху'],
  ['СУНДУК УСТАЛО ВЫДАЛ', 'ПИРАТСКИЙ ТОКЕН', 'Внутри пусто, это просто покрашенная картонка'],
  ['ВЫ НАШЛИ', 'НИЧЕГО (НО ЗОЛОТОЕ)', 'Поздравляем. Вы официально победили сундук'],
  ['ВЫ ВСЁ ЕЩЁ ИЩЕТЕ', 'ПИРАТСКИЙ ТОКЕН', 'Треуголка в Гардеробе уже покрылась пылью'],
  ['ПОСЛЕДНЕЕ ПРЕДУПРЕЖДЕНИЕ', 'ПИРАТСКИЙ ТОКЕН', 'Ещё раз откроешь — сундук обидится'],
  ['...', 'СУНДУК СМИРИЛСЯ', 'Ладно. Держи бесконечный пиратский респект (и треуголку)'],
];

export class Hud {
  readonly frame: HTMLElement;
  readonly stage: HTMLElement;
  readonly wardrobeButton: HTMLButtonElement;
  readonly marker: HTMLSpanElement;
  readonly sleep: HTMLSpanElement;
  readonly gesture: HTMLElement;
  readonly coin: HTMLDialogElement;
  readonly help: HTMLDialogElement;
  readonly letter: HTMLDialogElement;
  readonly letterButton: HTMLButtonElement;
  readonly coinView: HTMLElement;
  readonly music: HTMLElement;
  readonly waves: HTMLInputElement;
  private readonly chocolateActions: HTMLElement;
  private readonly spare: HTMLButtonElement;
  private readonly kick: HTMLButtonElement;
  readonly food = new Map<Snack, HTMLButtonElement>();
  private readonly speaker: HTMLElement;
  private readonly line: HTMLElement;
  private readonly next: HTMLButtonElement;
  private readonly expelled: HTMLElement;
  private readonly elapsed: HTMLElement;
  private readonly pirateOverlay: HTMLElement;
  private pirateTimer = 0;
  private pirateOnHide?: () => void;
  private timer = 0;

  constructor(root: HTMLElement, private readonly audio: SoundEngine) {
    document.title = s.time + ' · ' + s.title;
    root.innerHTML = '<div class="frame"><header class="banner"><div class="brand"><div class="brand-meta"><span>' + s.date + '</span></div><h1>' + s.title + '</h1></div><div class="clock"><time datetime="' + s.time + '">' + s.time + '</time><span class="elapsed"></span></div></header>' +
      '<nav class="tools"><button data-ui="wardrobe" aria-label="Гардероб" aria-pressed="false">' + wardrobeIcon() + '</button><button data-ui="help" aria-label="' + s.help + '">' + helpIcon() + '</button><button data-ui="sound"></button></nav>' +
      '<nav class="tracker" aria-label="' + s.tracker + '">' + snacks.map(id => '<button data-snack="' + id + '" aria-label="' + s.snacks[id].name + '" aria-pressed="false">' + snackIcon(id) + '</button>').join('') + '</nav>' +
      '<div class="music"></div>' +
      '<div class="stage"><span class="marker" hidden>!</span><span class="sleep" hidden>' + s.zzz + '</span><span class="gesture" hidden><b>↔</b> ' + s.gesture + '</span></div>' +
      '<section class="dialogue"><div class="speaker"></div><p class="line" aria-hidden="true"></p><span class="spoken sr" aria-live="polite"></span><button class="next" hidden></button><div class="chocolate-actions" hidden><button data-spare>' + s.spare.label + '</button><button data-kick>' + s.spare.kick + '</button></div></section>' +
      '<footer><span class="expelled">' + s.count + ' <b>00</b></span><button data-ui="letter" hidden>' + s.finale.open + '</button></footer></div>' +
      '<dialog class="modal help"><h2>' + s.help + '</h2><ul>' + s.guide.map(([icon, copy]) => '<li><b>' + icon + '</b>' + copy + '</li>').join('') + '</ul><label class="waves"><input type="checkbox" checked> ' + s.spare.setting + '</label><button data-ui="close">' + s.close + '</button></dialog>' +
      '<dialog class="modal coin"><h2>' + s.coin.title + '</h2><div class="coin-view"></div><p data-coin-status aria-live="polite">' + s.coin.choose + '</p><div class="choices"><button data-side="heads">' + s.coin.heads + '</button><button data-side="tails">' + s.coin.tails + '</button></div><button class="lucky" data-lucky aria-pressed="false">✦ ' + s.coin.lucky + ' · ' + s.coin.luckyHint + '</button><button data-accept hidden>' + s.coin.accept + '</button><div class="coin-actions" data-lose-actions hidden><button data-retry>' + s.coin.retry + '</button><button data-retreat>' + s.coin.retreat + '</button></div></dialog>' +
      '<dialog class="modal letter"><div class="letter-date">' + s.date + ' / ' + s.time + '</div><h2>' + s.finale.title + '</h2>' + s.finale.letter.map(line => '<p>' + line + '</p>').join('') + '<div class="letter-sign" aria-hidden="true"><span></span>' + heartIcon() + '<span></span></div><div class="letter-actions"><button data-stay>' + s.finale.stay + '</button></div></dialog>' +
      '<div class="pirate-overlay" data-pirate-overlay hidden role="status" aria-live="polite">' +
        '<div class="pirate-stage">' +
          '<div class="pirate-sunburst" aria-hidden="true"></div>' +
          '<div class="pirate-badge" aria-hidden="true"><svg viewBox="0 0 24 24" shape-rendering="crispEdges">' +
            '<rect width="24" height="24" fill="#2A1D12"/><rect x="1" y="1" width="22" height="22" fill="#D99B34"/><rect x="3" y="3" width="18" height="18" fill="#F8D86C"/><rect x="4" y="4" width="16" height="16" fill="#432818"/>' +
            '<path fill="#F8D86C" d="M5 10h14v2H5z M7 8h10v2H7z M9 6h6v2H9z"/>' +
            '<path fill="#FFF4D6" d="M10 9h4v2h-4z M11 8h2v1h-2z"/>' +
            '<path fill="#F8D86C" d="M7 14h2v2H7z M15 14h2v2h-2z M9 15h6v2H9z M10 17h4v1h-4z"/>' +
          '</svg></div>' +
          '<div class="pirate-flash" aria-hidden="true"></div>' +
          '<div class="pirate-banner">' +
            '<div class="pirate-copy"><span class="pirate-kicker" data-pirate-kicker>ВЫ НАШЛИ</span><strong data-pirate-title>ПИРАТСКИЙ ТОКЕН</strong><small data-pirate-sub></small></div>' +
          '</div>' +
          '<div class="pirate-sparks" aria-hidden="true">' + Array.from({ length: 12 }, (_, i) => '<i style="--i:' + i + '"></i>').join('') + '</div>' +
        '</div>' +
      '</div>';
    const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    this.frame = find('.frame');
    this.wardrobeButton = find('[data-ui=wardrobe]');
    this.stage = find('.stage'); this.marker = find('.marker'); this.sleep = find('.sleep'); this.gesture = find('.gesture');
    this.next = find('.next'); this.speaker = find('.speaker'); this.line = find('.line'); this.expelled = find('.expelled b');
    this.elapsed = find('.clock .elapsed');
    this.coin = find('.coin'); this.coinView = find('.coin-view'); this.help = find('.help'); this.letter = find('.letter');
    this.music = find('.music'); this.waves = find('.waves input');
    this.chocolateActions = find('.chocolate-actions'); this.spare = find('[data-spare]'); this.kick = find('[data-kick]');
    this.letterButton = find('[data-ui=letter]');
    this.pirateOverlay = find('[data-pirate-overlay]');
    this.pirateOverlay.addEventListener('click', () => this.hidePirateToken());
    for (const id of snacks) this.food.set(id, find('[data-snack=' + id + ']'));

    const syncElapsed = () => { this.elapsed.textContent = getAnniversaryElapsed().text; };
    syncElapsed();
    window.setInterval(syncElapsed, 1000);

    const mute = find<HTMLButtonElement>('[data-ui=sound]');
    const updateSound = () => {
      mute.innerHTML = soundIcon(audio.muted);
      mute.setAttribute('aria-label', audio.muted ? s.soundOn : s.soundOff);
      mute.setAttribute('aria-pressed', String(!audio.muted));
    };
    updateSound();
    mute.addEventListener('click', () => { audio.toggle(); updateSound(); });
    find('[data-ui=help]').addEventListener('click', () => { audio.play('tap'); this.help.showModal(); });
    find('[data-ui=close]').addEventListener('click', () => this.help.close());
    this.letterButton.addEventListener('click', () => this.letter.showModal());
    find('[data-stay]').addEventListener('click', () => this.letter.close());
    this.coin.addEventListener('cancel', e => e.preventDefault());

    // Lightweight 5-pixel spark burst on button presses (CSS transform+opacity, 260ms, zero click delay)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) {
      root.addEventListener('pointerdown', event => {
        if (!(event.target instanceof Element)) return;
        const btn = event.target.closest('button');
        if (!btn) return;
        const x = event.clientX, y = event.clientY;
        const layer = document.createElement('span');
        layer.className = 'px-burst';
        layer.style.left = x + 'px';
        layer.style.top = y + 'px';
        for (const [dx, dy, color] of sparkVectors) {
          const dot = document.createElement('i');
          dot.className = 'px-spark';
          dot.style.setProperty('--dx', dx + 'px');
          dot.style.setProperty('--dy', dy + 'px');
          dot.style.background = color;
          layer.append(dot);
        }
        document.body.append(layer);
        const remove = () => layer.remove();
        layer.addEventListener('animationend', remove, { once: true });
        window.setTimeout(remove, 320);
      }, { passive: true });
    }
  }

  say(name: string, copy: string, voice = 0, action?: { label: string; run: () => void }) {
    this.chocolateChoice();
    window.clearInterval(this.timer);
    this.speaker.textContent = name;
    this.line.textContent = '';
    this.line.parentElement!.querySelector('.spoken')!.textContent = name + ' — ' + copy;
    this.next.hidden = !action;
    this.next.textContent = action?.label ?? '';
    this.next.onclick = action ? event => { event.stopPropagation(); action.run(); } : null;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.line.textContent = copy; return;
    }
    let i = 0;
    this.timer = window.setInterval(() => {
      this.line.textContent = copy.slice(0, ++i);
      if (copy[i - 1]?.trim()) this.audio.blip(voice, i);
      if (i >= copy.length) window.clearInterval(this.timer);
    }, 22);
    this.line.parentElement!.onclick = () => {
      window.clearInterval(this.timer);
      this.line.textContent = copy;
    };
  }

  chocolateChoice(onSpare?: () => void, onKick?: () => void) {
    this.chocolateActions.hidden = !onSpare;
    this.spare.onclick = onSpare ?? null;
    this.kick.onclick = onKick ?? null;
  }

  showPirateToken(openCount: number, onHide?: () => void) {
    window.clearTimeout(this.pirateTimer);
    this.pirateOnHide = onHide;
    const idx = Math.min(PIRATE_LINES.length - 1, Math.max(0, openCount - 1));
    const [kicker, title, sub] = PIRATE_LINES[idx];
    this.pirateOverlay.querySelector<HTMLElement>('[data-pirate-kicker]')!.textContent = kicker;
    this.pirateOverlay.querySelector<HTMLElement>('[data-pirate-title]')!.textContent = title;
    this.pirateOverlay.querySelector<HTMLElement>('[data-pirate-sub]')!.textContent = sub;
    this.pirateOverlay.hidden = false;
    this.pirateOverlay.classList.remove('active');
    void this.pirateOverlay.offsetWidth;
    this.pirateOverlay.classList.add('active');
    this.pirateTimer = window.setTimeout(() => this.hidePirateToken(), 3400);
  }

  hidePirateToken() {
    window.clearTimeout(this.pirateTimer);
    const wasOpen = !this.pirateOverlay.hidden;
    this.pirateOverlay.classList.remove('active');
    this.pirateOverlay.hidden = true;
    if (wasOpen) {
      const cb = this.pirateOnHide;
      this.pirateOnHide = undefined;
      cb?.();
    }
  }

  markCollected(id: Snack) {
    this.food.get(id)!.setAttribute('aria-pressed', 'true');
  }

  count(value: number) { this.expelled.textContent = String(value).padStart(2, '0'); }
}
