import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, DynamicDrawUsage,
  Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  NearestFilter, Object3D, PlaneGeometry, SRGBColorSpace, Sprite, Vector3
} from 'three';
import { getAnniversaryElapsed, getAnniversaryTimeText } from '../content/time';
import { glow } from './glow';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const POOL_SIZE = 420;
const HEART_SAMPLES = 32;
const HEART_POS = new Vector3(0, 2.48, 0);

type Spark = {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; ttl: number; gravity: number; drag: number; size: number;
  color: Color;
};

type Rocket = {
  launchAt: number;
  duration: number;
  sx: number; sy: number; sz: number;
  tx: number; ty: number; tz: number;
  tint: string;
  launched: boolean;
  exploded: boolean;
  tailTimer: number;
};

type TntUnit = {
  spawnAt: number;
  fuse: number;
  mesh: Mesh;
  flash: Sprite;
  flashAge: number;
  base: Vector3;
  spawned: boolean;
  detonated: boolean;
};

export type FinaleCallbacks = {
  onRocket: () => void;
  onBurst: () => void;
  onFuse: () => void;
  onBoom: () => void;
  onHeartMeet: () => void;
  onDissolve: () => void;
  onComplete: () => void;
};

function makeTntTextures() {
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = sideCanvas.height = 16;
  const sctx = sideCanvas.getContext('2d')!;
  // Red dynamite vertical sticks
  const reds = ['#C93326', '#AF261B', '#DC4838', '#B82B1E'];
  for (let x = 0; x < 16; x++) {
    sctx.fillStyle = reds[x % reds.length];
    sctx.fillRect(x, 0, 1, 16);
  }
  // Subtle dark horizontal banding
  sctx.fillStyle = 'rgba(20, 8, 10, 0.25)';
  sctx.fillRect(0, 0, 16, 1);
  sctx.fillRect(0, 15, 16, 1);
  // Crisp white middle band
  sctx.fillStyle = '#F3ECE2';
  sctx.fillRect(0, 5, 16, 6);
  sctx.fillStyle = '#DCD1C4';
  sctx.fillRect(0, 5, 16, 1);
  sctx.fillRect(0, 10, 16, 1);
  // Dark pixel "TNT" centered at x=2..13, y=6..9
  sctx.fillStyle = '#1B1622';
  // T (x=2..4)
  sctx.fillRect(2, 6, 3, 1); sctx.fillRect(3, 7, 1, 3);
  // N (x=6..9)
  sctx.fillRect(6, 6, 1, 4); sctx.fillRect(7, 7, 1, 1); sctx.fillRect(8, 8, 1, 1); sctx.fillRect(9, 6, 1, 4);
  // T (x=11..13)
  sctx.fillRect(11, 6, 3, 1); sctx.fillRect(12, 7, 1, 3);

  const sideTex = new CanvasTexture(sideCanvas);
  sideTex.magFilter = NearestFilter;
  sideTex.minFilter = NearestFilter;
  sideTex.generateMipmaps = false;
  sideTex.colorSpace = SRGBColorSpace;

  const topCanvas = document.createElement('canvas');
  topCanvas.width = topCanvas.height = 16;
  const tctx = topCanvas.getContext('2d')!;
  tctx.fillStyle = '#B42A1E';
  tctx.fillRect(0, 0, 16, 16);
  tctx.fillStyle = '#D64436';
  for (let gx = 1; gx < 15; gx += 4) for (let gy = 1; gy < 15; gy += 4) {
    tctx.fillRect(gx, gy, 3, 3);
  }
  tctx.fillStyle = '#2B222C';
  tctx.fillRect(5, 5, 6, 6);
  tctx.fillStyle = '#EFE5D4';
  tctx.fillRect(7, 7, 2, 2);

  const topTex = new CanvasTexture(topCanvas);
  topTex.magFilter = NearestFilter;
  topTex.minFilter = NearestFilter;
  topTex.generateMipmaps = false;
  topTex.colorSpace = SRGBColorSpace;

  const sideMat = new MeshLambertMaterial({ map: sideTex });
  const topMat = new MeshLambertMaterial({ map: topTex });
  return [sideMat, sideMat, topMat, topMat, sideMat, sideMat];
}

