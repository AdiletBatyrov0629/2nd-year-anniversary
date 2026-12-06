import {
  BoxGeometry, Color, DynamicDrawUsage, Group, InstancedMesh,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, Vector3
} from 'three';
import { Voxels } from './mesher';
import { glow } from './glow';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

type CloudBlock = { dx: number; dy: number; dz: number; sx: number; sy: number; sz: number; color: string };
type CloudSpec = {
  angle: number;
  radius: number;
  y: number;
  speed: number;
  phase: number;
  blocks: CloudBlock[];
};

const topA = '#F6DFDC';
const topB = '#F0CFD2';
const midA = '#DCBAC8';
const bellyA = '#7E648F';
const bellyB = '#6E5580';

// 3-tier stepped volumetric puffy voxel cloud clusters
const cloudTemplates: CloudBlock[][] = [
  [
    // Tier 1: wide shaded lavender-plum underbelly
    { dx: 0, dy: -.34, dz: 0, sx: 2.8, sy: .36, sz: 1.55, color: bellyA },
    { dx: -1.15, dy: -.30, dz: .18, sx: 1.2, sy: .30, sz: 1.05, color: bellyB },
    { dx: 1.2, dy: -.28, dz: -.14, sx: 1.15, sy: .30, sz: 1.05, color: bellyB },
    // Tier 2: fuller mid body
    { dx: 0, dy: .02, dz: 0, sx: 2.5, sy: .44, sz: 1.45, color: midA },
    { dx: -1.05, dy: .0, dz: .12, sx: 1.35, sy: .40, sz: 1.1, color: topB },
    { dx: 1.1, dy: .02, dz: -.08, sx: 1.25, sy: .40, sz: 1.05, color: topB },
    // Tier 3: puffy cream-pink stepped domes on top
    { dx: -.25, dy: .40, dz: .05, sx: 1.45, sy: .44, sz: 1.1, color: topA },
    { dx: .72, dy: .34, dz: -.08, sx: .95, sy: .36, sz: .88, color: topA },
    { dx: -.92, dy: .28, dz: .10, sx: .78, sy: .28, sz: .75, color: topB },
  ],
  [
    { dx: 0, dy: -.30, dz: 0, sx: 2.25, sy: .34, sz: 1.3, color: bellyA },
    { dx: .95, dy: -.26, dz: .12, sx: 1.0, sy: .28, sz: .95, color: bellyB },
    { dx: -.1, dy: .02, dz: 0, sx: 2.1, sy: .42, sz: 1.25, color: midA },
    { dx: .85, dy: .0, dz: .08, sx: 1.05, sy: .36, sz: .95, color: topB },
    { dx: -.75, dy: .0, dz: -.08, sx: .95, sy: .34, sz: .9, color: topB },
    { dx: -.15, dy: .38, dz: .04, sx: 1.25, sy: .40, sz: .95, color: topA },
    { dx: .55, dy: .30, dz: .06, sx: .80, sy: .30, sz: .76, color: topA },
  ],
  [
    { dx: 0, dy: -.36, dz: 0, sx: 3.25, sy: .38, sz: 1.65, color: bellyA },
    { dx: -1.4, dy: -.32, dz: -.12, sx: 1.25, sy: .30, sz: 1.1, color: bellyB },
    { dx: 1.4, dy: -.30, dz: .14, sx: 1.2, sy: .30, sz: 1.1, color: bellyB },
    { dx: 0, dy: .04, dz: 0, sx: 2.9, sy: .46, sz: 1.5, color: midA },
    { dx: -1.25, dy: .0, dz: -.1, sx: 1.35, sy: .40, sz: 1.15, color: topB },
    { dx: 1.25, dy: .02, dz: .12, sx: 1.3, sy: .40, sz: 1.1, color: topB },
    { dx: .1, dy: .44, dz: 0, sx: 1.65, sy: .46, sz: 1.18, color: topA },
    { dx: -1.0, dy: .34, dz: -.06, sx: .95, sy: .34, sz: .88, color: topA },
    { dx: 1.05, dy: .32, dz: .10, sx: .90, sy: .32, sz: .85, color: topA },
    { dx: .15, dy: .72, dz: .04, sx: .82, sy: .24, sz: .72, color: topA },
  ],
];

const crescentBitmap = [
  '....###..',
  '..#####..',
  '.####....',
  '###......',
  '###......',
  '###......',
  '.####....',
  '..#####..',
  '....###..',
];

type StarSpec = { x: number; y: number; z: number; size: number; speed: number; phase: number; cross: boolean; color: string };

