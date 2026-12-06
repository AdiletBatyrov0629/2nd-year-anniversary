import {
  BoxGeometry, Color, DynamicDrawUsage, Group, InstancedMesh,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, Sprite, Vector3
} from 'three';
import { Voxels } from './mesher';
import { glow } from './glow';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

type CloudVoxel = { ix: number; iy: number; iz: number; color: string };
type CloudState = 'float' | 'inflate' | 'hidden' | 'grow';
type CloudSpec = {
  angle: number;
  radius: number;
  y: number;
  speed: number;
  phase: number;
  voxels: CloudVoxel[];
  state: CloudState;
  stateAge: number;
  hideDur: number;
  hitMesh: Mesh;
  center: Vector3;
};

const CLOUD_SX = .46;
const CLOUD_SY = .34;
const CLOUD_SZ = .46;

const topA = '#F6DFDC';
const topB = '#F0CFD2';
const midA = '#DCBAC8';
const bellyA = '#7E648F';
const bellyB = '#6E5580';

function buildCloudGrid(stamps: [number, number, number, number, number, number, string][]): CloudVoxel[] {
  const seen = new Set<string>();
  const out: CloudVoxel[] = [];
  for (let s = stamps.length - 1; s >= 0; s--) {
    const [x0, y0, z0, w, h, d, color] = stamps[s];
    for (let x = x0; x < x0 + w; x++) {
      for (let y = y0; y < y0 + h; y++) {
        for (let z = z0; z < z0 + d; z++) {
          const key = `${x},${y},${z}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ ix: x, iy: y, iz: z, color });
        }
      }
    }
  }
  return out;
}

const cloudTemplates: CloudVoxel[][] = [
  buildCloudGrid([
    [-3, -1, -1, 7, 1, 3, bellyA],
    [-4, -1, 0, 1, 1, 2, bellyB],
    [4, -1, -1, 1, 1, 2, bellyB],
    [-3, 0, -1, 7, 1, 3, midA],
    [-4, 0, 0, 2, 1, 2, topB],
    [3, 0, -1, 2, 1, 2, topB],
    [-2, 1, -1, 4, 1, 3, topA],
    [2, 1, -1, 2, 1, 2, topA],
    [-1, 2, 0, 2, 1, 1, topA],
  ]),
  buildCloudGrid([
    [-2, -1, -1, 6, 1, 3, bellyA],
    [3, -1, 0, 2, 1, 2, bellyB],
    [-3, 0, -1, 6, 1, 3, midA],
    [2, 0, 0, 3, 1, 2, topB],
    [-2, 1, -1, 4, 1, 2, topA],
    [1, 1, 0, 2, 1, 2, topA],
  ]),
  buildCloudGrid([
    [-4, -1, -1, 9, 1, 3, bellyA],
    [-5, -1, -1, 1, 1, 2, bellyB],
    [5, -1, 0, 1, 1, 2, bellyB],
    [-4, 0, -1, 9, 1, 3, midA],
    [-5, 0, -1, 2, 1, 2, topB],
    [4, 0, 0, 2, 1, 2, topB],
    [-3, 1, -1, 7, 1, 3, topA],
    [-1, 2, -1, 3, 1, 2, topA],
  ]),
];

// 5 charming prebuilt voxel Moon phases (switched via .visible, 0 runtime allocation!)
const MOON_PHASE_BITMAPS: readonly string[][] = [
  // 0: Thin crescent (waxing)
  [
    '....###..',
    '..#####..',
    '.####....',
    '###......',
    '###......',
    '###......',
    '.####....',
    '..#####..',
    '....###..',
  ],
  // 1: Half moon
  [
    '....##...',
    '..####...',
    '.#####...',
    '######...',
    '######...',
    '######...',
    '.#####...',
    '..####...',
    '....##...',
  ],
  // 2: Full moon
  [
    '..#####..',
    '.#######.',
    '#########',
    '#########',
    '#########',
    '#########',
    '#########',
    '.#######.',
    '..#####..',
  ],
  // 3: Waning crescent
  [
    '..###....',
    '..#####..',
    '....####.',
    '......###',
    '......###',
    '......###',
    '....####.',
    '..#####..',
    '..###....',
  ],
  // 4: Secret lavender-pink supermoon
  [
    '..#####..',
    '.#######.',
    '#########',
    '#########',
    '#########',
    '#########',
    '#########',
    '.#######.',
    '..#####..',
  ],
];

type StarSpec = { x: number; y: number; z: number; size: number; speed: number; phase: number; cross: boolean; color: string };

export class SkyBackdrop {
  readonly group = new Group();
  readonly cloudHits: Mesh[] = [];
  readonly moonHitMesh: Mesh;
  readonly moonWorldPos = new Vector3(-1.83, 1.78, -8.96);

  private readonly clouds: CloudSpec[] = [];
  private readonly cloudMesh: InstancedMesh;
  private readonly stars: StarSpec[] = [];
  private readonly starMesh: InstancedMesh;
  private readonly starBaseColor = new Color();
  private readonly starTmpColor = new Color();
  private readonly moonAnchor = new Group();
  private readonly moonMeshes: Mesh[] = [];
  private readonly moonHalo: Sprite;
  private moonPhase = 0;
  private moonPulse = 0;
  private readonly shootMesh: Mesh;
  private readonly shootMat: MeshBasicMaterial;
  private readonly shootStart = new Vector3(-6.2, 5.2, -9.4);
  private readonly shootDir = new Vector3(4.6, -2.1, -1.6);
  private readonly dummy = new Object3D();
  private readonly miniIslands: { mesh: Mesh; baseY: number; phase: number }[] = [];

  onCloudPop?: (pos: Vector3) => void;
  onCloudRespawn?: (pos: Vector3) => void;

  constructor() {
    const rings = [
      { angle: .42, radius: 11.4, y: -2.05, speed: .016, template: 0 },
      { angle: 1.52, radius: 12.6, y: -1.15, speed: .013, template: 2 },
      { angle: 2.55, radius: 10.8, y: -2.55, speed: .019, template: 1 },
      { angle: 3.62, radius: 13.0, y: .75, speed: .012, template: 0 },
      { angle: 4.78, radius: 11.8, y: -1.75, speed: .015, template: 2 },
      { angle: 5.65, radius: 12.4, y: .35, speed: .014, template: 1 },
    ];
    const hitMat = new MeshBasicMaterial({ visible: false });
    const hitGeo = new BoxGeometry(3.8, 1.45, 2.2);
    let totalCloudBlocks = 0;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const voxels = cloudTemplates[r.template];
      totalCloudBlocks += voxels.length;
      const hitMesh = new Mesh(hitGeo, hitMat);
      hitMesh.userData.cloudIndex = i;
      this.group.add(hitMesh);
      this.cloudHits.push(hitMesh);
      this.clouds.push({
        angle: r.angle, radius: r.radius, y: r.y, speed: r.speed, phase: i * 1.1, voxels,
        state: 'float', stateAge: 0, hideDur: 1.5, hitMesh, center: new Vector3(),
      });
    }
    this.cloudMesh = new InstancedMesh(
      new BoxGeometry(CLOUD_SX, CLOUD_SY, CLOUD_SZ),
      new MeshLambertMaterial({ color: '#ffffff' }),
      totalCloudBlocks
    );
    this.cloudMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.cloudMesh.frustumCulled = false;
    const tint = new Color();
    let idx = 0;
    for (const cloud of this.clouds) {
      for (const b of cloud.voxels) {
        this.cloudMesh.setColorAt(idx++, tint.set(b.color));
      }
    }
    if (this.cloudMesh.instanceColor) this.cloudMesh.instanceColor.needsUpdate = true;
    this.group.add(this.cloudMesh);

    // 5 prebuilt voxel Moon phases inside moonAnchor
    const moonMat = new MeshBasicMaterial({ vertexColors: true });
    MOON_PHASE_BITMAPS.forEach((bitmap, phaseIdx) => {
      const mv = new Voxels();
      const isSuper = phaseIdx === 4;
      const isFull = phaseIdx === 2;
      bitmap.forEach((row, ry) => {
        for (let rx = 0; rx < row.length; rx++) {
          if (row[rx] !== '#') continue;
          const crater = (isFull || isSuper) && ((rx === 2 && ry === 3) || (rx === 6 && ry === 5) || (rx === 5 && ry === 2));
          const edge = ry <= 1 || ry >= 7 || rx === 0 || rx === 8;
          const col = isSuper
            ? (crater ? '#D58DC9' : edge ? '#E8A8DA' : '#FBD2EC')
            : isFull
              ? (crater ? '#DFC086' : edge ? '#EDD29B' : '#FFF4D6')
              : (edge ? '#E6C894' : '#F4E3C2');
          mv.box(rx - 4, 4 - ry, 0, 1, 1, 1, col);
        }
      });
      const mesh = new Mesh(mv.mesh(isSuper ? .22 : .20).geometry, moonMat);
      mesh.visible = phaseIdx === 0;
      this.moonMeshes.push(mesh);
      this.moonAnchor.add(mesh);
    });

    this.moonAnchor.position.copy(this.moonWorldPos);
    this.moonAnchor.lookAt(9, 7.6, 13);
    this.moonHalo = glow('#F3D39E', 4.4, .34);
    this.moonHalo.position.set(0, 0, -.3);
    this.moonHitMesh = new Mesh(new BoxGeometry(2.3, 2.3, .8), hitMat);
    this.moonHitMesh.userData.moon = true;
    this.moonAnchor.add(this.moonHalo, this.moonHitMesh);
    this.group.add(this.moonAnchor);

    // Living background starfield (32 stars with async twinkle + subtle slow sky drift)
    const starSeeds: [number, number, number, number, boolean][] = [
      [-4.1, 3.0, -8.2, .11, true], [-.3, 3.3, -9.8, .12, true], [1.4, 2.2, -10.5, .10, true],
      [-5.6, 2.3, -7.2, .09, false], [-3.2, 4.1, -8.8, .08, false], [2.8, 3.1, -10.8, .09, true],
      [-1.0, .6, -9.6, .08, false], [.6, 1.0, -10.2, .07, false], [-4.8, 1.2, -7.8, .08, false],
      [-6.8, 3.6, -6.2, .11, true], [-8.0, 2.5, -5.2, .08, false], [-7.4, 4.4, -5.8, .07, false],
      [-2.5, 4.7, -9.3, .08, false], [4.1, 2.4, -11.4, .10, true], [3.5, .9, -11.0, .07, false],
      [-.8, 4.5, -9.9, .08, false], [-5.2, 4.0, -7.5, .07, false], [1.9, 3.8, -10.9, .07, false],
      [-9.2, 1.9, -4.4, .09, true], [-3.6, 1.8, -8.5, .06, false], [.1, 2.6, -10.1, .06, false],
      [2.1, 1.5, -10.6, .07, false], [-6.1, 3.1, -6.9, .07, false], [-1.7, 3.8, -9.4, .08, true],
      [-10.2, 3.4, -3.2, .09, false], [5.4, 3.3, -11.2, .09, true], [6.2, 1.4, -10.4, .07, false],
      [-8.6, 4.8, -4.6, .08, false], [4.8, 4.4, -11.5, .08, false], [-2.9, .5, -8.4, .07, false],
      [7.1, 2.7, -9.6, .08, true], [-11.0, 1.2, -2.5, .07, false],
    ];
    const starColors = ['#FCE9B8', '#F6C8D8', '#FFF3D4', '#D9ECFF'];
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

    this.shootMat = new MeshBasicMaterial({ color: '#FFF0C8', transparent: true, opacity: 0, depthWrite: false });
    this.shootMesh = new Mesh(new BoxGeometry(.95, .055, .055), this.shootMat);
    this.shootMesh.rotation.set(.15, .32, -.42);
    this.shootMesh.visible = false;
    this.group.add(this.shootMesh);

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

  popCloud(index: number): boolean {
    const cloud = this.clouds[index];
    if (!cloud || cloud.state !== 'float') return false;
    cloud.state = 'inflate';
    cloud.stateAge = 0;
    return true;
  }

  cycleMoonPhase(): number {
    this.moonPhase = (this.moonPhase + 1) % this.moonMeshes.length;
    this.moonMeshes.forEach((m, i) => { m.visible = i === this.moonPhase; });
    this.moonPulse = 1;
    const isSuper = this.moonPhase === 4;
    const isFull = this.moonPhase === 2;
    this.moonHalo.material.color.set(isSuper ? '#F2A7D2' : isFull ? '#FFE9A8' : '#F3D39E');
    this.moonHalo.scale.setScalar(isSuper ? 5.6 : isFull ? 5.1 : 4.4);
    this.moonHalo.material.opacity = isSuper ? .48 : isFull ? .42 : .34;
    return this.moonPhase;
  }

  private pickFreeSkyAngle(skipIndex: number, t: number, motion: number): number {
    let bestAngle = Math.random() * Math.PI * 2;
    let bestSep = -1;
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = Math.random() * Math.PI * 2;
      let minSep = Math.PI;
      for (let i = 0; i < this.clouds.length; i++) {
        if (i === skipIndex || this.clouds[i].state === 'hidden') continue;
        const other = (this.clouds[i].angle + t * this.clouds[i].speed * motion) % (Math.PI * 2);
        const diff = Math.abs(Math.atan2(Math.sin(candidate - other), Math.cos(candidate - other)));
        if (diff < minSep) minSep = diff;
      }
      if (minSep > bestSep) { bestSep = minSep; bestAngle = candidate; }
    }
    return bestAngle;
  }

  update(dt: number, t: number) {
    const motion = reduced ? .2 : 1;
    let idx = 0;
    for (let ci = 0; ci < this.clouds.length; ci++) {
      const cloud = this.clouds[ci];
      let cScale = 1;
      if (cloud.state === 'inflate') {
        cloud.stateAge += dt;
        const prog = Math.min(1, cloud.stateAge / .12);
        cScale = 1 + prog * .22;
        if (cloud.stateAge >= .12) {
          cloud.state = 'hidden';
          cloud.stateAge = 0;
          cloud.hideDur = 1.2 + Math.random() * .6;
          cloud.hitMesh.visible = false;
          this.onCloudPop?.(cloud.center);
          cScale = 0;
        }
      } else if (cloud.state === 'hidden') {
        cloud.stateAge += dt;
        cScale = 0;
        if (cloud.stateAge >= cloud.hideDur) {
          const newAngle = this.pickFreeSkyAngle(ci, t, motion);
          cloud.angle = newAngle - t * cloud.speed * motion;
          cloud.radius = 11.0 + Math.random() * 2.2;
          cloud.y = -2.4 + Math.random() * 3.1;
          cloud.state = 'grow';
          cloud.stateAge = 0;
          cloud.hitMesh.visible = true;
          const nx = Math.cos(newAngle) * cloud.radius;
          const nz = Math.sin(newAngle) * cloud.radius;
          cloud.center.set(nx, cloud.y, nz);
          this.onCloudRespawn?.(cloud.center);
        }
      } else if (cloud.state === 'grow') {
        cloud.stateAge += dt;
        const prog = Math.min(1, cloud.stateAge / .45);
        // Smooth spring overshoot 0 -> 1.08 -> 1.0
        cScale = prog < .7
          ? (prog / .7) * 1.08
          : 1.08 - ((prog - .7) / .3) * .08;
        if (prog >= 1) { cloud.state = 'float'; cScale = 1; }
      }

      const a = cloud.angle + t * cloud.speed * motion;
      const cx = Math.cos(a) * cloud.radius;
      const cz = Math.sin(a) * cloud.radius;
      const cy = cloud.y + Math.sin(t * .45 + cloud.phase) * .16 * motion;
      cloud.center.set(cx, cy, cz);
      const yaw = Math.atan2(cx, cz);
      const cos = Math.cos(yaw), sin = Math.sin(yaw);

      cloud.hitMesh.position.set(cx, cy, cz);
      cloud.hitMesh.rotation.set(0, yaw, 0);

      for (const b of cloud.voxels) {
        if (cScale <= .001) {
          this.dummy.scale.setScalar(0);
          this.dummy.updateMatrix();
          this.cloudMesh.setMatrixAt(idx++, this.dummy.matrix);
          continue;
        }
        const dx = b.ix * CLOUD_SX * cScale;
        const dy = b.iy * CLOUD_SY * cScale;
        const dz = b.iz * CLOUD_SZ * cScale;
        this.dummy.position.set(cx + dx * cos + dz * sin, cy + dy, cz - dx * sin + dz * cos);
        this.dummy.rotation.set(0, yaw, 0);
        this.dummy.scale.setScalar(cScale);
        this.dummy.updateMatrix();
        this.cloudMesh.setMatrixAt(idx++, this.dummy.matrix);
      }
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;

    // Moon phase transition pulse
    if (this.moonPulse > 0) {
      this.moonPulse = Math.max(0, this.moonPulse - dt * 2.4);
      const s = 1 + Math.sin(this.moonPulse * Math.PI) * .22;
      this.moonAnchor.scale.setScalar(s);
      this.moonAnchor.rotation.z = Math.sin(this.moonPulse * Math.PI * 2) * .18;
    } else {
      this.moonAnchor.scale.setScalar(1);
      this.moonAnchor.rotation.z = 0;
    }

    // Living starfield: async per-star brightness + micro-scale twinkle + subtle sky drift (0 allocations)
    const starBoost = this.moonPhase === 4 ? 1.32 : this.moonPhase === 2 ? 1.18 : 1.0;
    const driftAngle = Math.sin(t * .045) * .055 * motion;
    const dCos = Math.cos(driftAngle), dSin = Math.sin(driftAngle);
    let si = 0;
    for (const st of this.stars) {
      const wave = .5 + .5 * Math.sin(t * st.speed * motion + st.phase);
      const twinkle = .35 + .65 * wave * wave;
      const s = st.size * (.68 + .46 * twinkle) * starBoost;
      const sx = st.x * dCos - st.z * dSin;
      const sz = st.x * dSin + st.z * dCos;
      const sy = st.y + Math.sin(t * .28 + st.phase) * .07 * motion;
      this.starBaseColor.set(st.color);
      this.starTmpColor.copy(this.starBaseColor).multiplyScalar(.48 + .65 * twinkle);
      this.dummy.position.set(sx, sy, sz);
      this.dummy.rotation.set(0, .6 + driftAngle, 0);
      if (st.cross) {
        this.dummy.scale.set(s * 2.4, s * .65, s * .65);
        this.dummy.updateMatrix();
        this.starMesh.setMatrixAt(si, this.dummy.matrix);
        this.starMesh.setColorAt(si++, this.starTmpColor);
        this.dummy.scale.set(s * .65, s * 2.4, s * .65);
        this.dummy.updateMatrix();
        this.starMesh.setMatrixAt(si, this.dummy.matrix);
        this.starMesh.setColorAt(si++, this.starTmpColor);
      } else {
        this.dummy.scale.set(s, s, s);
        this.dummy.updateMatrix();
        this.starMesh.setMatrixAt(si, this.dummy.matrix);
        this.starMesh.setColorAt(si++, this.starTmpColor);
      }
    }
    this.starMesh.instanceMatrix.needsUpdate = true;
    if (this.starMesh.instanceColor) this.starMesh.instanceColor.needsUpdate = true;

    if (!reduced) {
      // Delicate pastel shooting star every ~11.8s (0 allocations)
      const cycle = (t + 4) % 11.8;
      if (cycle < .88) {
        const p = cycle / .88;
        this.shootMesh.visible = true;
        this.shootMesh.position.copy(this.shootStart).addScaledVector(this.shootDir, p);
        this.shootMat.opacity = Math.sin(p * Math.PI) * .88;
        this.shootMesh.scale.set(.6 + Math.sin(p * Math.PI) * .85, 1, 1);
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
