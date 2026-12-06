import { BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector3 } from 'three';
import { Voxels } from './mesher';
import { palette as p } from '../config/palette';

export const WARDROBE_STORAGE_KEY = 'bulochka-wardrobe-v2';

export const WARDROBE_ACTORS = [
  'catA', 'catB', 'rice', 'octopus', 'bird', 'duck', 'fish', 'boss', 'sweet',
] as const;
export type WardrobeActorId = typeof WARDROBE_ACTORS[number];

export type SlotKey = 'hat' | 'face' | 'style' | 'aura';

export type AccessoryDef = {
  id: string;
  label: string;
  slot: SlotKey;
  lockedByChest?: boolean;
};

export type Outfit = {
  hat: string;
  face: string;
  style: string;
  aura: string;
};

export const EMPTY_OUTFIT: Outfit = { hat: 'none', face: 'none', style: 'none', aura: 'none' };

export type WardrobeSave = {
  pirateUnlocked: boolean;
  chestOpenCount?: number;
  outfits: Partial<Record<WardrobeActorId, Outfit>>;
};

export const CATALOG: Record<SlotKey, readonly AccessoryDef[]> = {
  hat: [
    { id: 'none', label: 'Без шляпки', slot: 'hat' },
    { id: 'crown', label: 'Корона Цезаря', slot: 'hat' },
    { id: 'bow-pink', label: 'Розовый бантик', slot: 'hat' },
    { id: 'bow-mint', label: 'Мятный бантик', slot: 'hat' },
    { id: 'pirate', label: 'Пиратская треуголка', slot: 'hat', lockedByChest: true },
    { id: 'frog', label: 'Шапка-лягушка', slot: 'hat' },
    { id: 'beret', label: 'Берет художника', slot: 'hat' },
    { id: 'witch', label: 'Шляпка ведьмы', slot: 'hat' },
    { id: 'cowboy', label: 'Ковбойская шляпа', slot: 'hat' },
    { id: 'sprout', label: 'Маленький росточек', slot: 'hat' },
    { id: 'halo', label: 'Светящийся нимб', slot: 'hat' },
  ],
  face: [
    { id: 'none', label: 'Без аксессуара', slot: 'face' },
    { id: 'shades', label: 'Пиксельные очки', slot: 'face' },
    { id: 'hearts', label: 'Очки-сердечки', slot: 'face' },
    { id: 'gaga', label: 'Очки Gaga-style', slot: 'face' },
    { id: 'monocle', label: 'Золотой монокль', slot: 'face' },
    { id: 'blush', label: 'Милый румянец', slot: 'face' },
    { id: 'bandaid', label: 'Крошечный пластырь', slot: 'face' },
  ],
  style: [
    { id: 'none', label: 'Без стиля', slot: 'style' },
    { id: 'scarf', label: 'Охровый шарфик', slot: 'style' },
    { id: 'bowtie', label: 'Галстук-бабочка', slot: 'style' },
    { id: 'wings', label: 'Крылышки ангела', slot: 'style' },
    { id: 'cape', label: 'Тёмный плащ', slot: 'style' },
    { id: 'wreath', label: 'Цветочный веночек', slot: 'style' },
    { id: 'backpack', label: 'Мини-рюкзачок', slot: 'style' },
  ],
  aura: [
    { id: 'none', label: 'Без ауры', slot: 'aura' },
    { id: 'wisps', label: 'Мятные огоньки', slot: 'aura' },
    { id: 'hearts', label: 'Пиксельные сердечки', slot: 'aura' },
    { id: 'stars', label: 'Золотые звёздочки', slot: 'aura' },
    { id: 'petals', label: 'Лепестки сакуры', slot: 'aura' },
    { id: 'notes', label: 'Музыкальные нотки', slot: 'aura' },
  ],
};

export function loadWardrobeState(): WardrobeSave {
  try {
    const raw = localStorage.getItem(WARDROBE_STORAGE_KEY);
    if (!raw) return { pirateUnlocked: false, outfits: {} };
    const parsed = JSON.parse(raw) as Partial<WardrobeSave>;
    return {
      pirateUnlocked: !!parsed.pirateUnlocked,
      chestOpenCount: typeof parsed.chestOpenCount === 'number' ? parsed.chestOpenCount : 0,
      outfits: parsed.outfits && typeof parsed.outfits === 'object' ? parsed.outfits : {},
    };
  } catch {
    return { pirateUnlocked: false, outfits: {} };
  }
}

