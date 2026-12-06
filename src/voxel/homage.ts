import { BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, NearestFilter, SRGBColorSpace, Vector3 } from 'three';
import { palette as p } from '../config/palette';
import { Voxels } from './mesher';

export const cherry = { x: -7, z: -9 };
export const chest = { x: -9, z: -6 };

export function gardenFloor(x: number, z: number) {
  if (x >= -9 && x <= -5 && z >= -10 && z <= -7) return z <= -10 || x === -5 ? '#86709A' : '#DDC9A1';
}

// 5x5 mathematically symmetric trunk matching refs/minecraft_homage.PNG orientation
const trunkGrid = [
  '#.###',
  '#.#..',
  '#####',
  '..#.#',
  '###.#',
] as const;

export function buildGarden(v: Voxels) {
  const { x, z } = cherry;
  const bark = ['#3E232B', '#2E1820'];
  trunkGrid.forEach((row, rowIndex) => {
    const wy = 5 - rowIndex;
    for (let ix = 0; ix < 5; ix++) {
      if (row[ix] === '#') {
        v.box(x + ix - 2, wy, z, 1, 1, 1, bark[(ix + rowIndex) % 2]);
      }
    }
  });

  const petals = ['#F3AFCB', '#E792B6', '#FAD3E3'];
  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let y = 6; y <= 9; y++) {
        if (Math.abs(dx) * .85 + Math.abs(dz) + Math.abs(y - 7.4) * 1.4 > 4.9) continue;
        const index = (Math.abs(dx) * 3 + Math.abs(dz) * 5 + y) % 3;
        v.box(x + dx, y, z + dz, 1, 1, 1, petals[index]);
      }
    }
  }
  v.box(x - 3, 6, z, 1, 1, 1, petals[0]).box(x + 3, 6, z, 1, 1, 1, petals[0]);
  v.box(x, 6, z - 2, 1, 1, 1, petals[2]).box(x, 6, z + 2, 1, 1, 1, petals[2]);

  v.box(-11, 1, -8, 1, 4, 1, p.woodShade).box(-12, 4, -9, 3, 2, 3, '#687E52').box(-11, 6, -8, 2, 1, 2, '#83946A');
  v.box(-10, 1, -9, 1, 3, 1, '#71955E').box(-9, 1, -8, 1, 3, 1, '#6F8D57');
}

function makeFullMelonMesh(unit: number) {
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = sideCanvas.height = 16;
  const sctx = sideCanvas.getContext('2d')!;
  const dark = '#3A6622', light = '#78A93A', mid = '#56882E', hi = '#92C14F';
  for (let x = 0; x < 16; x++) {
    const band = x % 4;
    for (let y = 0; y < 16; y++) {
      const jitter = (x * 7 + y * 13) % 5 === 0;
      if (band === 0) sctx.fillStyle = jitter ? mid : dark;
      else if (band === 1) sctx.fillStyle = jitter ? dark : mid;
      else if (band === 2) sctx.fillStyle = jitter ? hi : light;
      else sctx.fillStyle = jitter ? mid : light;
      sctx.fillRect(x, y, 1, 1);
    }
  }
  const sideTex = new CanvasTexture(sideCanvas);
  sideTex.magFilter = NearestFilter;
  sideTex.minFilter = NearestFilter;
  sideTex.generateMipmaps = false;
  sideTex.colorSpace = SRGBColorSpace;

  const topCanvas = document.createElement('canvas');
  topCanvas.width = topCanvas.height = 16;
  const tctx = topCanvas.getContext('2d')!;
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < 16; y++) {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (d > 6.2 || (d > 3.2 && d < 4.6)) tctx.fillStyle = dark;
      else if ((x + y) % 3 === 0) tctx.fillStyle = mid;
      else tctx.fillStyle = light;
      tctx.fillRect(x, y, 1, 1);
    }
  }
  tctx.fillStyle = '#2B4B19';
  tctx.fillRect(6, 6, 4, 4);
  tctx.fillStyle = '#8BB84E';
  tctx.fillRect(7, 7, 2, 2);

  const topTex = new CanvasTexture(topCanvas);
  topTex.magFilter = NearestFilter;
  topTex.minFilter = NearestFilter;
  topTex.generateMipmaps = false;
  topTex.colorSpace = SRGBColorSpace;

  const sideMat = new MeshLambertMaterial({ map: sideTex });
  const topMat = new MeshLambertMaterial({ map: topTex });
  const sz = unit * 1.04;
  const mesh = new Mesh(
    new BoxGeometry(sz, sz, sz),
    [sideMat, sideMat, topMat, topMat, sideMat, sideMat]
  );
  mesh.position.y = sz * .5;
  return mesh;
}

