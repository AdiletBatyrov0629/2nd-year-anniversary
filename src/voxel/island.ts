import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Group, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, NearestFilter, PlaneGeometry,
  SRGBColorSpace, Vector3
} from 'three';
import { Voxels } from './mesher';
import { palette as p } from '../config/palette';
import { buildGarden, chest, gardenDetails, gardenFloor } from './homage';

export const UNIT = .38;
const limits = { x: 13, z: 13 };
const width = limits.x * 2 + 1;
const size = width * (limits.z * 2 + 1);
const gridIndex = (x: number, z: number) => Math.abs(x) <= limits.x && Math.abs(z) <= limits.z ? x + limits.x + (z + limits.z) * width : -1;
export type Cell = { x: number; z: number; y: number };
export const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const hash = (x: number, z: number) => {
  const value = Math.sin(x * 124.4 + z * 77.5) * 43758.5;
  return value - Math.floor(value);
};
const grasses = [p.moss, p.meadow, '#83946D', '#6F7F5B'];
const rocks = [p.rock, p.rockShade, p.lilac];

export const anchors = {
  rice: [-6, 1, 4], octopus: [8, 0, -3], bird: [-8, 0, -4],
  duck: [5, 1, 5], fish: [8, -2, 5],
  boss: [1, 3, -8], bush: [-8, 0, -4], lantern: [5, 1, 6],
  radio: [-5, 1, -1], wispA: [7, 1, -5], wispB: [9, 1, -2],
  chocolate: [11, -1, 1], chocolateB: [-10, 0, -2], sweet: [3, 1, 3],
  catA: [-2, 1, -2], catB: [3, 1, -1], chest: [chest.x, 1, chest.z],
} as const;
export type Anchor = keyof typeof anchors;

export function makeLanternPost(dirX: 1 | -1): { group: Group; coreOffset: Vector3 } {
  const s = .095;
  const v = new Voxels();
  v.box(-1, 0, -1, 3, 2, 3, p.rockShade).box(0, 2, 0, 1, 1, 1, p.rock);
  v.box(0, 3, 0, 1, 14, 1, p.woodShade);
  v.box(dirX > 0 ? 0 : -4, 16, 0, 5, 1, 1, p.wood).box(dirX, 15, 0, 1, 1, 1, p.woodShade);
  const lx = dirX * 4;
  v.box(lx, 15, 0, 1, 1, 1, '#29222C');
  v.box(lx - 1, 14, -1, 3, 1, 3, '#2D242E');
  v.box(lx - 1, 11, -1, 3, 1, 3, '#2D242E');

  const group = new Group();
  const frame = v.mesh(s);
  frame.position.y = .5 * s;
  group.add(frame);

  const coreOffset = new Vector3(lx * s, 13 * s, 0);
  const core = new Mesh(
    new BoxGeometry(2.05 * s, 2.0 * s, 2.05 * s),
    new MeshBasicMaterial({ color: '#FCE6B2' })
  );
  core.position.copy(coreOffset);
  group.add(core);

  return { group, coreOffset };
}

export const lanternCoreWorldPositions: [Vector3, Vector3] = [
  new Vector3(-7 * UNIT, .5 * UNIT, -5 * UNIT).add(makeLanternPost(1).coreOffset),
  new Vector3(5 * UNIT, .5 * UNIT, 6 * UNIT).add(makeLanternPost(-1).coreOffset),
];

const signGlyphs: readonly string[][] = [
  ['.111.', '1...1', '1...1', '11111', '1...1', '1...1', '1...1'], // А
  ['.....', '..1..', '..1..', '11111', '..1..', '..1..', '.....'], // +
  ['.....', '.....', '11111', '.....', '11111', '.....', '.....'], // =
  ['.111.', '1...1', '1...1', '11111', '1...1', '1...1', '1...1'], // А
  ['.....', '.1.1.', '11111', '11111', '.111.', '..1..', '.....'], // ♥
];