export function saveWardrobeState(state: WardrobeSave) {
  try {
    localStorage.setItem(WARDROBE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

const u = .105;

type AnchorMap = {
  head: [number, number, number];
  face: [number, number, number];
  body: [number, number, number];
  headScale?: number;
};

export const ACTOR_ANCHORS: Record<WardrobeActorId, AnchorMap> = {
  catA:    { head: [0, 11.1 * u, 3.2 * u], face: [0, 8.0 * u, 6.25 * u], body: [0, 5.2 * u, 0.2 * u], headScale: 1.0 },
  catB:    { head: [0, 10.2 * u, 3.2 * u], face: [0, 8.0 * u, 6.25 * u], body: [0, 5.0 * u, 0.2 * u], headScale: 1.0 },
  rice:    { head: [0, 8.1 * u, 0.0],      face: [0, 4.1 * u, 4.25 * u], body: [0, 3.2 * u, 0.0],     headScale: .92 },
  octopus: { head: [0, 9.1 * u, 0.0],      face: [0, 5.0 * u, 4.25 * u], body: [0, 5.0 * u, 0.0],     headScale: .95 },
  bird:    { head: [0, 10.4 * u, 1.5 * u], face: [0, 6.6 * u, 5.65 * u], body: [0, 3.8 * u, 0.0],     headScale: .88 },
  duck:    { head: [0, 10.2 * u, 1.0 * u], face: [0, 8.0 * u, 4.35 * u], body: [0, 4.0 * u, 0.0],     headScale: .96 },
  fish:    { head: [0, 7.1 * u, 0.5 * u],  face: [0, 4.6 * u, 5.25 * u], body: [0, 3.2 * u, 0.0],     headScale: .92 },
  boss:    { head: [0, 15.6 * u, 3.5 * u], face: [0, 10.0 * u, 6.35 * u], body: [0, 5.8 * u, 0.0],    headScale: 1.05 },
  sweet:   { head: [0, 10.8 * u, 0.0],     face: [0, 6.0 * u, 2.45 * u], body: [0, 4.6 * u, 0.0],     headScale: .92 },
};

// Shared materials & cached BufferGeometries so equipping accessories never allocates fresh geometry
const lambertMat = new MeshLambertMaterial({ vertexColors: true });
const basicMat = new MeshBasicMaterial({ vertexColors: true });
const geoCache = new Map<string, BufferGeometry>();
const s = .078;

function cachedGeo(key: string, build: (v: Voxels) => void, scale = s): BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    const v = new Voxels();
    build(v);
    g = v.mesh(scale).geometry;
    geoCache.set(key, g);
  }
  return g;
}

function makeAccessoryObject(slot: 'hat' | 'face' | 'style', id: string): Group | undefined {
  if (id === 'none') return undefined;
  const g = new Group();
  const addMesh = (key: string, build: (v: Voxels) => void, basic = false, scale = s) => {
    const mesh = new Mesh(cachedGeo(key, build, scale), basic ? basicMat : lambertMat);
    g.add(mesh);
    return mesh;
  };

  if (slot === 'hat') {
    switch (id) {
      case 'crown':
        addMesh('hat:crown', v => {
          v.box(-3, 0, -2, 7, 1, 5, p.ochre)
            .box(-3, 1, -2, 1, 2, 1, p.gold).box(0, 1, -2, 1, 3, 1, p.gold).box(3, 1, -2, 1, 2, 1, p.gold)
            .box(-3, 1, 2, 1, 2, 1, p.gold).box(0, 1, 2, 1, 3, 1, p.gold).box(3, 1, 2, 1, 2, 1, p.gold)
            .box(-1, 1, 2, 1, 1, 1, '#E8B86B').box(1, 1, 2, 1, 1, 1, '#E8B86B')
            .box(2, 1, 0, 1, 2, 1, '#6FAF5A').box(3, 2, -1, 1, 1, 1, '#84C66B');
        });
        break;
      case 'bow-pink':
      case 'bow-mint': {
        const c1 = id === 'bow-pink' ? '#F28CB6' : '#7CD9B8';
        const c2 = id === 'bow-pink' ? '#FFD1E4' : '#C6F7E5';
        const c3 = id === 'bow-pink' ? '#C95D8B' : '#4E9E84';
        addMesh(`hat:${id}`, v => {
          v.box(-4, 0, -1, 3, 3, 2, c1).box(2, 0, -1, 3, 3, 2, c1)
            .box(-3, 1, 0, 1, 1, 2, c2).box(3, 1, 0, 1, 1, 2, c2)
            .box(-1, 0, -1, 3, 2, 3, c3);
        });
        break;
      }
      case 'pirate':
        addMesh('hat:pirate', v => {
          // Classic tricorn silhouette: dark charcoal brim, upturned corners, gold trim + tiny skull pixel
          v.box(-5, 0, -3, 11, 1, 7, '#221C29')
            .box(-4, 1, -2, 9, 2, 5, '#2E2538')
            .box(-2, 3, -1, 5, 1, 3, '#221C29')
            .box(-5, 1, 3, 11, 1, 1, '#E5B454')
            .box(-5, 1, -3, 1, 2, 7, '#221C29').box(5, 1, -3, 1, 2, 7, '#221C29')
            .box(-1, 2, 3, 3, 2, 1, '#F5EFE2').box(0, 1, 3, 1, 1, 1, '#F5EFE2')
            .box(-1, 2, 4, 1, 1, 1, '#1A1420').box(1, 2, 4, 1, 1, 1, '#1A1420');
        });
        break;
      case 'frog':
        addMesh('hat:frog', v => {
          v.box(-4, 0, -3, 9, 2, 7, '#64B356').box(-3, 2, -2, 7, 1, 5, '#77C968')
            .box(-3, 3, 0, 2, 2, 2, '#64B356').box(2, 3, 0, 2, 2, 2, '#64B356')
            .box(-3, 3, 2, 2, 2, 1, '#FFF9EE').box(2, 3, 2, 2, 2, 1, '#FFF9EE')
            .box(-2, 4, 2, 1, 1, 1, '#1A1520').box(2, 4, 2, 1, 1, 1, '#1A1520')
            .box(-4, 1, 3, 1, 1, 1, '#F29BAE').box(4, 1, 3, 1, 1, 1, '#F29BAE');
        });
        break;
      case 'beret':
        addMesh('hat:beret', v => {
          v.box(-4, 0, -3, 8, 1, 6, '#9E2B42')
            .box(-5, 1, -3, 9, 2, 7, '#C23854')
            .box(-4, 3, -2, 7, 1, 5, '#D94D69')
            .box(0, 4, 0, 1, 1, 1, '#751D30');
        });
        g.rotation.z = -.14;
        break;
      case 'witch':
        addMesh('hat:witch', v => {
          v.box(-5, 0, -5, 11, 1, 11, '#332445')
            .box(-3, 1, -3, 7, 1, 7, p.ochre).box(0, 1, 3, 1, 1, 1, p.gold)
            .box(-3, 2, -3, 7, 2, 7, '#45315E')
            .box(-2, 4, -2, 5, 2, 5, '#3A2850')
            .box(-1, 6, -2, 3, 2, 3, '#45315E')
            .box(0, 8, -3, 2, 2, 2, '#332445');
        });
        break;
      case 'cowboy':
        addMesh('hat:cowboy', v => {
          v.box(-5, 0, -4, 11, 1, 9, '#8C5835')
            .box(-5, 1, -3, 1, 1, 7, '#754628').box(5, 1, -3, 1, 1, 7, '#754628')
            .box(-3, 1, -3, 7, 1, 7, '#4B2D1B').box(0, 1, 4, 1, 1, 1, p.gold)
            .box(-3, 2, -2, 7, 2, 5, '#A36B42')
            .box(-3, 4, -2, 2, 1, 5, '#8C5835').box(2, 4, -2, 2, 1, 5, '#8C5835');
        });
        break;
      case 'sprout':
        addMesh('hat:sprout', v => {
          v.box(0, 0, 0, 1, 3, 1, '#4E8F36')
            .box(-3, 3, 0, 3, 1, 2, '#78C257').box(-2, 4, 0, 2, 1, 1, '#98DC74')
            .box(1, 3, -1, 3, 1, 2, '#64B348').box(2, 4, -1, 2, 1, 1, '#84CF64');
        });
        break;
      case 'halo': {
        const ring = addMesh('hat:halo', v => {
          for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
            const d = Math.hypot(x, z);
            if (d >= 2.2 && d <= 3.3) v.box(x, 0, z, 1, 1, 1, (x + z) % 2 === 0 ? '#FFE88A' : '#FFF7CE');
          }
        }, true);
        ring.position.y = .22;
        g.userData.halo = ring;
        break;
      }
    }
  } else if (slot === 'face') {
    switch (id) {
      case 'shades':
        addMesh('face:shades', v => {
          v.box(-4, 0, 0, 3, 2, 1, '#14121C').box(2, 0, 0, 3, 2, 1, '#14121C').box(-1, 1, 0, 3, 1, 1, '#14121C')
            .box(-3, 1, 1, 1, 1, 1, '#F5F7FF').box(3, 1, 1, 1, 1, 1, '#F5F7FF');
        }, false, .072);
        break;
      case 'hearts':
        addMesh('face:hearts', v => {
          v.box(-4, 0, 0, 3, 2, 1, '#F05B8F').box(-3, -1, 0, 1, 1, 1, '#F05B8F')
            .box(2, 0, 0, 3, 2, 1, '#F05B8F').box(3, -1, 0, 1, 1, 1, '#F05B8F')
            .box(-1, 1, 0, 3, 1, 1, '#FFD1E4')
            .box(-4, 1, 1, 1, 1, 1, '#FFEBF4').box(2, 1, 1, 1, 1, 1, '#FFEBF4');
        }, false, .072);
        break;
      case 'gaga':
        addMesh('face:gaga', v => {
          // Oversized angular white pop-diva frames + dark glossy lenses
          v.box(-5, 0, 0, 4, 3, 1, '#F8F5F0').box(2, 0, 0, 4, 3, 1, '#F8F5F0').box(-1, 1, 0, 3, 1, 1, '#F8F5F0')
            .box(-4, 1, 1, 2, 1, 1, '#1C1826').box(3, 1, 1, 2, 1, 1, '#1C1826')
            .box(-5, 2, 0, 1, 1, 1, '#FFFFFF').box(5, 2, 0, 1, 1, 1, '#FFFFFF');
        }, false, .072);
        break;
      case 'monocle':
        addMesh('face:monocle', v => {
          v.box(1, -1, 0, 3, 3, 1, p.gold).box(2, 0, 0, 1, 1, 1, '#B8F0FA')
            .box(4, -2, 0, 1, 2, 1, p.ochre).box(4, -4, 0, 1, 1, 1, p.gold);
        }, false, .072);
        break;
      case 'blush':
        addMesh('face:blush', v => {
          v.box(-4, -1, 0, 2, 1, 1, '#F28BA8').box(3, -1, 0, 2, 1, 1, '#F28BA8');
        }, false, .072);
        break;
      case 'bandaid':
        addMesh('face:bandaid', v => {
          v.box(-2, -1, 0, 5, 1, 1, '#E8C59E').box(-1, -1, 1, 3, 1, 1, '#F7E7D2');
        }, false, .070);
        break;
    }
  } else if (slot === 'style') {
    switch (id) {
      case 'scarf':
        addMesh('style:scarf', v => {
          v.box(-5, 0, -4, 11, 2, 9, p.ochre).box(-4, 0, -3, 9, 2, 7, '#C48136')
            .box(2, -3, 4, 2, 3, 1, p.ochre).box(2, -3, 5, 2, 1, 1, p.gold);
        }, false, .086);
        break;
      case 'bowtie':
        addMesh('style:bowtie', v => {
          v.box(-3, -1, 4, 2, 2, 1, '#C93852').box(2, -1, 4, 2, 2, 1, '#C93852')
            .box(-1, -1, 5, 3, 2, 1, '#E5506A').box(0, -1, 5, 1, 1, 1, p.gold);
        }, false, .082);
        break;
      case 'wings': {
        const wingL = new Group();
        wingL.position.set(-.36, .08, -.32);
        wingL.add(new Mesh(cachedGeo('style:wingL', v => {
          v.box(-4, 1, 0, 4, 2, 1, '#FAF5EE').box(-5, 2, 0, 3, 2, 1, '#FFFFFF').box(-3, 0, 0, 3, 1, 1, '#E2D8EE');
        }, .075), lambertMat));
        const wingR = new Group();
        wingR.position.set(.36, .08, -.32);
        wingR.add(new Mesh(cachedGeo('style:wingR', v => {
          v.box(1, 1, 0, 4, 2, 1, '#FAF5EE').box(3, 2, 0, 3, 2, 1, '#FFFFFF').box(1, 0, 0, 3, 1, 1, '#E2D8EE');
        }, .075), lambertMat));
        g.add(wingL, wingR);
        g.userData.wings = [wingL, wingR];
        break;
      }
      case 'cape':
        addMesh('style:cape', v => {
          v.box(-4, -3, -6, 9, 5, 1, '#2B2038').box(-5, -3, -5, 1, 4, 2, '#3A2B4C')
            .box(5, -3, -5, 1, 4, 2, '#3A2B4C').box(-4, 1, -5, 9, 1, 2, '#573F72')
            .box(-1, 1, 4, 3, 1, 1, p.gold);
        }, false, .086);
        break;
      case 'wreath':
        addMesh('style:wreath', v => {
          v.box(-5, 0, -4, 11, 1, 9, '#5E9E56')
            .box(-4, 1, 4, 1, 1, 1, '#F68CB8').box(0, 1, 4, 1, 1, 1, '#FFE68A').box(4, 1, 4, 1, 1, 1, '#9EF5DC')
            .box(-5, 1, 0, 1, 1, 1, '#FFE68A').box(5, 1, 0, 1, 1, 1, '#F68CB8')
            .box(-2, 1, -4, 1, 1, 1, '#9EF5DC').box(2, 1, -4, 1, 1, 1, '#F68CB8');
        }, false, .086);
        break;
      case 'backpack':
        addMesh('style:backpack', v => {
          v.box(-3, -2, -7, 7, 5, 3, '#6EB8A3').box(-2, -1, -8, 5, 3, 1, '#549684')
            .box(-3, 2, -7, 7, 1, 3, p.ochre).box(0, 0, -8, 1, 1, 1, p.gold);
        }, false, .082);
        break;
    }
  }
  return g;
}