function makeHeartLabelTexture(timeText: string, elapsedText: string) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '700 34px "Pixelify Sans", monospace';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(27, 22, 38, 0.88)';
  ctx.strokeText(timeText, 128, 34);
  ctx.fillStyle = '#FFE8B8';
  ctx.fillText(timeText, 128, 34);

  ctx.font = '600 18px "Pixelify Sans", monospace';
  ctx.lineWidth = 4;
  ctx.strokeText(elapsedText, 128, 70);
  ctx.fillStyle = '#FFE4F0';
  ctx.fillText(elapsedText, 128, 70);

  const tex = new CanvasTexture(c);
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export class FinaleShow {
  readonly group = new Group();
  private readonly pool: Spark[] = Array.from({ length: POOL_SIZE }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    age: 1, ttl: 0, gravity: 0, drag: 1, size: .06, color: new Color()
  }));
  private readonly sparkMesh: InstancedMesh;
  private sparkCursor = 0;

  private readonly rockets: Rocket[] = [];
  private readonly tnts: TntUnit[] = [];
  private readonly tntNormalMats: MeshLambertMaterial[];
  private readonly tntFlashMat = new MeshBasicMaterial({ color: '#FFF8EE' });

  private readonly heartGroup = new Group();
  private readonly heartPts: [number, number][] = [];
  private readonly heartOuter: InstancedMesh;
  private readonly heartInner: InstancedMesh;
  private readonly heartOuterMat: MeshBasicMaterial;
  private readonly heartInnerMat: MeshBasicMaterial;
  private readonly heartHalo: Sprite;
  private readonly labelMesh: Mesh;
  private readonly labelMat: MeshBasicMaterial;

  private readonly dummy = new Object3D();
  private readonly tmpVec = new Vector3();

  private active = false;
  private elapsed = 0;
  private heartMet = false;
  private heartDissolved = false;
  private completed = false;
  get playing() { return this.active && !this.completed; }
  private drawSparkAccum = 0;
  private callbacks?: FinaleCallbacks;

  constructor() {
    this.sparkMesh = new InstancedMesh(
      new BoxGeometry(1, 1, 1),
      new MeshBasicMaterial({ color: '#ffffff' }),
      POOL_SIZE
    );
    this.sparkMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.count = 0;
    this.group.add(this.sparkMesh);

    this.tntNormalMats = makeTntTextures();
    const tntGeo = new BoxGeometry(.62, .62, .62);
    const tntSpecs: [number, number, number, number][] = [
      [4.0, -3.3, 2.15, 1.3],
      [4.45, 3.4, 2.25, .9],
      [4.9, .15, 2.55, -3.4],
    ];
    for (const [spawnAt, tx, ty, tz] of tntSpecs) {
      const mesh = new Mesh(tntGeo, this.tntNormalMats);
      mesh.position.set(tx, ty, tz);
      mesh.visible = false;
      const flash = glow('#FFF2D6', 4.2, 0);
      flash.position.set(tx, ty, tz);
      flash.visible = false;
      this.group.add(mesh, flash);
      this.tnts.push({
        spawnAt, fuse: 1.35, mesh, flash, flashAge: -1,
        base: new Vector3(tx, ty, tz), spawned: false, detonated: false,
      });
    }

    // Parametric heart points (u=0 top notch -> u=PI bottom tip) for symmetric left/right halves
    for (let i = 0; i < HEART_SAMPLES; i++) {
      const u = (i / (HEART_SAMPLES - 1)) * Math.PI;
      const s = Math.sin(u);
      const hx = 16 * s * s * s * .095;
      const hy = (13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u) + 2.5) * .095;
      this.heartPts.push([hx, hy]);
    }

    const totalNodes = HEART_SAMPLES * 2;
    this.heartOuterMat = new MeshBasicMaterial({
      color: '#FF8DC0', transparent: true, opacity: .44, blending: AdditiveBlending, depthWrite: false,
    });
    this.heartInnerMat = new MeshBasicMaterial({
      color: '#FFE0EF', transparent: true, opacity: .88, blending: AdditiveBlending, depthWrite: false,
    });
    this.heartOuter = new InstancedMesh(new BoxGeometry(.16, .16, .08), this.heartOuterMat, totalNodes);
    this.heartInner = new InstancedMesh(new BoxGeometry(.088, .088, .06), this.heartInnerMat, totalNodes);
    this.heartOuter.instanceMatrix.setUsage(DynamicDrawUsage);
    this.heartInner.instanceMatrix.setUsage(DynamicDrawUsage);
    this.heartOuter.frustumCulled = false;
    this.heartInner.frustumCulled = false;
    this.heartOuter.count = 0;
    this.heartInner.count = 0;

    this.heartHalo = glow('#FF9EC7', 4.4, 0);
    this.heartHalo.position.set(0, .05, -.15);

    this.labelMat = new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    this.labelMesh = new Mesh(new PlaneGeometry(2.55, .96), this.labelMat);
    this.labelMesh.position.set(0, .05, .14);

    this.heartGroup.position.copy(HEART_POS);
    this.heartGroup.add(this.heartHalo, this.heartOuter, this.heartInner, this.labelMesh);
    this.heartGroup.visible = false;
    this.group.add(this.heartGroup);
    this.group.visible = false;
  }

  start(callbacks: FinaleCallbacks) {
    this.callbacks = callbacks;
    this.active = true;
    this.elapsed = 0;
    this.heartMet = false;
    this.heartDissolved = false;
    this.completed = false;
    this.drawSparkAccum = 0;
    this.group.visible = true;
    this.heartGroup.visible = false;
    this.heartOuter.count = 0;
    this.heartInner.count = 0;
    this.heartGroup.scale.setScalar(1);
    this.heartOuterMat.opacity = .44;
    this.heartInnerMat.opacity = .88;
    this.heartHalo.material.opacity = 0;
    this.labelMat.opacity = 0;
    if (this.labelMat.map) this.labelMat.map.dispose();
    this.labelMat.map = makeHeartLabelTexture(getAnniversaryTimeText(), getAnniversaryElapsed().text);
    this.labelMat.needsUpdate = true;

    for (const s of this.pool) { s.age = 1; s.ttl = 0; }

    this.rockets.length = 0;
    const rocketSpecs: [number, number, number, number, number, number, number, string][] = [
      [0.00, -3.7, .35, -2.2, -3.2, 4.9, -2.6, '#F6A8C8'],
      [0.48, 3.6, .35, -2.5, 3.1, 5.4, -2.9, '#F4C878'],
      [0.96, -3.1, .35, 2.2, -2.7, 4.5, 1.8, '#A9E8D6'],
      [1.48, 3.5, .35, 1.8, 3.0, 5.1, 1.3, '#F6A8C8'],
      [2.02, -1.2, .45, -4.0, -.9, 5.7, -3.7, '#F4C878'],
      [2.55, 1.8, .45, -3.8, 1.5, 5.3, -3.4, '#A9E8D6'],
    ];
    for (const [launchAt, sx, sy, sz, tx, ty, tz, tint] of rocketSpecs) {
      this.rockets.push({
        launchAt, duration: .92, sx, sy, sz, tx, ty, tz, tint,
        launched: false, exploded: false, tailTimer: 0,
      });
    }

    for (const tnt of this.tnts) {
      tnt.spawned = false;
      tnt.detonated = false;
      tnt.flashAge = -1;
      tnt.mesh.visible = false;
      tnt.mesh.material = this.tntNormalMats;
      tnt.mesh.scale.setScalar(1);
      tnt.flash.visible = false;
      tnt.flash.material.opacity = 0;
    }
  }

  private emit(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    ttl: number, gravity: number, drag: number, size: number, tint: string
  ) {
    const p = this.pool[this.sparkCursor++ % POOL_SIZE];
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.age = 0; p.ttl = ttl; p.gravity = gravity; p.drag = drag; p.size = size;
    p.color.set(tint);
  }

  private fireworkSphere(cx: number, cy: number, cz: number, tint: string) {
    const palette = [tint, '#FFF0D8', '#F6A8C8', '#F4C878', '#A9E8D6'];
    const count = 34;
    for (let i = 0; i < count; i++) {
      // Fibonacci-like 3D sphere directions
      const phi = Math.acos(1 - 2 * (i + .5) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const speed = 2.0 + (i % 4) * .35;
      const vx = Math.sin(phi) * Math.cos(theta) * speed;
      const vy = Math.cos(phi) * speed + .35;
      const vz = Math.sin(phi) * Math.sin(theta) * speed;
      const color = i % 3 === 0 ? palette[(i + 1) % palette.length] : tint;
      this.emit(cx, cy, cz, vx, vy, vz, 1.05 + (i % 5) * .12, 1.85, .97, .105, color);
    }
  }

  private tntSmoke(cx: number, cy: number, cz: number) {
    const smokes = ['#F4EDE2', '#E2D8E6', '#C2B1CE', '#FFF0C8'];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + (i % 3) * .3;
      const elev = ((i % 5) - 2) * .45;
      const spd = 1.4 + (i % 4) * .55;
      this.emit(
        cx + (Math.random() - .5) * .25,
        cy + (Math.random() - .5) * .25,
        cz + (Math.random() - .5) * .25,
        Math.cos(a) * spd,
        .75 + elev + Math.random() * .9,
        Math.sin(a) * spd,
        1.15 + Math.random() * .55,
        -.35, .94,
        .16 + (i % 3) * .06,
        smokes[i % smokes.length]
      );
    }
  }

  update(dt: number, camPos: Vector3) {
    if (!this.active) return;
    this.elapsed += dt;
    const t = this.elapsed;

    if (reduced) {
      this.heartGroup.visible = true;
      this.heartGroup.rotation.y = Math.atan2(camPos.x, camPos.z);
      this.renderHeartHalves(1);
      this.labelMat.opacity = Math.min(1, t / .5);
      this.heartHalo.material.opacity = .35;
      if (t >= 1.35 && !this.completed) {
        this.completed = true;
        this.heartGroup.visible = false;
        this.callbacks?.onComplete();
      }
      return;
    }

    // --- PHASE 1: Fireworks ---
    for (const r of this.rockets) {
      if (t < r.launchAt || r.exploded) continue;
      if (!r.launched) {
        r.launched = true;
        this.callbacks?.onRocket();
      }
      const p = (t - r.launchAt) / r.duration;
      if (p >= 1) {
        r.exploded = true;
        this.fireworkSphere(r.tx, r.ty, r.tz, r.tint);
        this.callbacks?.onBurst();
      } else {
        const ease = 1 - (1 - p) * (1 - p);
        const rx = r.sx + (r.tx - r.sx) * p;
        const ry = r.sy + (r.ty - r.sy) * ease;
        const rz = r.sz + (r.tz - r.sz) * p;
        r.tailTimer += dt;
        if (r.tailTimer >= .032) {
          r.tailTimer = 0;
          this.emit(rx, ry, rz, (Math.random() - .5) * .35, -.7, (Math.random() - .5) * .35, .42, .6, .96, .085, '#FFF0C8');
        }
      }
    }

    // --- PHASE 2: Decorative Minecraft TNT ---
    for (const tnt of this.tnts) {
      if (t >= tnt.spawnAt && !tnt.detonated) {
        if (!tnt.spawned) {
          tnt.spawned = true;
          tnt.mesh.visible = true;
          this.callbacks?.onFuse();
        }
        const age = t - tnt.spawnAt;
        if (age >= tnt.fuse) {
          tnt.detonated = true;
          tnt.mesh.visible = false;
          tnt.flash.visible = true;
          tnt.flashAge = 0;
          this.tntSmoke(tnt.base.x, tnt.base.y, tnt.base.z);
          this.callbacks?.onBoom();
        } else {
          const prog = age / tnt.fuse;
          const freq = 8 + prog * 18;
          const white = Math.sin(age * freq * Math.PI) > 0;
          tnt.mesh.material = white ? this.tntFlashMat : this.tntNormalMats;
          const swell = 1 + prog * prog * .24;
          tnt.mesh.scale.set(swell, swell, swell);
          tnt.mesh.position.y = tnt.base.y + Math.sin(age * 6) * .08;
          tnt.mesh.rotation.y += dt * 1.1;
        }
      }
      if (tnt.flashAge >= 0) {
        tnt.flashAge += dt;
        if (tnt.flashAge >= .34) {
          tnt.flash.visible = false;
          tnt.flashAge = -1;
        } else {
          const fp = tnt.flashAge / .34;
          tnt.flash.material.opacity = (1 - fp) * .92;
          tnt.flash.scale.setScalar(3.4 + fp * 2.2);
        }
      }
    }

    // --- PHASE 3: Translucent Glowing Heart Drawn Symmetrically + Dissolve ---
    const heartStart = 6.7;
    const drawEnd = 8.55;
    const dissolveStart = 10.05;
    const dissolveEnd = 11.45;

    if (t >= heartStart && t < dissolveEnd) {
      this.heartGroup.visible = true;
      const yaw = Math.atan2(camPos.x, camPos.z);
      this.heartGroup.rotation.y = yaw;
      this.heartGroup.position.y = HEART_POS.y + Math.sin(t * 2.4) * .07;

      if (t < drawEnd) {
        const dp = (t - heartStart) / (drawEnd - heartStart);
        this.renderHeartHalves(dp);
        this.heartHalo.material.opacity = dp * .28;
        this.drawSparkAccum += dt;
        if (this.drawSparkAccum >= .028) {
          this.drawSparkAccum = 0;
          const tipIdx = Math.min(HEART_SAMPLES - 1, Math.floor(dp * (HEART_SAMPLES - 1)));
          const [hx, hy] = this.heartPts[tipIdx];
          const cos = Math.cos(yaw), sin = Math.sin(yaw);
          for (const side of [-1, 1]) {
            const wx = HEART_POS.x + side * hx * cos;
            const wy = this.heartGroup.position.y + hy;
            const wz = HEART_POS.z - side * hx * sin;
            this.emit(
              wx, wy, wz,
              (Math.random() - .5) * .65 + side * .25,
              -.45 - Math.random() * .55,
              (Math.random() - .5) * .65,
              .65 + Math.random() * .25,
              .8, .96, .068,
              Math.random() < .5 ? '#FFE0F0' : '#F4CC84'
            );
          }
        }
      } else if (t < dissolveStart) {
        this.renderHeartHalves(1);
        if (!this.heartMet) {
          this.heartMet = true;
          this.callbacks?.onHeartMeet();
          const [, by] = this.heartPts[HEART_SAMPLES - 1];
          for (let k = 0; k < 18; k++) {
            const a = (k / 18) * Math.PI * 2;
            this.emit(
              HEART_POS.x, this.heartGroup.position.y + by, HEART_POS.z,
              Math.cos(a) * 1.35, Math.sin(a) * 1.15 + .3, (Math.random() - .5) * .9,
              .85, .9, .95, .078, k % 2 ? '#F4CC84' : '#FFAED2'
            );
          }
        }
        const mp = (t - drawEnd) / (dissolveStart - drawEnd);
        const pulse = 1 + Math.sin(mp * Math.PI * 3) * .065;
        this.heartGroup.scale.setScalar(pulse);
        this.heartHalo.material.opacity = .38 + Math.sin(mp * Math.PI * 3) * .12;
        this.labelMat.opacity = Math.min(1, mp * 2.5);
      } else {
        if (!this.heartDissolved) {
          this.heartDissolved = true;
          this.callbacks?.onDissolve();
          const cos = Math.cos(yaw), sin = Math.sin(yaw);
          const tints = ['#FFAED2', '#FFE4F2', '#F4CC84', '#B8E5D4'];
          for (let i = 0; i < HEART_SAMPLES; i++) {
            const [hx, hy] = this.heartPts[i];
            for (const side of [-1, 1]) {
              const wx = HEART_POS.x + side * hx * cos;
              const wy = this.heartGroup.position.y + hy;
              const wz = HEART_POS.z - side * hx * sin;
              this.emit(
                wx, wy, wz,
                (Math.random() - .5) * .85 + side * .18,
                .65 + Math.random() * 1.35,
                (Math.random() - .5) * .85,
                1.25 + Math.random() * .65,
                -.28, .98,
                .075 + Math.random() * .035,
                tints[(i + (side > 0 ? 1 : 0)) % tints.length]
              );
            }
          }
        }
        const fade = Math.max(0, 1 - (t - dissolveStart) / (dissolveEnd - dissolveStart));
        this.heartOuterMat.opacity = .44 * fade;
        this.heartInnerMat.opacity = .88 * fade;
        this.heartHalo.material.opacity = .38 * fade;
        this.labelMat.opacity = fade;
        this.heartGroup.scale.setScalar(1 + (1 - fade) * .18);
      }
    } else if (t >= dissolveEnd) {
      this.heartGroup.visible = false;
      if (!this.completed) {
        this.completed = true;
        this.callbacks?.onComplete();
      }
    }

    // Update all pooled voxel sparks/smoke/fireworks in one pass
    let count = 0;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (p.age >= p.ttl) continue;
      p.age += dt;
      if (p.age >= p.ttl) continue;
      p.vy -= p.gravity * dt;
      p.vx *= p.drag;
      p.vz *= p.drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const life = Math.max(0, 1 - p.age / p.ttl);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.age * 2.2, p.age * 3.1, 0);
      this.dummy.scale.setScalar(p.size * (.35 + .65 * life));
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(count, this.dummy.matrix);
      this.sparkMesh.setColorAt(count++, p.color);
    }
    this.sparkMesh.count = count;
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  private renderHeartHalves(progress: number) {
    const shown = Math.max(1, Math.min(HEART_SAMPLES, Math.ceil(progress * HEART_SAMPLES)));
    let idx = 0;
    for (let i = 0; i < shown; i++) {
      const [hx, hy] = this.heartPts[i];
      const tipBoost = i === shown - 1 && progress < 1 ? 1.35 : 1;
      for (const side of [-1, 1]) {
        this.tmpVec.set(side * hx, hy, 0);
        this.dummy.position.copy(this.tmpVec);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(tipBoost);
        this.dummy.updateMatrix();
        this.heartOuter.setMatrixAt(idx, this.dummy.matrix);
        this.heartInner.setMatrixAt(idx, this.dummy.matrix);
        idx++;
      }
    }
    this.heartOuter.count = idx;
    this.heartInner.count = idx;
    this.heartOuter.instanceMatrix.needsUpdate = true;
    this.heartInner.instanceMatrix.needsUpdate = true;
  }
}
