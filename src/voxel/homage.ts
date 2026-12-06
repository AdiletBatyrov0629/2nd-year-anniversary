import { BoxGeometry, CanvasTexture, Group, Mesh, MeshLambertMaterial, NearestFilter, SRGBColorSpace } from 'three';
import { palette as p } from '../config/palette';
import { Voxels } from './mesher';

export const cherry = { x: -7, z: -9 };
export const chest = { x: -9, z: -6 };

export function gardenFloor(x: number, z: number) {
  if (x >= -9 && x <= -5 && z >= -10 && z <= -7) return z <= -10 || x === -5 ? '#86709A' : '#DDC9A1';
}

// 5x5 mathematically symmetric trunk matching refs/minecraft_homage.PNG orientation
// Rows ordered top (y=4) down to bottom (y=0); each arm is 2 blocks from center + 2-block 90-deg turn
const trunkGrid = [
  '#.###', // y = 4 (world y = 5)
  '#.#..', // y = 3 (world y = 4)
  '#####', // y = 2 (world y = 3)
  '..#.#', // y = 1 (world y = 2)
  '###.#', // y = 0 (world y = 1)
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

  // Lush symmetric pink sakura canopy strictly above the 5x5 trunk (y = 6..9)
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
  // Outer petal accents outside the 5x5 trunk footprint
  v.box(x - 3, 6, z, 1, 1, 1, petals[0]).box(x + 3, 6, z, 1, 1, 1, petals[0]);
  v.box(x, 6, z - 2, 1, 1, 1, petals[2]).box(x, 6, z + 2, 1, 1, 1, petals[2]);

  v.box(-11, 1, -8, 1, 4, 1, p.woodShade).box(-12, 4, -9, 3, 2, 3, '#687E52').box(-11, 6, -8, 2, 1, 2, '#83946A');
  v.box(-10, 1, -9, 1, 3, 1, '#71955E').box(-9, 1, -8, 1, 3, 1, '#6F8D57');
}

function makeMelonMesh(unit: number) {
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
  const melon = new Mesh(
    new BoxGeometry(unit * 1.04, unit * 1.04, unit * 1.04),
    [sideMat, sideMat, topMat, topMat, sideMat, sideMat]
  );
  melon.position.set(-10.5 * unit, 1.02 * unit, -6 * unit);
  return melon;
}

export function gardenDetails(unit = .38) {
  const group = new Group();
  const v = new Voxels();
  for (const [x, z] of [[-55, -43], [-35, -44]]) {
    v.box(x, 4, z, 1, 5, 1, '#718D57').box(x - 2, 9, z, 5, 1, 1, p.cream).box(x, 9, z - 2, 1, 1, 5, p.cream).box(x, 10, z, 1, 1, 1, p.gold);
  }
  group.add(v.mesh(.062), makeMelonMesh(unit));
  return group;
}