export class AccessoryRig {
  readonly group = new Group();
  private readonly headMount = new Group();
  private readonly faceMount = new Group();
  private readonly bodyMount = new Group();
  private wings?: [Group, Group];
  private halo?: Mesh;
  aura = 'none';
  private nextAura = 0;

  constructor(readonly id: WardrobeActorId) {
    const a = ACTOR_ANCHORS[id];
    this.headMount.position.set(...a.head);
    this.headMount.scale.setScalar(a.headScale ?? 1);
    this.faceMount.position.set(...a.face);
    this.bodyMount.position.set(...a.body);
    this.group.add(this.headMount, this.faceMount, this.bodyMount);
  }

  apply(outfit: Outfit) {
    this.headMount.clear();
    this.faceMount.clear();
    this.bodyMount.clear();
    this.wings = undefined;
    this.halo = undefined;
    this.aura = outfit.aura;

    const hat = makeAccessoryObject('hat', outfit.hat);
    if (hat) {
      this.headMount.add(hat);
      if (hat.userData.halo) this.halo = hat.userData.halo as Mesh;
    }
    const face = makeAccessoryObject('face', outfit.face);
    if (face) this.faceMount.add(face);
    const style = makeAccessoryObject('style', outfit.style);
    if (style) {
      this.bodyMount.add(style);
      if (style.userData.wings) this.wings = style.userData.wings as [Group, Group];
    }
  }

  update(t: number, pos: Vector3, low: boolean, emit: (aura: string, at: Vector3) => void) {
    if (this.wings) {
      const flap = Math.sin(t * 7.2) * .32;
      this.wings[0].rotation.y = flap;
      this.wings[1].rotation.y = -flap;
    }
    if (this.halo) {
      this.halo.position.y = .22 + Math.sin(t * 3.4) * .045;
      this.halo.rotation.y = t * .9;
    }
    if (this.aura !== 'none' && t >= this.nextAura) {
      this.nextAura = t + (low ? .62 : .32);
      emit(this.aura, pos);
    }
  }
}
