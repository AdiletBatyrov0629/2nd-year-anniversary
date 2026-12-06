import { Box3, Group, Mesh, MeshLambertMaterial, Vector3 } from 'three';
import { Voxels } from './mesher';
import { palette as p } from '../config/palette';
import { anchors, makeLanternPost, UNIT, type Anchor } from './island';

const cream = p.cream, dark = '#211a25';
const unit = .105;
const eye = (v: Voxels,x: number,y: number,z: number) => v.box(x,y,z,1,1,1,dark);

export type Actor = { root: Group; origin: Vector3; footOffset:number; radius:number; lid?:Group };

function cat(v: Voxels, coat: string, stripe: string, boss: boolean) {
  v.box(-4,2,-4,9,6,9,coat).box(-3,6,1,7,4,5,coat);
  for (const x of [-3,2]) for (const z of [-3,2]) v.box(x,0,z,2,3,2,coat);
  v.box(-3,10,2,2,3,2,coat).box(2,10,2,2,3,2,coat).box(-3,10,4,1,2,1,'#d9908a').box(3,10,4,1,2,1,'#d9908a');
  v.box(3,3,-6,2,2,3,coat).box(3,5,-6,2,4,2,coat).box(1,8,-5,4,2,2,stripe);
  for (const z of [-3,-1,1]) v.box(-2,8,z,4,1,1,stripe);
  v.box(0,7,6,1,1,1,'#e896a4');
  if (boss) {
    v.box(-4,2,-5,9,5,1,'#252033').box(-5,2,-3,1,5,7,'#33273f').box(5,2,-3,1,5,7,'#33273f');
    v.box(-2,10,3,5,1,2,p.ochre).box(-2,11,4,1,2,1,p.gold).box(0,11,4,1,3,1,p.gold).box(2,11,4,1,2,1,p.gold).box(0,11,2,2,1,1,p.moss);
  }
}

function makeMaxiTeaBottle() {
  const s = .052;
  const body = new Voxels();
  // Amber iced-tea body & shoulders (4x4 footprint)
  body.box(0, 0, 0, 4, 3, 4, '#C66A1F')
    .box(0, 6, 0, 4, 2, 4, '#D97E2B')
    // Tapered amber neck (2x2 centered)
    .box(1, 8, 1, 2, 2, 2, '#E4953F');
  // Wrap-around green-and-yellow Maxi-Tea (Lemon) label on all 4 sides
  body.box(0, 3, 0, 4, 1, 4, '#4E9F3D')
    .box(0, 4, 0, 4, 1, 4, '#F4D03F')
    .box(0, 5, 0, 4, 1, 4, '#4E9F3D')
    // Tiny white & lemon front accent
    .box(1, 4, 3, 2, 1, 1, '#FFFBE6')
    .box(2, 5, 3, 1, 1, 1, '#F4D03F')
    // Bright yellow bottle cap
    .box(1, 10, 1, 2, 1, 2, '#F4D03F');
  const mesh = body.mesh(s);
  const mat = new MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .92 });
  const bottle = new Mesh(mesh.geometry, mat);
  bottle.position.set(.44, .06, .28);
  return bottle;
}