export class SkyBackdrop {
  readonly group = new Group();
  private readonly clouds: CloudSpec[] = [];
  private readonly cloudMesh: InstancedMesh;
  private readonly stars: StarSpec[] = [];
  private readonly starMesh: InstancedMesh;
  private readonly shootMesh: Mesh;
  private readonly shootMat: MeshBasicMaterial;
  private readonly shootStart = new Vector3(-6.2, 5.2, -9.4);
  private readonly shootDir = new Vector3(4.6, -2.1, -1.6);
  private readonly dummy = new Object3D();
  private readonly miniIslands: { mesh: Mesh; baseY: number; phase: number }[] = [];

  constructor() {
    const rings = [
      { angle: .42, radius: 11.4, y: -2.05, speed: .016, template: 0 },
      { angle: 1.52, radius: 12.6, y: -1.15, speed: .013, template: 2 },
      { angle: 2.55, radius: 10.8, y: -2.55, speed: .019, template: 1 },
      { angle: 3.62, radius: 13.0, y: .75, speed: .012, template: 0 },
      { angle: 4.78, radius: 11.8, y: -1.75, speed: .015, template: 2 },
      { angle: 5.65, radius: 12.4, y: .35, speed: .014, template: 1 },
    ];
    let totalCloudBlocks = 0;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const blocks = cloudTemplates[r.template];
      totalCloudBlocks += blocks.length;
      this.clouds.push({ angle: r.angle, radius: r.radius, y: r.y, speed: r.speed, phase: i * 1.1, blocks });
    }
    this.cloudMesh = new InstancedMesh(
      new BoxGeometry(1, 1, 1),
      new MeshLambertMaterial({ color: '#ffffff' }),
      totalCloudBlocks
    );
    this.cloudMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.cloudMesh.frustumCulled = false;
    const tint = new Color();
    let idx = 0;
    for (const cloud of this.clouds) {
      for (const b of cloud.blocks) {
        this.cloudMesh.setColorAt(idx++, tint.set(b.color));
      }
    }
    if (this.cloudMesh.instanceColor) this.cloudMesh.instanceColor.needsUpdate = true;
    this.group.add(this.cloudMesh);

