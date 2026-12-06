import { Box3, Group, Mesh, MeshLambertMaterial, Vector3 } from 'three';
import { Voxels } from './mesher';
import { palette as p } from '../config/palette';
import { anchors, makeLanternPost, UNIT, type Anchor } from './island';

const cream = p.cream, dark = '#211a25';
const unit = .105;
const eye = (v: Voxels,x: number,y: number,z: number) => v.box(x,y,z,1,1,1,dark);

export type Actor = { root: Group; origin: Vector3; footOffset:number; radius:number; lid?:Group };

function cat(v: Voxels, coat: string, stripe: string) {
  v.box(-4,2,-4,9,6,9,coat).box(-3,6,1,7,4,5,coat);
  for (const x of [-3,2]) for (const z of [-3,2]) v.box(x,0,z,2,3,2,coat);
  v.box(-3,10,2,2,3,2,coat).box(2,10,2,2,3,2,coat).box(-3,10,4,1,2,1,'#d9908a').box(3,10,4,1,2,1,'#d9908a');
  v.box(3,3,-6,2,2,3,coat).box(3,5,-6,2,4,2,coat).box(1,8,-5,4,2,2,stripe);
  for (const z of [-3,-1,1]) v.box(-2,8,z,4,1,1,stripe);
  v.box(0,7,6,1,1,1,'#e896a4');
}

