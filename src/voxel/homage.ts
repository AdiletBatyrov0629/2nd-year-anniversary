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
  v.box(-10, 1, -9, 1, 3, 1, '#71955E').box(-10, 1, -7, 1, 2, 1, '#8BA871').box(-9, 1, -8, 1, 3, 1, '#6F8D57');
  v.box(-11, 1, -6, 2, 1, 1, '#6E9B3C');
  v.box(-8, 1, -7, 1, 1, 1, '#5F7B50').box(-8, 2, -7, 1, 1, 1, '#99615D');
}

export function gardenDetails() {
  const v = new Voxels();
  for (const x of [-69, -66, -63, -60]) v.box(x, 4, -34, 1, 6, 1, '#496D3D');
  for (const [x, z] of [[-55, -43], [-35, -44]]) {
    v.box(x, 4, z, 1, 5, 1, '#718D57').box(x - 2, 9, z, 5, 1, 1, p.cream).box(x, 9, z - 2, 1, 1, 5, p.cream).box(x, 10, z, 1, 1, 1, p.gold);
  }
  return v.mesh(.062);
}