export function makeActor(id: Anchor): Actor {
  const v = new Voxels();
  const root = new Group();
  const origin = new Vector3(...anchors[id]).multiplyScalar(UNIT);
  let lid: Group | undefined;
  switch (id) {
    case 'catA': case 'catB': case 'boss':
      cat(v,id==='catA'?'#82738e':id==='catB'?'#bd7540':'#81718e',id==='catB'?'#88502e':'#584960',id==='boss');
      eye(v,-2,8,6); eye(v,2,8,6);
      break;
    case 'rice':
      v.box(-4,0,-3,9,3,7,cream).box(-3,3,-3,7,2,7,'#fff2dd').box(-2,5,-2,5,2,5,cream)
        .box(-1,7,-1,3,1,3,cream).box(-3,5,0,2,3,2,cream).box(2,5,0,2,3,2,cream).box(-2,0,4,5,3,1,'#303a36');
      eye(v,-2,4,4); eye(v,2,4,4);
      v.box(-3,3,4,1,1,1,'#d9a5a0').box(3,3,4,1,1,1,'#d9a5a0');
      break;
    case 'octopus':
      v.box(-3,3,-3,7,5,7,'#abdfca').box(-2,8,-2,5,1,5,'#c1f1df').box(-4,4,-2,9,3,5,'#7CD9B8');
      for (const x of [-3,0,3]) for (const z of [-2,2]) v.box(x,1,z,1,3,1,'#69a892').box(x,0,z,1,1,1,'#7CD9B8');
      v.box(-3,5,4,2,1,1,'#305c59').box(2,5,4,2,1,1,'#305c59').box(0,4,4,1,1,1,'#e9bea9');
      break;
    case 'bird':
      v.box(-3,1,-3,7,5,7,'#e7a23b').box(-2,5,0,5,3,4,'#f2ba4c').box(-3,5,4,7,2,1,'#594032')
        .box(-1,5,5,3,1,2,'#ed813f').box(-4,2,-2,1,3,5,'#af692f').box(4,2,-2,1,3,5,'#af692f')
        .box(-2,2,-5,4,2,2,'#c97d32').box(-2,8,0,5,1,3,p.gold).box(-1,9,0,3,1,2,p.gold).box(0,10,0,1,1,1,cream);
      eye(v,-2,6,5); eye(v,2,6,5);
      break;
    case 'duck':
      v.box(-3,1,-3,7,5,7,'#c4b2d7').box(-3,5,-2,7,5,6,cream).box(-3,6,4,7,2,2,'#df9265')
        .box(-4,2,-1,1,3,4,cream).box(4,2,-1,1,3,4,cream).box(-2,0,2,2,1,3,'#d58b65').box(1,0,2,2,1,3,'#d58b65');
      eye(v,-2,8,4); eye(v,2,8,4);
      root.add(makeMaxiTeaBottle());
      break;
    case 'fish':
      v.box(-4,1,-3,9,4,7,'#5fabc0').box(-3,0,-2,7,1,6,'#a7d7d2').box(-4,2,0,9,3,2,'#394e4f')
        .box(-3,5,-1,7,1,4,'#ef9276').box(-3,6,1,7,1,1,'#ffc0a0').box(-2,2,-5,5,3,2,'#5f83a3')
        .box(-3,4,4,2,2,1,'#F2E7D3').box(2,4,4,2,2,1,'#F2E7D3').box(-2,2,4,5,1,1,dark)
        .box(-1,2,5,1,1,1,'#F2E7D3').box(1,2,5,1,1,1,'#F2E7D3').box(0,1,5,1,1,2,p.red);
      eye(v,-2,4,5); eye(v,2,5,5);
      break;
    case 'pinata': {
      for (const x of [-3,2]) for (const z of [-4,2]) v.box(x,0,z,2,4,2,'#8972bc');
      for (let y=3;y<8;y++) v.box(-4,y,-5,9,1,10,['#ad8cc4','#938bca','#cab0dc'][y%3]);
      v.box(-3,7,2,7,5,4,'#b79dce').box(-3,7,6,7,2,2,'#d99eb7')
        .box(-3,12,3,2,2,2,'#b79dce').box(2,12,3,2,2,2,'#b79dce').box(0,12,5,1,3,1,p.gold)
        .box(-2,8,0,5,4,2,'#7777ba').box(-2,10,2,6,3,1,'#8eaae2').box(0,5,-7,3,3,2,'#9580c4')
        .box(5,5,-1,1,1,3,p.mint).box(5,6,0,1,1,2,p.gold).box(5,7,1,1,1,1,'#e595ab');
      eye(v,-2,10,6); eye(v,2,10,6);
      break;
    }
    case 'chocolate': case 'chocolateB': case 'sweet':
      v.box(-3,0,-2,7,7,4,p.chocolate).box(-3,0,2,7,2,1,'#9a748a');
      for (const x of [-3,0,2]) for (const y of [3,6]) v.box(x,y,2,2,1,1,'#805039');
      eye(v,-2,4,2); eye(v,2,4,2);
      if(id==='sweet') {
        v.box(-3,3,2,2,1,1,'#C98688').box(2,3,2,2,1,1,'#C98688').box(0,3,2,1,1,1,dark);
        v.box(-2,10,0,2,1,1,'#D68BA6').box(1,10,0,2,1,1,'#D68BA6')
          .box(-2,9,0,5,1,1,'#D68BA6').box(-1,8,0,3,1,1,'#D68BA6').box(0,7,0,1,1,1,'#D68BA6');
      } else {
        v.box(-3,5,2,2,1,1,p.red).box(2,5,2,2,1,1,p.red).box(-1,3,2,3,1,1,dark);
      }
      break;
    case 'chest':
      v.box(-2,-2,-2,5,4,5,p.woodShade).box(-2,0,-2,5,1,5,p.wood).box(0,1,3,1,1,1,p.gold);
      lid=new Group();
      lid.position.set(0,.16,-.20);
      lid.add(new Voxels().box(-2,0,0,5,2,5,p.wood).box(-2,0,4,5,1,1,p.woodShade).box(0,0,5,1,1,1,p.gold).mesh(unit));
      root.add(lid);
      origin.y=.40;
      break;
    case 'radio':
      v.box(-3,0,-2,7,4,4,'#784d3c').box(-2,1,2,3,2,1,'#302430').box(2,2,2,1,1,1,p.mint).box(2,4,-1,1,3,1,'#baa087');
      origin.y += .21;
      break;
    case 'bush':
      v.box(-5,0,-3,11,3,7,'#526645').box(-3,2,-4,8,3,9,'#728154').box(-2,5,-2,5,1,5,'#83905a')
        .box(-4,3,3,1,1,1,p.ochre).box(3,4,2,1,1,1,p.gold);
      break;
    case 'lantern': {
      const { group } = makeLanternPost(-1);
      root.add(group);
      origin.set(5*UNIT,.5*UNIT,6*UNIT);
      root.position.copy(origin);
      root.userData.actor = id;
      return {root,origin,footOffset:0,radius:.24};
    }
    case 'wispA': case 'wispB':
      v.box(-1,2,-1,3,3,3,p.mint).box(0,1,0,1,1,1,'#5eaf97').box(0,5,0,1,1,1,'#dbfae5');
      break;
  }
  root.add(v.mesh(unit));
  const bounds=new Box3().setFromObject(root);
  root.position.copy(origin);
  root.userData.actor = id;
  return {root,origin,footOffset:-bounds.min.y,radius:Math.max(bounds.max.x,-bounds.min.x,bounds.max.z,-bounds.min.z)*.66,lid};
}
