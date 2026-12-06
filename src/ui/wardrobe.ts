import {
  CATALOG, EMPTY_OUTFIT, WARDROBE_ACTORS, loadWardrobeState, saveWardrobeState,
  type Outfit, type SlotKey, type WardrobeActorId, type WardrobeSave
} from '../voxel/accessories';
import { story } from '../content/story';

const TABS: readonly { key: SlotKey; label: string }[] = [
  { key: 'hat', label: 'Шляпки' },
  { key: 'face', label: 'Лицо' },
  { key: 'style', label: 'Стиль' },
  { key: 'aura', label: 'Аура' },
];

export function actorDisplayName(id: WardrobeActorId): string {
  switch (id) {
    case 'catA': return story.author.catA;
    case 'catB': return story.author.catB;
    case 'sweet': return story.author.sweet;
    default: return story.snacks[id].name;
  }
}

export type WardrobeHooks = {
  isUnlocked: (id: WardrobeActorId) => boolean;
  onOpenChange: (open: boolean, selected?: WardrobeActorId) => void;
  onSelectActor: (id: WardrobeActorId) => void;
  onEquip: (id: WardrobeActorId, outfit: Outfit, spark: boolean) => void;
  onLockedHint: (msg: string) => void;
  onTapUi: () => void;
};

export class WardrobeDrawer {
  readonly el: HTMLElement;
  private readonly petsBar: HTMLElement;
  private readonly tabsBar: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly toast: HTMLElement;
  private state: WardrobeSave;
  private openState = false;
  private selected: WardrobeActorId = 'catA';
  private tab: SlotKey = 'hat';
  private toastTimer = 0;

  constructor(host: HTMLElement, private readonly hooks: WardrobeHooks) {
    this.state = loadWardrobeState();
    this.el = document.createElement('section');
    this.el.className = 'wardrobe';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', 'Гардероб пупсов');
    this.el.innerHTML =
      '<div class="wardrobe-pets" role="tablist" aria-label="Выбор пупса"></div>' +
      '<div class="wardrobe-tabs" role="tablist" aria-label="Категории"></div>' +
      '<div class="wardrobe-grid"></div>' +
      '<div class="wardrobe-toast" hidden></div>' +
      '<div class="wardrobe-actions">' +
        '<button type="button" data-w="random">✦ Рандом</button>' +
        '<button type="button" data-w="clear">Снять всё</button>' +
        '<button type="button" class="wardrobe-done" data-w="done">Готово</button>' +
      '</div>';
    host.append(this.el);

    this.petsBar = this.el.querySelector('.wardrobe-pets')!;
    this.tabsBar = this.el.querySelector('.wardrobe-tabs')!;
    this.grid = this.el.querySelector('.wardrobe-grid')!;
    this.toast = this.el.querySelector('.wardrobe-toast')!;

    this.el.querySelector('[data-w=random]')!.addEventListener('click', () => this.randomize());
    this.el.querySelector('[data-w=clear]')!.addEventListener('click', () => this.clearActor());
    this.el.querySelector('[data-w=done]')!.addEventListener('click', () => this.close());
  }

  get isOpen() { return this.openState; }
  get currentActor() { return this.selected; }

  getOutfit(id: WardrobeActorId): Outfit {
    return { ...EMPTY_OUTFIT, ...(this.state.outfits[id] ?? {}) };
  }

  getAllOutfits(): Partial<Record<WardrobeActorId, Outfit>> {
    return this.state.outfits;
  }

  unlockPirate(): { first: boolean; count: number } {
    const first = !this.state.pirateUnlocked;
    this.state.pirateUnlocked = true;
    const count = (this.state.chestOpenCount ?? 0) + 1;
    this.state.chestOpenCount = count;
    saveWardrobeState(this.state);
    if (this.openState) this.renderGrid();
    return { first, count };
  }