function buildGlowSign() {
  const signGroup = new Group();
  signGroup.position.set(4 * UNIT, 4.25 * UNIT, -6 * UNIT);
  signGroup.rotation.y = .42;

  const trim = new Mesh(new BoxGeometry(1.30, .64, .08), new MeshLambertMaterial({ color: '#5B3C2B' }));
  const board = new Mesh(new BoxGeometry(1.26, .60, .12), new MeshLambertMaterial({ color: '#7C563C' }));
  signGroup.add(trim, board);

  const w = 72, h = 32;
  const textCanvas = document.createElement('canvas');
  textCanvas.width = w;
  textCanvas.height = h;
  const ctx = textCanvas.getContext('2d')!;

  const pixels: [number, number][] = [];
  const scale = 2;
  const stepX = 12; // 5*2 + 2px gap
  const startX = Math.floor((w - (signGlyphs.length * stepX - 2)) / 2);
  const startY = Math.floor((h - 7 * scale) / 2);
  // Swap order back to А + А = ♥
  const orderedGlyphs = [signGlyphs[0], signGlyphs[1], signGlyphs[3], signGlyphs[2], signGlyphs[4]];
  orderedGlyphs.forEach((glyph, gi) => {
    const gx = startX + gi * stepX;
    glyph.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        if (row[rx] === '1') {
          for (let sx = 0; sx < scale; sx++) {
            for (let sy = 0; sy < scale; sy++) {
              pixels.push([gx + rx * scale + sx, startY + ry * scale + sy]);
            }
          }
        }
      }
    });
  });

  // 1) Soft cyan outer glow
  ctx.fillStyle = 'rgba(126, 249, 238, 0.28)';
  for (const [px, py] of pixels) {
    ctx.fillRect(px - 2, py - 2, 5, 5);
  }
  // 2) Crisp dark-teal Glow Ink Sac outline
  ctx.fillStyle = '#134E4A';
  for (const [px, py] of pixels) {
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        ctx.fillRect(px + ox, py + oy, 1, 1);
      }
    }
  }
  // 3) Bright aquamarine core
  ctx.fillStyle = '#7EF9EE';
  for (const [px, py] of pixels) {
    ctx.fillRect(px, py, 1, 1);
  }

  const textTex = new CanvasTexture(textCanvas);
  textTex.magFilter = NearestFilter;
  textTex.minFilter = NearestFilter;
  textTex.generateMipmaps = false;
  textTex.colorSpace = SRGBColorSpace;

  const face = new Mesh(
    new PlaneGeometry(1.16, .52),
    new MeshBasicMaterial({
      map: textTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  face.position.z = .068;

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64;
  glowCanvas.height = 32;
  const gctx = glowCanvas.getContext('2d')!;
  const grad = gctx.createRadialGradient(32, 16, 2, 32, 16, 30);
  grad.addColorStop(0, 'rgba(126, 249, 238, 0.55)');
  grad.addColorStop(.55, 'rgba(126, 249, 238, 0.16)');
  grad.addColorStop(1, 'rgba(126, 249, 238, 0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 64, 32);
  const glowTex = new CanvasTexture(glowCanvas);
  const glowPlane = new Mesh(
    new PlaneGeometry(1.22, .56),
    new MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: .44,
      blending: AdditiveBlending,
      depthWrite: false,
    })
  );
  glowPlane.position.z = .072;
  signGroup.add(face, glowPlane);

  const sparkleGeo = new BoxGeometry(.042, .042, .042);
  const sparkleCoords: [number, number, number][] = [
    [-.60, .24, .11],
    [.58, -.20, .11],
    [.12, .35, .10],
  ];
  const signSparkles = sparkleCoords.map(([sx, sy, sz]) => {
    const sp = new Mesh(sparkleGeo, new MeshBasicMaterial({ color: '#7EF9EE', transparent: true, opacity: .85 }));
    sp.position.set(sx, sy, sz);
    signGroup.add(sp);
    return sp;
  });

  return { signGroup, signSparkles };
}

export class IslandMap {
  private readonly cells: (Cell | undefined)[] = new Array(size);
  private readonly surfaces = new Float32Array(size).fill(-Infinity);
  readonly paths: Cell[] = [];
  readonly edge: Cell[] = [];
  readonly pond: Cell[] = [];

  constructor(terrain: Voxels, solid: Voxels) {
    const terrainTop = terrain.columnTops(), solidTop = solid.columnTops();
    for (const top of terrainTop.values()) {
      const [x, y, z] = top;
      const index = gridIndex(x, z);
      const cell = { x, z, y: (y + .5) * UNIT };
      const cap = solidTop.get(x + ',' + z);
      this.surfaces[index] = (Math.max(cap?.[1] ?? y, y) + .5) * UNIT;
      if (x >= 6 && z >= 3 && x <= 9 && z <= 7) { this.pond.push(cell); continue; }
      if ((cap && cap[1] > y)) continue;
      this.cells[index] = cell;
      this.paths.push(cell);
    }
    for (const cell of this.paths) {
      if (neighbors.some(([dx, dz]) => this.surfaces[gridIndex(cell.x + dx, cell.z + dz)] === -Infinity || gridIndex(cell.x + dx, cell.z + dz) < 0)) {
        this.edge.push(cell);
      }
    }
  }

  cell(x: number, z: number) { return this.cells[gridIndex(x, z)]; }
  getSurfaceY(x: number, z: number) { return this.surfaces[gridIndex(Math.round(x / UNIT), Math.round(z / UNIT))] ?? -Infinity; }
  isWalkable(x: number, z: number) { return !!this.cell(Math.round(x / UNIT), Math.round(z / UNIT)); }

  nearest(x: number, z: number, pond = false): Cell {
    let distance = Infinity;
    let best!: Cell;
    for (const cell of pond ? this.pond : this.paths) {
      const delta = (x - cell.x * UNIT) ** 2 + (z - cell.z * UNIT) ** 2;
      if (delta < distance) { best = cell; distance = delta; }
    }
    return best;
  }
}

export function buildIsland() {
  const terrain = new Voxels(), v = new Voxels();
  for (let x = -12; x <= 12; x++) {
    for (let z = -12; z <= 10; z++) {
      const edge = (x / 12.5) ** 2 + ((z + 1) / 11.5) ** 2;
      const terrace = x >= -12 && x <= -5 && z >= -10 && z <= -6 && !(x <= -11 && z === -10);
      const pond = x >= 6 && x <= 9 && z >= 3 && z <= 7;
      // Keep both open cliff faces of the pond corner (z > 7 along x=6..9, and x > 9 along z=4..7) completely open for the two-sided waterfall!
      if ((x >= 6 && x <= 9 && z > 7) || (z >= 4 && z <= 7 && x > 9)) continue;
      if (edge > .95 + hash(x, z) * .12 && !terrace && !pond) continue;
      const ridge = z < -5 && x > -5 && x < 7;
      const top = terrace ? 0 : pond ? -3 : ridge ? (z < -6 ? 2 : 1) : edge > .72 ? -1 : 0;
      const depth = Math.round(2 + (1 - Math.min(edge, .98)) * 6 + hash(z, x) * 2);
      for (let y = -depth; y <= top; y++) {
        const color = y === top
          ? (pond ? ['#55948F', '#55818B', '#5FA39D'][Math.floor(hash(x, z) * 3)] : gardenFloor(x, z) ?? grasses[Math.floor(hash(x, z) * 4)])
          : rocks[Math.floor(hash(x + y, z) * 3)];
        terrain.box(x, y, z, 1, 1, 1, color);
      }
      if (!terrace && !pond && edge > .4 && hash(z - 3, x) > .88) {
        v.box(x, top + 1, z, 1, 1, 1, hash(x - 4, z) > .3 ? p.meadow : '#C7AB7E');
      }
      if (hash(z + 9, x) > .93 && edge > .32) terrain.box(x, -depth - 2, z, 1, 2, 1, p.rockShade);
    }
  }

  // Wooden sitting benches around campfire (removed chunky full-height stone wall blocks)
  for (const z of [3, -3]) {
    v.box(-2, 1, z, 5, 1, 1, p.woodShade).box(-2, 1, z, 1, 1, 1, p.wood).box(2, 1, z, 1, 1, 1, p.wood);
  }
  v.box(4, 2, -6, 1, 2, 1, p.woodShade);
  v.box(-5, 1, -1, 1, 1, 1, p.wood);
  buildGarden(v);

  const colliders = new Voxels().merge(v);
  colliders.box(-1, 1, -1, 3, 1, 3, p.woodShade);
  colliders.box(-11, 1, -6, 2, 1, 1, '#3A6622');
  colliders.box(chest.x, 1, chest.z, 1, 2, 1, p.woodShade);
  colliders.box(-9, 0, -5, 3, 2, 3, p.moss);
  colliders.box(-7, 1, -5, 1, 2, 1, p.rockShade).box(5, 1, 6, 1, 2, 1, p.rockShade);

  const map = new IslandMap(terrain, colliders);
  const island = terrain.merge(v).mesh(UNIT);

  // Unmistakable cozy voxel campfire: low cobblestone firepit ring, charred ash bed, crisscrossed logs & glowing embers
  const campfire = new Group();
  campfire.position.set(0, .5 * UNIT, 0);
  const logs = new Voxels();
  // Low circular cobblestone ring (radius ~7.5 mini-voxels, height 2)
  const stoneCols = ['#524C5E', '#676174', '#3E394A'];
  const ringPts: [number, number][] = [
    [-7, -2], [-7, 0], [-7, 2], [6, -2], [6, 0], [6, 2],
    [-2, -7], [0, -7], [2, -7], [-2, 6], [0, 6], [2, 6],
    [-5, -5], [-5, 4], [4, -5], [4, 4],
  ];
  ringPts.forEach(([rx, rz], i) => {
    logs.box(rx, 0, rz, 2, i % 3 === 0 ? 3 : 2, 2, stoneCols[i % stoneCols.length]);
  });
  // Dark ash pit center
  logs.box(-4, 0, -4, 9, 1, 9, '#231A1D');
  // Crisscrossed wooden campfire logs (distinct bark brown + charred tips)
  logs.box(-6, 1, -2, 13, 2, 2, '#6E452B').box(-6, 1, 1, 13, 2, 2, '#573420')
    .box(-2, 1, -6, 2, 2, 13, '#573420').box(1, 1, -6, 2, 2, 13, '#6E452B')
    // Angled upper teepee log tips leaning inward toward the fire
    .box(-5, 3, -1, 4, 2, 2, '#7D5134').box(2, 3, 0, 4, 2, 2, '#633D25')
    .box(-1, 3, -5, 2, 2, 4, '#633D25').box(0, 3, 2, 2, 2, 4, '#7D5134')
    // Dark charred inner log faces facing the coals
    .box(-2, 3, -1, 1, 2, 2, '#2D1C18').box(2, 3, 0, 1, 2, 2, '#2D1C18');
  const logMesh = logs.mesh(.068);
  logMesh.position.y = .034;
  const embers = new Voxels();
  embers.box(-3, 1, -3, 7, 2, 7, '#D93B1A')
    .box(-2, 2, -2, 5, 2, 5, '#F57B20')
    .box(-1, 3, -1, 3, 1, 3, '#FFBE4F');
  const emberMesh = new Mesh(embers.mesh(.068).geometry, new MeshBasicMaterial({ vertexColors: true }));
  emberMesh.position.y = .034;
  campfire.add(logMesh, emberMesh);

  const backLantern = makeLanternPost(1).group;
  backLantern.position.set(-7 * UNIT, .5 * UNIT, -5 * UNIT);
  const { signGroup, signSparkles } = buildGlowSign();
  const { group: gardenGroup, melon } = gardenDetails(UNIT);
  island.add(campfire, backLantern, signGroup, gardenGroup);

  return { island, map, signSparkles, melon };
}