    // Stylized glowing voxel crescent moon
    const moonVoxels = new Voxels();
    crescentBitmap.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        if (row[rx] === '#') {
          const edge = ry <= 1 || ry >= 7 || rx === 1;
          moonVoxels.box(rx - 4, 4 - ry, 0, 1, 1, 1, edge ? '#E6C894' : '#F4E3C2');
        }
      }
    });
    const moonGeo = moonVoxels.mesh(.20).geometry;
    const moon = new Mesh(moonGeo, new MeshBasicMaterial({ vertexColors: true }));
    const moonAnchor = new Group();
    moonAnchor.position.set(-1.83, 1.78, -8.96);
    moonAnchor.lookAt(9, 7.6, 13);
    const halo = glow('#F3D39E', 4.4, .34);
    halo.position.set(0, 0, -.3);
    moonAnchor.add(halo, moon);
    this.group.add(moonAnchor);

    // Twinkling pixel stars & crosses in the upper sky around the moon
    const starSeeds: [number, number, number, number, boolean][] = [
      // Clustered softly around the moon (-1.83, 1.78, -8.96) and upper sky arc
      [-4.1, 3.0, -8.2, .11, true], [-.3, 3.3, -9.8, .12, true], [1.4, 2.2, -10.5, .10, true],
      [-5.6, 2.3, -7.2, .09, false], [-3.2, 4.1, -8.8, .08, false], [2.8, 3.1, -10.8, .09, true],
      [-1.0, .6, -9.6, .08, false], [.6, 1.0, -10.2, .07, false], [-4.8, 1.2, -7.8, .08, false],
      [-6.8, 3.6, -6.2, .11, true], [-8.0, 2.5, -5.2, .08, false], [-7.4, 4.4, -5.8, .07, false],
      [-2.5, 4.7, -9.3, .08, false], [4.1, 2.4, -11.4, .10, true], [3.5, .9, -11.0, .07, false],
      [-.8, 4.5, -9.9, .08, false], [-5.2, 4.0, -7.5, .07, false], [1.9, 3.8, -10.9, .07, false],
      [-9.2, 1.9, -4.4, .09, true], [-3.6, 1.8, -8.5, .06, false], [.1, 2.6, -10.1, .06, false],
      [2.1, 1.5, -10.6, .07, false], [-6.1, 3.1, -6.9, .07, false], [-1.7, 3.8, -9.4, .08, true],
    ];
    const starColors = ['#FCE9B8', '#F6C8D8', '#FFF3D4'];
    let starInstances = 0;
    starSeeds.forEach(([sx, sy, sz, size, cross], i) => {
      starInstances += cross ? 2 : 1;
      this.stars.push({
        x: sx, y: sy, z: sz, size,
        speed: 1.4 + (i % 5) * .45,
        phase: i * .93,
        cross,
        color: starColors[i % starColors.length],
      });
    });
    this.starMesh = new InstancedMesh(
      new BoxGeometry(1, 1, 1),
      new MeshBasicMaterial({ color: '#ffffff' }),
      starInstances
    );
    this.starMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.starMesh.frustumCulled = false;
    let si = 0;
    for (const st of this.stars) {
      tint.set(st.color);
      this.starMesh.setColorAt(si++, tint);
      if (st.cross) this.starMesh.setColorAt(si++, tint);
    }
    if (this.starMesh.instanceColor) this.starMesh.instanceColor.needsUpdate = true;
    this.group.add(this.starMesh);

    // Rare delicate shooting star (~every 14s)
    this.shootMat = new MeshBasicMaterial({ color: '#FFF0C8', transparent: true, opacity: 0, depthWrite: false });
    this.shootMesh = new Mesh(new BoxGeometry(.95, .055, .055), this.shootMat);
    this.shootMesh.rotation.set(.15, .32, -.42);
    this.shootMesh.visible = false;
    this.group.add(this.shootMesh);

    // 3 tiny distant floating mini-island silhouettes
    const isleSpecs: [number, number, number, string, string, number][] = [
      [-7.9, -.8, -4.5, '#5D4B66', '#7B7A72', .26],
      [1.7, -5.0, -6.5, '#6A5A74', '#7B7A72', .24],
      [-4.8, -4.5, -8.5, '#5D4B66', '#6A5A74', .22],
    ];
    isleSpecs.forEach(([ix, iy, iz, rockColor, capColor, unit], index) => {
      const v = new Voxels();
      v.box(-1, 0, -1, 3, 1, 3, capColor)
        .box(-1, -1, -1, 3, 1, 3, rockColor)
        .box(0, -2, 0, 1, 1, 1, rockColor);
      if (index === 0) v.box(0, 1, 0, 1, 1, 1, '#7B7A72');
      const mesh = v.mesh(unit);
      mesh.position.set(ix, iy, iz);
      this.group.add(mesh);
      this.miniIslands.push({ mesh, baseY: iy, phase: index * 1.9 });
    });

    this.update(0, 0);
  }

  update(_dt: number, t: number) {
    const motion = reduced ? .2 : 1;
    let idx = 0;
    for (const cloud of this.clouds) {
      const a = cloud.angle + t * cloud.speed * motion;
      const cx = Math.cos(a) * cloud.radius;
      const cz = Math.sin(a) * cloud.radius;
      const cy = cloud.y + Math.sin(t * .45 + cloud.phase) * .16 * motion;
      const yaw = Math.atan2(cx, cz);
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      for (const b of cloud.blocks) {
        this.dummy.position.set(cx + b.dx * cos + b.dz * sin, cy + b.dy, cz - b.dx * sin + b.dz * cos);
        this.dummy.rotation.set(0, yaw, 0);
        this.dummy.scale.set(b.sx, b.sy, b.sz);
        this.dummy.updateMatrix();
        this.cloudMesh.setMatrixAt(idx++, this.dummy.matrix);
      }
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;

    // Twinkling stars around the moon (oriented gently toward initial camera yaw ~0.6 rad)
    let si = 0;
    for (const st of this.stars) {
      const twinkle = .45 + .55 * Math.sin(t * st.speed * motion + st.phase);
      const s = st.size * (.6 + .55 * twinkle);
      this.dummy.position.set(st.x, st.y, st.z);
      this.dummy.rotation.set(0, .6, 0);
      if (st.cross) {
        this.dummy.scale.set(s * 2.4, s * .65, s * .65);
        this.dummy.updateMatrix();
        this.starMesh.setMatrixAt(si++, this.dummy.matrix);
        this.dummy.scale.set(s * .65, s * 2.4, s * .65);
        this.dummy.updateMatrix();
        this.starMesh.setMatrixAt(si++, this.dummy.matrix);
      } else {
        this.dummy.scale.set(s, s, s);
        this.dummy.updateMatrix();
        this.starMesh.setMatrixAt(si++, this.dummy.matrix);
      }
    }
    this.starMesh.instanceMatrix.needsUpdate = true;

    // Rare shooting star every ~14s (duration 0.9s)
    if (!reduced) {
      const cycle = (t + 5) % 14.2;
      if (cycle < .9) {
        const p = cycle / .9;
        this.shootMesh.visible = true;
        this.shootMesh.position.copy(this.shootStart).addScaledVector(this.shootDir, p);
        this.shootMat.opacity = Math.sin(p * Math.PI) * .85;
        this.shootMesh.scale.set(.6 + Math.sin(p * Math.PI) * .8, 1, 1);
      } else {
        this.shootMesh.visible = false;
      }
    } else {
      this.shootMesh.visible = false;
    }

    for (const isle of this.miniIslands) {
      isle.mesh.position.y = isle.baseY + Math.sin(t * .65 + isle.phase) * .12 * motion;
    }
  }
}
