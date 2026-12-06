import {
  BoxGeometry, Color, DynamicDrawUsage, Group, InstancedMesh,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D
} from 'three';
import { Voxels } from './mesher';
import { glow } from './glow';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

type CloudSpec = {
  angle: number;
  radius: number;
  y: number;
  speed: number;
  phase: number;
  blocks: { dx: number; dy: number; dz: number; sx: number; sy: number; sz: number; color: string }[];
};

const cloudTops = ['#F3D5C0', '#E9C2AC'];
const cloudBellies = ['#9A7D9B', '#856A8A'];

const cloudTemplates: CloudSpec['blocks'][] = [
  [
    { dx: 0, dy: .24, dz: 0, sx: 2.3, sy: .48, sz: 1.35, color: cloudTops[0] },
    { dx: -1.1, dy: .12, dz: .1, sx: 1.3, sy: .38, sz: 1.05, color: cloudTops[1] },
    { dx: 1.15, dy: .14, dz: -.1, sx: 1.2, sy: .38, sz: 1.0, color: cloudTops[1] },
    { dx: .05, dy: -.18, dz: 0, sx: 2.8, sy: .34, sz: 1.35, color: cloudBellies[0] },
  ],
  [
    { dx: -.2, dy: .22, dz: 0, sx: 1.9, sy: .44, sz: 1.15, color: cloudTops[1] },
    { dx: .95, dy: .12, dz: .1, sx: 1.15, sy: .34, sz: .95, color: cloudTops[0] },
    { dx: .15, dy: -.16, dz: .05, sx: 2.25, sy: .30, sz: 1.15, color: cloudBellies[1] },
  ],
  [
    { dx: 0, dy: .26, dz: 0, sx: 2.6, sy: .52, sz: 1.45, color: cloudTops[0] },
    { dx: -1.25, dy: .10, dz: -.1, sx: 1.45, sy: .36, sz: 1.1, color: cloudTops[1] },
    { dx: 1.35, dy: .12, dz: .15, sx: 1.35, sy: .38, sz: 1.05, color: cloudTops[0] },
    { dx: 0, dy: -.20, dz: 0, sx: 3.3, sy: .36, sz: 1.45, color: cloudBellies[0] },
  ],
];

const crescentBitmap = [
  '...####..',
  '..#####..',
  '.####....',
  '####.....',
  '####.....',
  '####.....',
  '.####....',
  '..#####..',
  '...####..',
];

export class SkyBackdrop {
  readonly group = new Group();
  private readonly clouds: CloudSpec[] = [];
  private readonly cloudMesh: InstancedMesh;
  private readonly dummy = new Object3D();
  private readonly miniIslands: { mesh: Mesh; baseY: number; phase: number }[] = [];

  constructor() {
    const rings = [
      { angle: .42, radius: 13.4, y: -2.05, speed: .018, template: 0 },
      { angle: 1.52, radius: 15.2, y: -1.15, speed: .014, template: 2 },
      { angle: 2.55, radius: 12.8, y: -2.55, speed: .021, template: 1 },
      { angle: 3.62, radius: 16.4, y: .75, speed: .013, template: 0 },
      { angle: 4.78, radius: 14.0, y: -1.75, speed: .017, template: 2 },
      { angle: 5.65, radius: 15.8, y: .35, speed: .015, template: 1 },
    ];
    let totalInstances = 0;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const blocks = cloudTemplates[r.template];
      totalInstances += blocks.length;
      this.clouds.push({ angle: r.angle, radius: r.radius, y: r.y, speed: r.speed, phase: i * 1.1, blocks });
    }
    this.cloudMesh = new InstancedMesh(
      new BoxGeometry(1, 1, 1),
      new MeshLambertMaterial({ color: '#ffffff' }),
      totalInstances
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

    const moonVoxels = new Voxels();
    crescentBitmap.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        if (row[rx] === '#') {
          const edge = ry <= 1 || ry >= 7 || rx === 1;
          moonVoxels.box(rx - 4, 4 - ry, 0, 1, 1, 1, edge ? '#E6C894' : '#F4E3C2');
        }
      }
    });
    const moonGeo = moonVoxels.mesh(.26).geometry;
    const moon = new Mesh(moonGeo, new MeshBasicMaterial({ vertexColors: true }));
    const moonAnchor = new Group();
    moonAnchor.position.set(-10.5, 6.8, -13.5);
    moonAnchor.lookAt(9, 7.6, 13);
    const halo = glow('#F3D39E', 5.2, .34);
    halo.position.set(0, 0, -.3);
    moonAnchor.add(halo, moon);
    this.group.add(moonAnchor);

    const isleSpecs: [number, number, number, string, string, number][] = [
      [14.5, -1.6, -11.5, '#5D4B66', '#7B7A72', .30],
      [-15.0, -.7, 7.5, '#6A5A74', '#7B7A72', .26],
      [12.5, 2.0, 13.5, '#5D4B66', '#6A5A74', .24],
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

    for (const isle of this.miniIslands) {
      isle.mesh.position.y = isle.baseY + Math.sin(t * .65 + isle.phase) * .12 * motion;
    }
  }
}
