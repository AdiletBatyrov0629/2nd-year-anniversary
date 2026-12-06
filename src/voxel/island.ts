import { Voxels } from './mesher';
import { palette as p } from '../config/palette';
import { buildGarden, chest, gardenDetails, gardenFloor } from './homage';

export const UNIT = .38;
const limits = {x:13,z:13};
const width=limits.x*2+1;
const size=width*(limits.z*2+1);
const gridIndex=(x:number,z:number)=>Math.abs(x)<=limits.x && Math.abs(z)<=limits.z ? x+limits.x+(z+limits.z)*width : -1;
export type Cell = { x:number; z:number; y:number };
export const neighbors=[[1,0],[-1,0],[0,1],[0,-1]] as const;
const hash = (x: number, z: number) => {
  const value = Math.sin(x*124.4 + z*77.5)*43758.5;
  return value - Math.floor(value);
};
const grasses = [p.moss,p.meadow,'#899872','#75855F'];
const rocks = [p.rock,p.rockShade,p.lilac];

export const anchors = {
  rice: [-6, 1, 4], octopus: [8, 0, -3], bird: [-8, 0, -4],
  duck: [5, 1, 5], fish: [8, -2, 5], pinata: [1, 3, -8],
  boss: [1, 3, -8], bush: [-8, 0, -4], lantern: [5, 1, 6],
  radio: [-5, 1, -1], wispA: [7, 1, -5], wispB: [9, 1, -2],
  chocolate: [11, -1, 1], chocolateB: [-10,0,-2], sweet: [3,1,3],
  catA: [-2, 1, -2], catB: [3, 1, -1], chest: [chest.x,1,chest.z],
} as const;
export type Anchor = keyof typeof anchors;

export class IslandMap {
  private readonly cells: (Cell|undefined)[]=new Array(size);
  private readonly surfaces = new Float32Array(size).fill(-Infinity);
  readonly paths:Cell[]=[];
  readonly edge:Cell[]=[];
  readonly pond:Cell[]=[];

  constructor(terrain:Voxels, solid:Voxels) {
    const terrainTop=terrain.columnTops(), solidTop=solid.columnTops();
    for(const top of terrainTop.values()) {
      const [x,y,z]=top;
      const index=gridIndex(x,z);
      const cell={x,z,y:(y+.5)*UNIT};
      const cap=solidTop.get(x+','+z);
      this.surfaces[index]=(Math.max(cap?.[1]??y,y)+.5)*UNIT;
      if(x>=6 && z>=3 && x<=10 && z<=7) { this.pond.push(cell);continue; }
      if((cap && cap[1]>y)) continue;
      this.cells[index]=cell;
      this.paths.push(cell);
    }
    for(const cell of this.paths) if(neighbors.some(([dx,dz])=>this.surfaces[gridIndex(cell.x+dx,cell.z+dz)]===-Infinity || gridIndex(cell.x+dx,cell.z+dz)<0)) this.edge.push(cell);
  }

  cell(x:number,z:number) { return this.cells[gridIndex(x,z)]; }
  getSurfaceY(x:number,z:number) { return this.surfaces[gridIndex(Math.round(x/UNIT),Math.round(z/UNIT))]??-Infinity; }
  isWalkable(x:number,z:number) {return !!this.cell(Math.round(x/UNIT),Math.round(z/UNIT));}

  nearest(x:number,z:number, pond=false):Cell {
    let distance=Infinity;
    let best!:Cell;
    for(const cell of pond?this.pond:this.paths) {
      const delta=(x-cell.x*UNIT)**2+(z-cell.z*UNIT)**2;
      if(delta<distance) {best=cell;distance=delta;}
    }
    return best;
  }
}

export function buildIsland() {
  const terrain=new Voxels(), v=new Voxels();
  for (let x=-12;x<=12;x++) for(let z=-12;z<=10;z++) {
    const edge=(x/12.5)**2+((z+1)/11.5)**2;
    const terrace=x>=-12 && x<=-5 && z>=-10 && z<=-6 && !(x<=-11 && z===-10);
    if(edge>.95+hash(x,z)*.12 && !terrace) continue;
    const pond=x>=6 && z>=3 && x<=10 && z<=7;
    const ridge=z<-5 && x>-5 && x<7;
    const top=terrace?0:pond?-3:ridge?(z<-6?2:1):edge>.72?-1:0;
    const depth=Math.round(2+(1-Math.min(edge,.98))*6+hash(z,x)*2);
    for(let y=-depth;y<=top;y++) {
      const color=y===top ? (pond ? ['#55948F','#55818B','#5FA39D'][Math.floor(hash(x,z)*3)] : gardenFloor(x,z)??grasses[Math.floor(hash(x,z)*4)]) : rocks[Math.floor(hash(x+y,z)*3)];
      terrain.box(x,y,z,1,1,1,color);
    }
    if(!terrace && !pond && edge>.4 && hash(z-3,x)>.88) {
      v.box(x,top+1,z,1,1,1,hash(x-4,z)>.3?p.meadow:'#C7AB7E');
    }
    if(hash(z+9,x)>.93 && edge>.32) terrain.box(x,-depth-2,z,1,2,1,p.rockShade);
  }

  for(const [x,z] of [[-2,0],[-1,-1],[0,-1],[1,-1],[2,0],[1,1],[0,1],[-1,1]]) {
    v.box(x,1,z,1,1,1,hash(x,z)>.5?'#B59C8C':p.lilac);
  }
  v.box(-1,1,0,3,1,1,p.woodShade).box(0,1,-1,1,1,3,p.wood);
  for(const z of [3,-3]) {
    v.box(-2,1,z,5,1,1,p.woodShade).box(-2,1,z,1,1,1,p.wood).box(2,1,z,1,1,1,p.wood);
  }
  for(const [x,z] of [[-7,-5],[5,6]]) {
    v.box(x,0,z,1,5,1,p.woodShade).box(x,4,z,2,1,1,p.wood).box(x+1,5,z,1,1,1,p.gold).box(x+1,6,z,1,1,1,p.woodShade);
  }
  for(let x=-6;x<=-2;x++) v.box(x,2,-7,1,x%2===0?3:1,1,x%2===0?p.woodShade:p.wood);
  v.box(4,2,-6,1,2,1,p.woodShade).box(3,4,-6,3,1,1,p.wood);
  v.box(-5,1,-1,1,1,1,p.wood);
  buildGarden(v);
  const colliders=new Voxels().merge(v);
  colliders.box(chest.x,1,chest.z,1,2,1,p.woodShade);
  colliders.box(-9,0,-5,3,2,3,p.moss);
  const map=new IslandMap(terrain,colliders);
  const island=terrain.merge(v).mesh(UNIT);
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
  island.add(sign,gardenDetails());
  return {island,map};
}