  open(initial?: WardrobeActorId) {
    if (initial && this.hooks.isUnlocked(initial)) this.selected = initial;
    else if (!this.hooks.isUnlocked(this.selected)) this.selected = 'catA';
    this.openState = true;
    this.el.hidden = false;
    this.renderAll();
    this.hooks.onOpenChange(true, this.selected);
  }

  close() {
    if (!this.openState) return;
    this.openState = false;
    this.el.hidden = true;
    this.hooks.onTapUi();
    this.hooks.onOpenChange(false);
  }

  toggle() {
    if (this.openState) this.close();
    else {
      this.hooks.onTapUi();
      this.open();
    }
  }

  refresh() {
    if (this.openState) this.renderAll();
  }

  private showToast(msg: string) {
    window.clearTimeout(this.toastTimer);
    this.toast.textContent = msg;
    this.toast.hidden = false;
    this.toastTimer = window.setTimeout(() => { this.toast.hidden = true; }, 2200);
  }

  private renderAll() {
    this.renderPets();
    this.renderTabs();
    this.renderGrid();
  }

  private renderPets() {
    this.petsBar.innerHTML = '';
    for (const id of WARDROBE_ACTORS) {
      const unlocked = this.hooks.isUnlocked(id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.pet = id;
      btn.setAttribute('aria-selected', String(id === this.selected));
      if (!unlocked) btn.className = 'locked';
      btn.textContent = (unlocked ? '' : '🔒 ') + actorDisplayName(id);
      btn.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast('Сначала позови этого пупса к костру!');
          this.hooks.onLockedHint('Сначала позови этого пупса к костру!');
          return;
        }
        this.selected = id;
        this.hooks.onTapUi();
        this.renderPets();
        this.renderGrid();
        this.hooks.onSelectActor(id);
      });
      this.petsBar.append(btn);
    }
  }

  private renderTabs() {
    this.tabsBar.innerHTML = '';
    for (const t of TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.tab = t.key;
      btn.setAttribute('aria-selected', String(t.key === this.tab));
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        this.tab = t.key;
        this.hooks.onTapUi();
        this.renderTabs();
        this.renderGrid();
      });
      this.tabsBar.append(btn);
    }
  }

  private renderGrid() {
    const outfit = this.getOutfit(this.selected);
    const activeId = outfit[this.tab];
    this.grid.innerHTML = '';
    for (const item of CATALOG[this.tab]) {
      const locked = !!item.lockedByChest && !this.state.pirateUnlocked;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.item = item.id;
      btn.setAttribute('aria-pressed', String(item.id === activeId));
      if (locked) btn.className = 'locked';
      btn.textContent = (locked ? '🔒 ' : '') + item.label;
      btn.addEventListener('click', () => {
        if (locked) {
          this.showToast('Спрятано в сундуке!');
          this.hooks.onLockedHint('Спрятано в сундуке!');
          return;
        }
        const next: Outfit = { ...outfit, [this.tab]: item.id };
        this.state.outfits[this.selected] = next;
        saveWardrobeState(this.state);
        this.renderGrid();
        this.hooks.onEquip(this.selected, next, item.id !== 'none');
      });
      this.grid.append(btn);
    }
  }

  private randomize() {
    const pick = (slot: SlotKey) => {
      const pool = CATALOG[slot].filter(item => item.id !== 'none' && (!item.lockedByChest || this.state.pirateUnlocked));
      return pool[Math.floor(Math.random() * pool.length)]?.id ?? 'none';
    };
    const next: Outfit = {
      hat: pick('hat'),
      face: pick('face'),
      style: pick('style'),
      aura: pick('aura'),
    };
    this.state.outfits[this.selected] = next;
    saveWardrobeState(this.state);
    this.renderGrid();
    this.hooks.onEquip(this.selected, next, true);
  }

  private clearActor() {
    const next: Outfit = { ...EMPTY_OUTFIT };
    this.state.outfits[this.selected] = next;
    saveWardrobeState(this.state);
    this.renderGrid();
    this.hooks.onEquip(this.selected, next, false);
  }
}