function makeMelonVoxelStage(stage: 1 | 2 | 3 | 4, unit: number) {
  const s = (unit * 1.04) / 6;
  const v = new Voxels();
  const dark = '#3A6622', light = '#78A93A', mid = '#56882E';
  const rind = '#B8D68D', flesh = '#E35263', fleshHi = '#F06A7A', seed = '#241920';

  if (stage === 4) {
    // Tiny green sprout/stem left after final bite
    v.box(0, 0, 0, 1, 2, 1, '#4E8F36')
      .box(-1, 2, 0, 1, 1, 1, '#78B84E')
      .box(1, 2, 0, 1, 1, 1, '#68A642')
      .box(0, 2, 1, 1, 1, 1, '#78B84E');
    const m = v.mesh(s);
    m.position.y = s * .5;
    return m;
  }

  // 6x6x6 voxel melon grid centered at x=-3..2, y=0..5, z=-3..2
  for (let x = -3; x <= 2; x++) {
    for (let y = 0; y <= 5; y++) {
      for (let z = -3; z <= 2; z++) {
        // Bite masks per stage
        if (stage === 1 && x >= 0 && y >= 2 && z >= 0) continue; // corner bitten out
        if (stage === 2 && x >= 0) continue;                     // half melon left
        if (stage === 3 && (x >= 0 || z >= 0 || y >= 4)) continue; // last wedge slice
        const onOuter = x === -3 || x === 2 || y === 0 || y === 5 || z === -3 || z === 2;
        const onCut = (stage === 1 && ((x === -1 && y >= 2 && z >= 0) || (y === 1 && x >= 0 && z >= 0) || (z === -1 && x >= 0 && y >= 2)))
          || (stage === 2 && x === -1)
          || (stage === 3 && (x === -1 || z === -1 || y === 3));
        let col: string;
        if (onCut && !onOuter) {
          const isSeed = ((x * 5 + y * 7 + z * 3) & 7) === 0;
          col = isSeed ? seed : ((x + y + z) % 2 === 0 ? flesh : fleshHi);
        } else if (onCut) {
          col = rind;
        } else if (onOuter) {
          col = (x + z) % 2 === 0 ? dark : (y % 2 === 0 ? light : mid);
        } else {
          col = flesh;
        }
        v.box(x, y, z, 1, 1, 1, col);
      }
    }
  }
  const m = v.mesh(s);
  m.position.y = s * .5;
  return m;
}

export class EdibleMelon {
  readonly group = new Group();
  readonly hitMesh: Mesh;
  readonly worldPos: Vector3;
  private readonly stages: Mesh[];
  private stage = 0; // 0=full, 1=bitten corner, 2=half, 3=last slice, 4=sprout
  private regrowTime = -1;
  private squash = 0;

  constructor(unit: number) {
    this.worldPos = new Vector3(-10.5 * unit, .5 * unit, -6 * unit);
    this.group.position.copy(this.worldPos);
    this.stages = [
      makeFullMelonMesh(unit),
      makeMelonVoxelStage(1, unit),
      makeMelonVoxelStage(2, unit),
      makeMelonVoxelStage(3, unit),
      makeMelonVoxelStage(4, unit),
    ];
    for (let i = 0; i < this.stages.length; i++) {
      this.stages[i].visible = i === 0;
      this.group.add(this.stages[i]);
    }
    // Invisible stable hit box so all stages (even tiny sprout or half-melon) are easy to tap
    this.hitMesh = new Mesh(
      new BoxGeometry(unit * 1.25, unit * 1.25, unit * 1.25),
      new MeshBasicMaterial({ visible: false })
    );
    this.hitMesh.position.y = unit * .55;
    this.hitMesh.userData.melon = true;
    this.group.add(this.hitMesh);
  }

  private showStage(idx: number) {
    for (let i = 0; i < this.stages.length; i++) this.stages[i].visible = i === idx;
  }

  bite(): 'eat' | 'burp' | 'sprout' {
    if (this.stage >= 4) {
      this.squash = .35;
      return 'sprout';
    }
    this.stage++;
    this.showStage(this.stage);
    this.stages[this.stage].scale.setScalar(1);
    this.squash = 1;
    if (this.stage === 4) {
      this.regrowTime = 0;
      return 'burp';
    }
    this.regrowTime = -1;
    return 'eat';
  }

  update(dt: number, t: number): boolean {
    let regrown = false;
    if (this.squash > 0) {
      this.squash = Math.max(0, this.squash - dt * 4.2);
      const s = Math.sin(this.squash * Math.PI);
      this.group.scale.set(1 + s * .24, 1 - s * .22, 1 + s * .24);
    } else {
      this.group.scale.setScalar(1);
    }

    if (this.regrowTime >= 0) {
      this.regrowTime += dt;
      // 0..2.5s sprout gently sways; 2.5..8.5s grows baby -> medium -> full ripe melon!
      if (this.regrowTime < 2.5) {
        this.showStage(4);
        this.stages[4].rotation.z = Math.sin(t * 5) * .12;
      } else if (this.regrowTime < 8.5) {
        const p = (this.regrowTime - 2.5) / 6.0; // 0..1
        this.showStage(0);
        const sc = .32 + p * .68;
        this.stages[0].scale.setScalar(sc);
        this.stages[0].position.y = (.38 * 1.04 * .5) * sc;
      } else {
        this.regrowTime = -1;
        this.stage = 0;
        this.showStage(0);
        this.stages[0].scale.setScalar(1);
        this.stages[0].position.y = .38 * 1.04 * .5;
        this.squash = .85;
        regrown = true;
      }
    }
    return regrown;
  }
}

export function gardenDetails(unit = .38) {
  const group = new Group();
  const v = new Voxels();
  for (const [x, z] of [[-55, -43], [-35, -44]]) {
    v.box(x, 4, z, 1, 5, 1, '#718D57').box(x - 2, 9, z, 5, 1, 1, p.cream).box(x, 9, z - 2, 1, 1, 5, p.cream).box(x, 10, z, 1, 1, 1, p.gold);
  }
  const melon = new EdibleMelon(unit);
  group.add(v.mesh(.062), melon.group);
  return { group, melon };
}
