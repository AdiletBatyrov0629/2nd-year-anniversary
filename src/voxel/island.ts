import { Voxels } from './mesher';
import { palette as p } from '../config/palette';

export const UNIT = .38;
export const camp = [0, .3, 0] as const;
const hash = (x: number, z: number) => {
  const value = Math.sin(x*124.4 + z*77.5)*43758.5;
  return value - Math.floor(value);
};
const grasses = [p.moss, '#63704c', '#788057', '#566447'];
const rocks = [p.rock, '#403257', '#594774', p.lilac];
export const anchors = {
  rice: [-6, 1, 4], octopus: [8, 0, -3], bird: [-8, 0, -4],
  duck: [5, 1, 5], fish: [8, -2, 5], pinata: [1, 3, -8],
  boss: [1, 3, -8], bush: [-8, 0, -4], lantern: [5, 1, 6],
  radio: [-5, 1, -1], wispA: [7, 1, -5], wispB: [9, 1, -2],
  chocolate: [11, -1, 1], catA: [-2, 1, -2], catB: [3, 1, -1],
} as const;
export type Anchor = keyof typeof anchors;

export function buildIsland() {
  const v = new Voxels();
  for (let x = -12; x <= 12; x++) for (let z = -12; z <= 10; z++) {
    const edge = (x/12.5)**2 + ((z+1)/11.5)**2;
    if (edge > .95 + hash(x,z)*.12) continue;
    const pond = x >= 6 && z >= 3 && x <= 10 && z <= 7;
    const ridge = z < -5 && x > -5 && x < 7;
    const top = pond ? -3 : ridge ? (z < -6 ? 2 : 1) : edge > .72 ? -1 : 0;
    const depth = Math.round(2+(1-edge)*6+hash(z,x)*2);
    for (let y = -depth; y <= top; y++) {
      const color = y === top ? (pond ? ['#408e8d','#497e89','#4c9a95'][Math.floor(hash(x,z)*3)] : grasses[Math.floor(hash(x,z)*4)]) : rocks[Math.min(3,Math.floor(hash(x+y,z)*3.25))];
      v.box(x,y,z,1,1,1,color);
    }
    if (!pond && edge > .4 && hash(z-3,x) > .8) {
      v.box(x,top+1,z,1,1,1,hash(x-4,z)>.3 ? '#89935d' : '#d8a458');
    }
    if (hash(z+9,x) > .93 && edge > .32) v.box(x,-depth-2,z,1,2,1,'#544063');
  }

  for (const [x,z] of [[-2,0],[-1,-1],[0,-1],[1,-1],[2,0],[1,1],[0,1],[-1,1]]) {
    v.box(x,1,z,1,1,1, hash(x,z) > .5 ? '#aa8d7c' : '#786778');
  }
  v.box(-1,1,0,3,1,1,'#563729').box(0,1,-1,1,1,3,'#694132');
  for (const z of [3,-3]) {
    v.box(-2,1,z,5,1,1,'#754e37').box(-2,1,z,1,1,1,'#aa7750').box(2,1,z,1,1,1,'#aa7750');
  }
  for (const [x,z] of [[-7,-5],[5,6]]) {
    v.box(x,0,z,1,5,1,'#574035').box(x,4,z,2,1,1,'#8d6239').box(x+1,5,z,1,1,1,p.gold).box(x+1,6,z,1,1,1,'#805334');
  }
  for (let x = -6; x <= -2; x++) {
    v.box(x,2,-7,1,x%2===0?3:1,1,x%2===0 ? '#785747' : '#a57b55');
  }
  v.box(4,2,-6,1,2,1,'#886543').box(3,4,-6,3,1,1,'#ba8f5d');
  v.box(-5,1,-1,1,1,1,'#906545');
  const island=v.mesh(UNIT);
  const glyphs=[
    ['111','100','100','100','111'], ['011','011','101','101','101'],
    ['111','101','101','101','111'], ['00100','00000','10101','11001','10101'],
    ['111','001','111','100','111']
  ];
  const lettering=new Voxels();
  let cursor=0;
  for(const glyph of glyphs) {
    glyph.forEach((row,y)=>Array.from(row).forEach((bit,x)=>{
      if(bit==='1') lettering.box(cursor+x,4-y,0,1,1,1,'#493440');
    }));
    cursor+=glyph[0].length+1;
  }
  const sign=lettering.mesh(.044);
  sign.position.set(3.5*UNIT,3.76*UNIT,-5.48*UNIT);
  island.add(sign);
  return island;
}