function tabbyCat(v: Voxels) {
  const base = '#8E7F6E', sand = '#A3927E', darkStripe = '#3A302A', midStripe = '#4D3F36';
  const creamFace = '#E6DDD0', ochreBridge = '#B88354', terraNose = '#B86B5E', earInner = '#C9A397', pawDark = '#2C2522';
  // Body: warm taupe-beige base with sandy mid-flanks & soft cream chest
  v.box(-4,2,-4,9,6,9,base).box(-4,3,-3,9,3,7,sand).box(-2,2,4,5,4,1,creamFace);
  // Transverse tiger stripes across back & flanks + dark dorsal spine
  v.box(0,7,-4,1,1,5,darkStripe);
  for (const z of [-3,-1,1]) {
    v.box(-3,7,z,7,1,1,darkStripe)
      .box(-4,4,z,1,4,1,midStripe).box(4,4,z,1,4,1,midStripe);
  }
  // Legs with dark paw tips/pads and striped upper legs
  for (const x of [-3,2]) for (const z of [-3,2]) {
    v.box(x,0,z,2,1,2,pawDark).box(x,1,z,2,1,2,sand).box(x,2,z,2,1,2,midStripe);
  }
  // Striped tabby tail with dark charcoal tip
  v.box(3,3,-6,2,2,3,base).box(3,4,-6,2,1,1,darkStripe)
    .box(3,5,-6,2,4,2,sand).box(3,6,-6,2,1,2,darkStripe).box(3,8,-6,2,1,2,midStripe)
    .box(1,8,-5,4,2,2,base).box(1,8,-5,2,2,2,darkStripe);
  // Head (y=6..10, z=1..5) with warm sandy cheeks
  v.box(-3,6,1,7,5,5,base).box(-3,6,5,7,3,1,sand);
  // Iconic tabby "M" forehead stripes & crown stripes
  v.box(-2,9,5,1,2,1,darkStripe).box(0,9,5,1,2,1,darkStripe).box(2,9,5,1,2,1,darkStripe)
    .box(-1,10,5,1,1,1,midStripe).box(1,10,5,1,1,1,midStripe)
    .box(-2,10,1,1,1,4,midStripe).box(0,10,1,1,1,4,darkStripe).box(2,10,1,1,1,4,midStripe)
    .box(-3,7,3,1,1,2,midStripe).box(3,7,3,1,1,2,midStripe);
  // Soft light-cream eye rims/eyelids & gentle cream chin (no white bar in mouth)
  v.box(-3,8,5,1,1,1,creamFace).box(-1,8,5,1,1,1,creamFace).box(-2,7,5,1,1,1,creamFace)
    .box(1,8,5,1,1,1,creamFace).box(3,8,5,1,1,1,creamFace).box(2,7,5,1,1,1,creamFace)
    .box(-1,6,5,3,1,1,creamFace);
  // Warm rufous-ochre nose bridge & terracotta-pink nose tip
  v.box(0,8,5,1,2,1,ochreBridge).box(0,8,6,1,1,1,ochreBridge).box(0,7,6,1,1,1,terraNose);
  // Standing ears: dark-brown outer rim + soft beige-pink inner ear
  v.box(-3,11,2,2,3,2,midStripe).box(-3,13,2,2,1,2,darkStripe).box(-2,11,3,1,2,1,earInner)
    .box(2,11,2,2,3,2,midStripe).box(2,13,2,2,1,2,darkStripe).box(2,11,3,1,2,1,earInner);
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
    case 'catA':
      tabbyCat(v);
      eye(v,-2,8,6); eye(v,2,8,6);
      break;
    case 'catB':
      cat(v,'#bd7540','#88502e');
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
      v.box(-3,1,-3,7,5,7,'#e7a23b').box(-2,5,0,5,3,5,'#f2ba4c')
        .box(-1,5,5,3,1,2,'#ed813f').box(-4,2,-2,1,3,5,'#af692f').box(4,2,-2,1,3,5,'#af692f')
        .box(-2,2,-5,4,2,2,'#c97d32').box(-2,8,0,5,1,3,p.gold).box(-1,9,0,3,1,2,p.gold).box(0,10,0,1,1,1,cream)
        // Cool 007 pixel sunglasses (jet-black frames, temples, bridge + crisp lens glint)
        .box(-3,6,5,3,2,1,'#14121C').box(1,6,5,3,2,1,'#14121C').box(0,7,5,1,1,1,'#14121C')
        .box(-3,7,2,1,1,3,'#14121C').box(3,7,2,1,1,3,'#14121C')
        .box(-2,7,5,1,1,1,'#F5F7FF').box(-1,6,5,1,1,1,'#8ED8F8')
        .box(2,7,5,1,1,1,'#F5F7FF').box(3,6,5,1,1,1,'#8ED8F8');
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
    case 'boss': {
      // Crowned Unicorn final boss with golden Caesar crouton crown + lettuce leaf
      for (const x of [-3,2]) for (const z of [-4,2]) v.box(x,0,z,2,4,2,'#8972bc');
      for (let y=3;y<8;y++) v.box(-4,y,-5,9,1,10,['#ad8cc4','#938bca','#cab0dc'][y%3]);
      v.box(-3,7,2,7,5,4,'#b79dce').box(-3,7,6,7,2,2,'#d99eb7')
        // Outer unicorn ears leaving x=-2..2 clear for the crown
        .box(-3,12,3,1,2,2,'#b79dce').box(3,12,3,1,2,2,'#b79dce')
        .box(-3,12,4,1,1,1,'#e595ab').box(3,12,4,1,1,1,'#e595ab')
        // Bright ivory-gold unicorn horn in front of the crown (z=5)
        .box(0,12,5,1,3,1,'#FFF1B8')
        // Golden Caesar crouton crown seated cleanly behind horn & between ears (z=3..4)
        .box(-2,12,3,5,1,2,p.ochre)
        .box(-2,13,3,1,2,2,p.gold).box(0,13,3,1,3,2,p.gold).box(2,13,3,1,2,2,p.gold)
        .box(-1,13,4,1,1,1,'#E8B86B').box(1,13,4,1,1,1,'#E8B86B')
        // Little Caesar lettuce leaf tucked into the crown
        .box(1,13,3,1,2,1,'#6FAF5A').box(2,14,2,1,1,1,'#84C66B')
        // Flowing mane, tail & rainbow cutie mark
        .box(-2,8,0,5,4,2,'#7777ba').box(-2,10,2,5,2,1,'#8eaae2').box(0,5,-7,3,3,2,'#9580c4')
        .box(5,5,-1,1,1,3,p.mint).box(5,6,0,1,1,2,p.gold).box(5,7,1,1,1,1,'#e595ab');
      eye(v,-2,10,6); eye(v,2,10,6);
      break;
    }
    case 'chocolate': case 'chocolateB': case 'sweet': {
      const sweet = id === 'sweet';
      const groove = '#3B1E12', milk = '#6B3A24', bevel = '#8C5236', sideMilk = '#582E1C';
      const wrap = sweet ? '#D87A96' : '#B5334F';
      const wrapTrim = sweet ? '#B85E7A' : '#8E243C';
      const band = sweet ? '#FFF0C2' : '#F0C45A';
      // Lower paper wrapper (y = 0..2) wrapping all 4 sides + gold accent band
      v.box(-3, 0, -2, 7, 1, 5, wrapTrim)
        .box(-3, 1, -2, 7, 2, 5, wrap)
        .box(-3, 1, 2, 7, 1, 1, band)
        .box(-3, 1, -2, 7, 1, 1, band);
      // Torn jagged silver foil rim (y = 3 full band + y = 4 peaks on all sides)
      v.box(-3, 3, -2, 7, 1, 5, '#E4E2EC');
      for (const x of [-3, -1, 1, 3]) {
        v.box(x, 4, 2, 1, 1, 1, '#F4F3FA').box(x, 4, -2, 1, 1, 1, '#C8C4D6');
      }
      v.box(-3, 4, 0, 1, 1, 1, '#D6D3E3').box(3, 4, 0, 1, 1, 1, '#D6D3E3');
      // Core recessed dark-cocoa bar (y = 4..9, 7x6x3) + side chocolate segments
      v.box(-3, 4, -1, 7, 6, 3, groove)
        .box(-3, 5, -1, 1, 2, 3, sideMilk).box(3, 5, -1, 1, 2, 3, sideMilk)
        .box(-3, 8, -1, 1, 2, 3, sideMilk).box(3, 8, -1, 1, 2, 3, sideMilk);
      // Raised 2x2 molded milk-chocolate squares on front (z = 2) & back (z = -2)
      for (const z of [-2, 2]) {
        for (const x of [-3, 1]) {
          for (const y of [5, 8]) {
            v.box(x, y, z, 3, 2, 1, milk);
            if (z === -2 || y === 8) v.box(x, y + 1, z, 2, 1, 1, bevel);
          }
        }
      }
      // Subtle top chocolate ridges
      v.box(-3, 10, 0, 3, 1, 1, milk).box(1, 10, 0, 3, 1, 1, milk);
      // High-contrast expressive face on front (z = 2)
      const sclera = '#FFF9F2';
      v.box(-3, 6, 2, 1, 1, 1, sclera).box(3, 6, 2, 1, 1, 1, sclera);
      eye(v, -2, 6, 2); eye(v, 2, 6, 2);
      if (sweet) {
        v.box(-3, 5, 2, 1, 1, 1, '#F29BAE').box(3, 5, 2, 1, 1, 1, '#F29BAE')
          .box(0, 5, 2, 1, 1, 1, dark);
        // Floating pastel pink pixel heart cleanly above the bar (y = 12..15)
        v.box(-2, 15, 0, 2, 1, 1, '#E98CAE').box(1, 15, 0, 2, 1, 1, '#E98CAE')
          .box(-2, 14, 0, 5, 1, 1, '#E98CAE').box(-1, 13, 0, 3, 1, 1, '#E98CAE')
          .box(0, 12, 0, 1, 1, 1, '#E98CAE');
      } else {
        // Furious slanted brows + grumpy mouth
        v.box(-3, 8, 2, 1, 1, 1, p.red).box(-2, 7, 2, 2, 1, 1, p.red)
          .box(3, 8, 2, 1, 1, 1, p.red).box(1, 7, 2, 2, 1, 1, p.red)
          .box(-1, 5, 2, 3, 1, 1, dark);
      }
      break;
    }
    case 'chest': {
      // Non-overlapping chest base (y=0..2) and hinged lid with >=0.018 clearance to eliminate Z-fighting
      v.box(-2, 0, -2, 5, 3, 5, p.woodShade)
        .box(-1, 1, -2, 3, 1, 5, p.wood)
        .box(-2, 1, -1, 5, 1, 3, p.wood)
        .box(-1, 2, -1, 3, 1, 3, '#261A16'); // dark hollow interior when open
      lid = new Group();
      // Pivot right at the rear-top edge of the base with a 0.018 vertical gap so base & lid never coplanar-overlap
      lid.position.set(0, 2.5 * unit + .018, -2.5 * unit);
      const lidVoxels = new Voxels()
        .box(-2, 0, 0, 5, 2, 5, p.wood)
        .box(-2, 0, 0, 1, 2, 1, p.woodShade).box(2, 0, 0, 1, 2, 1, p.woodShade)
        .box(-2, 0, 4, 5, 1, 1, p.woodShade);
      const lidMesh = lidVoxels.mesh(unit);
      lidMesh.position.set(0, .5 * unit, .5 * unit);
      // Separate protruding gold latch with 0.018 forward offset so it never Z-fights with lid front
      const latchMesh = new Voxels().box(0, 0, 0, 1, 1, 1, p.gold).mesh(unit);
      latchMesh.position.set(0, .5 * unit, 5 * unit + .018);
      lid.add(lidMesh, latchMesh);
      root.add(lid);
      origin.y = .24;
      break;
    }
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
