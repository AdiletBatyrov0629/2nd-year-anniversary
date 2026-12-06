import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group,
  Mesh, MeshLambertMaterial, NearestFilter, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Vector3
} from 'three';
import { UNIT } from './island';

// Exact corner basin footprint matching island.ts (x = 6..9 => [5.5..9.5]*UNIT, z = 3..7 => [2.5..7.5]*UNIT)
const POND_X0 = 5.5 * UNIT;
const POND_X1 = 9.5 * UNIT;
const POND_Z0 = 2.5 * UNIT;
const POND_Z1 = 7.5 * UNIT;
const POND_W = POND_X1 - POND_X0;
const POND_D = POND_Z1 - POND_Z0;
const POND_CX = (POND_X0 + POND_X1) * .5;
const POND_CZ = (POND_Z0 + POND_Z1) * .5;
const POND_Y = -.58;
const SEG_X = 10;
const SEG_Z = 12;

const WF_OUT = .14;
const WF_ARCH_ROWS = 4;
const WF_DROP_ROWS = 10;
const WF_TOTAL_ROWS = WF_ARCH_ROWS + WF_DROP_ROWS;
const WF_BODY_DROP = 5.4 * UNIT;
const WF_MAX_TAIL = 1.8 * UNIT;
const WF_DROP = WF_BODY_DROP + WF_MAX_TAIL;
const WF_Z_X0 = 5.52 * UNIT;
const WF_Z_X1 = POND_X1;
const WF_X_Z0 = 3.52 * UNIT;
const WF_X_Z1 = POND_Z1;

type Ripple = { x: number; z: number; age: number; amp: number; active: boolean };

type FallSheet = {
  mesh: Mesh;
  pos: BufferAttribute;
  baseX: Float32Array;
  baseY: Float32Array;
  baseZ: Float32Array;
  edgeX: Float32Array;
  edgeZ: Float32Array;
  outX: Float32Array;
  outZ: Float32Array;
  row: Uint8Array;
};

function makeWaterfallMaps() {
  const col = document.createElement('canvas');
  col.width = 16; col.height = 32;
  const ctx = col.getContext('2d')!;
  const bands = ['#DCF6F4', '#E3F8F6', '#DEF7F5', '#E7FAF8'];
  for (let x = 0; x < 16; x++) {
    ctx.fillStyle = bands[x % bands.length];
    ctx.fillRect(x, 0, 1, 32);
  }
  const streaks: [number, number, number][] = [
    [1, 3, 4], [4, 15, 5], [7, 6, 3], [10, 21, 5], [13, 2, 4],
    [2, 25, 3], [9, 12, 4], [14, 17, 4],
  ];
  ctx.fillStyle = '#FFFFFF';
  for (const [fx, fy, fh] of streaks) ctx.fillRect(fx, fy, 1, fh);

  const map = new CanvasTexture(col);
  map.magFilter = NearestFilter;
  map.minFilter = NearestFilter;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.generateMipmaps = false;
  map.colorSpace = SRGBColorSpace;

  // 100% solid opaque (#FFFFFF) through the entire body so there are zero ribbon cutoffs or top seams; gentle mist only at the very bottom
  const alpha = document.createElement('canvas');
  alpha.width = 4; alpha.height = 64;
  const actx = alpha.getContext('2d')!;
  const grad = actx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(.86, '#FFFFFF');
  grad.addColorStop(.96, '#B8B8B8');
  grad.addColorStop(1, '#686868');
  actx.fillStyle = grad;
  actx.fillRect(0, 0, 4, 64);
  const alphaMap = new CanvasTexture(alpha);
  alphaMap.generateMipmaps = false;

  return { map, alphaMap };
}

function buildCornerWaterfallSheet(mat: MeshLambertMaterial): FallSheet {
  const samples: { ex: number; ez: number; nx: number; nz: number }[] = [];
  const segZ = 7;
  for (let i = 0; i < segZ; i++) {
    const t = i / segZ;
    samples.push({ ex: WF_Z_X0 + (WF_Z_X1 - WF_Z_X0) * t, ez: POND_Z1, nx: 0, nz: 1 });
  }
  samples.push({ ex: POND_X1, ez: POND_Z1, nx: .38, nz: .92 });
  samples.push({ ex: POND_X1, ez: POND_Z1, nx: .71, nz: .71 });
  samples.push({ ex: POND_X1, ez: POND_Z1, nx: .92, nz: .38 });
  const segX = 7;
  for (let i = 1; i <= segX; i++) {
    const t = i / segX;
    samples.push({ ex: POND_X1, ez: WF_X_Z1 + (WF_X_Z0 - WF_X_Z1) * t, nx: 1, nz: 0 });
  }

  // Unified solid sheet through WF_BODY_DROP; ONLY the final bottom row varies per strip into crisp square voxel steps!
  const stripCount = samples.length - 1;
  const tailFrac = [
    .08, .32, .62, .25, .82, .52, .74,
    .94, 1.00, .90,
    .68, .40, .78, .28, .58, .18, .05,
  ];

  const vertsPerStrip = (WF_TOTAL_ROWS + 1) * 2;
  const totalVerts = stripCount * vertsPerStrip;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices: number[] = [];

  const baseX = new Float32Array(totalVerts);
  const baseY = new Float32Array(totalVerts);
  const baseZ = new Float32Array(totalVerts);
  const edgeX = new Float32Array(totalVerts);
  const edgeZ = new Float32Array(totalVerts);
  const outX = new Float32Array(totalVerts);
  const outZ = new Float32Array(totalVerts);
  const rowArr = new Uint8Array(totalVerts);

  const deep = new Color('#52B6B0');
  const streamMid = new Color('#56BCB6');
  const foamTint = new Color('#B9EEE7');
  const c = new Color();

  for (let sIdx = 0; sIdx < stripCount; sIdx++) {
    const sL = samples[sIdx];
    const sR = samples[sIdx + 1];
    const uL = (sIdx / stripCount) * 2.1;
    const uR = ((sIdx + 1) / stripCount) * 2.1;
    const stripTail = WF_MAX_TAIL * (tailFrac[sIdx % tailFrac.length] ?? .5);
    const vOffset = sIdx * vertsPerStrip;

    for (let r = 0; r <= WF_TOTAL_ROWS; r++) {
      let push = 0;
      let y = POND_Y;
      let ny = 1;
      let nOut = 0;
      if (r <= WF_ARCH_ROWS) {
        const u = r / WF_ARCH_ROWS; // 0..1
        push = WF_OUT * Math.sin(u * Math.PI * .5);
        y = POND_Y - (u * u) * .30;
        // Normal smoothly rotates from pure (0, 1, 0) at r=0 (identical to pond!) to horizontal outward at r=WF_ARCH_ROWS
        const ang = u * Math.PI * .5;
        ny = Math.cos(ang);
        nOut = Math.sin(ang);
      } else if (r < WF_TOTAL_ROWS) {
        // Unified body: 100% identical Y, push, normal, and UV across every strip (zero vertical ribbon seams!)
        const bodyFrac = (r - WF_ARCH_ROWS) / (WF_DROP_ROWS - 1);
        push = WF_OUT + Math.sin(bodyFrac * Math.PI * .5) * .04;
        y = POND_Y - .30 - bodyFrac * (WF_BODY_DROP - .30);
        ny = 0;
        nOut = 1;
      } else {
        // Only the very bottom edge extends into square voxel steps of varied lengths
        push = WF_OUT + .04;
        y = POND_Y - WF_BODY_DROP - stripTail;
        ny = 0;
        nOut = 1;
      }
      // World-space vertical UV so texture flows seamlessly across all strips with zero stretching difference
      const vCoord = (POND_Y - y) / WF_DROP;

      // Pure deep turquoise at top junction (r=0..2) so pond->waterfall seam is 100% invisible!
      const foamMix = r <= 2 ? 0 : Math.exp(-((r - WF_ARCH_ROWS - 1) ** 2) * .32) * .22;
      c.copy(r <= 2 ? deep : streamMid).lerp(foamTint, foamMix);

      for (let side = 0; side < 2; side++) {
        const sp = side === 0 ? sL : sR;
        const idx = vOffset + r * 2 + side;
        const wx = sp.ex + sp.nx * push;
        const wz = sp.ez + sp.nz * push;

        baseX[idx] = wx;
        baseY[idx] = y;
        baseZ[idx] = wz;
        edgeX[idx] = sp.ex;
        edgeZ[idx] = sp.ez;
        outX[idx] = sp.nx;
        outZ[idx] = sp.nz;
        rowArr[idx] = r;

        positions[idx * 3] = wx;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = wz;

        normals[idx * 3] = sp.nx * nOut;
        normals[idx * 3 + 1] = ny;
        normals[idx * 3 + 2] = sp.nz * nOut;

        uvs[idx * 2] = side === 0 ? uL : uR;
        uvs[idx * 2 + 1] = vCoord;

        colors[idx * 3] = c.r;
        colors[idx * 3 + 1] = c.g;
        colors[idx * 3 + 2] = c.b;
      }
    }

    for (let r = 0; r < WF_TOTAL_ROWS; r++) {
      const a = vOffset + r * 2;
      const b = a + 1;
      const d = a + 2;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const mesh = new Mesh(geo, mat);
  mesh.userData.water = true;

  return {
    mesh,
    pos: geo.attributes.position as BufferAttribute,
    baseX, baseY, baseZ, edgeX, edgeZ, outX, outZ, row: rowArr,
  };
}

export class PondWater {
  readonly mesh: Mesh;
  readonly waterfallGroup = new Group();
  readonly waterfallHitMesh: Mesh;
  private readonly pondTex: CanvasTexture;
  private readonly waterfallTex: CanvasTexture;
  private readonly fall: FallSheet;
  private readonly pos: BufferAttribute;
  private readonly baseX: Float32Array;
  private readonly baseZ: Float32Array;
  private readonly ripples: Ripple[] = Array.from({ length: 4 }, () => ({ x: 0, z: 0, age: 0, amp: 0, active: false }));
  private cursor = 0;
  surge = 0;
  onSurge?: () => void;

  constructor() {
    const geom = new PlaneGeometry(POND_W, POND_D, SEG_X, SEG_Z);
    geom.rotateX(-Math.PI / 2);
    this.pos = geom.attributes.position as BufferAttribute;
    const count = this.pos.count;
    this.baseX = new Float32Array(count);
    this.baseZ = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const deep = new Color('#52B6B0');
    const foam = new Color('#B9EEE7');
    const c = new Color();

    for (let i = 0; i < count; i++) {
      const lx = this.pos.getX(i);
      const lz = this.pos.getZ(i);
      this.baseX[i] = lx;
      this.baseZ[i] = lz;
      const wx = POND_CX + lx;
      const wz = POND_CZ + lz;
      const distLeft = wx - POND_X0;
      const distBack = wz - POND_Z0;
      const distRightWall = wz < WF_X_Z0 ? POND_X1 - wx : 99;
      const wallDist = Math.min(distLeft, distBack, distRightWall);
      const foamMix = wallDist < .22 ? 1 - wallDist / .22 : 0;
      c.copy(deep).lerp(foam, foamMix * foamMix * .82);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geom.setAttribute('color', new Float32BufferAttribute(colors, 3));

    const { map, alphaMap } = makeWaterfallMaps();
    this.waterfallTex = map;
    this.pondTex = map.clone();
    this.pondTex.needsUpdate = true;
    this.pondTex.repeat.set(1.4, 1.4);

    const mat = new MeshLambertMaterial({
      vertexColors: true,
      map: this.pondTex,
      transparent: true,
      opacity: .78,
      depthWrite: false,
    });
    this.mesh = new Mesh(geom, mat);
    this.mesh.position.set(POND_CX, POND_Y, POND_CZ);
    this.mesh.userData.water = true;

    const wfMat = new MeshLambertMaterial({
      vertexColors: true,
      map: this.waterfallTex,
      alphaMap,
      transparent: true,
      opacity: .78,
      depthWrite: false,
      side: DoubleSide,
    });
    this.fall = buildCornerWaterfallSheet(wfMat);
    this.waterfallHitMesh = this.fall.mesh;
    this.waterfallGroup.add(this.fall.mesh);
  }

  crestDropOrigin(out: Vector3, outVel?: Vector3) {
    if (Math.random() < .5) {
      out.set(
        WF_Z_X0 + .08 + Math.random() * (WF_Z_X1 - WF_Z_X0 - .10),
        POND_Y - .22,
        POND_Z1 + WF_OUT + .04
      );
      outVel?.set((Math.random() - .5) * .22, -.12, .24 + this.surge * .28 + Math.random() * .16);
    } else {
      out.set(
        POND_X1 + WF_OUT + .04,
        POND_Y - .22,
        WF_X_Z0 + .08 + Math.random() * (WF_X_Z1 - WF_X_Z0 - .10)
      );
      outVel?.set(.24 + this.surge * .28 + Math.random() * .16, -.12, (Math.random() - .5) * .22);
    }
    return out;
  }

  bottomMistOrigin(out: Vector3) {
    if (Math.random() < .5) {
      out.set(
        WF_Z_X0 + .12 + Math.random() * (WF_Z_X1 - WF_Z_X0 - .16),
        POND_Y - WF_DROP + .35 + Math.random() * .45,
        POND_Z1 + WF_OUT + .08
      );
    } else {
      out.set(
        POND_X1 + WF_OUT + .08,
        POND_Y - WF_DROP + .35 + Math.random() * .45,
        WF_X_Z0 + .12 + Math.random() * (WF_X_Z1 - WF_X_Z0 - .16)
      );
    }
    return out;
  }

  contains(wx: number, wz: number) {
    return wx >= POND_X0 - .10 && wx <= POND_X1 + .10 && wz >= POND_Z0 - .10 && wz <= POND_Z1 + .10;
  }

  splash(wx: number, wz: number, amp = 1) {
    if (!this.contains(wx, wz)) return false;
    const r = this.ripples[this.cursor++ % this.ripples.length];
    r.x = wx - POND_CX;
    r.z = wz - POND_CZ;
    r.age = 0;
    r.amp = amp;
    r.active = true;
    this.surge = Math.min(1.25, this.surge + .75 * amp);
    this.onSurge?.();
    return true;
  }

  heightAt(wx: number, wz: number, t: number) {
    const lx = wx - POND_CX;
    const lz = wz - POND_CZ;
    let h = Math.sin(lx * 3.2 + t * 2.1) * .026 + Math.cos(lz * 3.5 - t * 1.7) * .022;
    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      if (!r.active) continue;
      const dx = lx - r.x, dz = lz - r.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const waveRadius = r.age * 1.35;
      const band = dist - waveRadius;
      const envelope = Math.exp(-band * band * 7.5) * Math.max(0, 1 - r.age / 1.5);
      h += Math.sin(band * 14) * envelope * .075 * r.amp;
    }
    return h;
  }

  update(dt: number, t: number) {
    this.surge = Math.max(0, this.surge - dt * .95);
    this.waterfallTex.offset.y = (this.waterfallTex.offset.y + dt * (.85 + this.surge * .55)) % 1;
    this.pondTex.offset.x = (this.pondTex.offset.x - dt * .14) % 1;
    this.pondTex.offset.y = (this.pondTex.offset.y - dt * .16) % 1;

    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= 1.5) r.active = false;
    }

    const count = this.pos.count;
    for (let i = 0; i < count; i++) {
      const lx = this.baseX[i];
      const lz = this.baseZ[i];
      let y = Math.sin(lx * 3.2 + t * 2.1) * .026 + Math.cos(lz * 3.5 - t * 1.7) * .022;
      for (let j = 0; j < this.ripples.length; j++) {
        const r = this.ripples[j];
        if (!r.active) continue;
        const dx = lx - r.x, dz = lz - r.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        const waveRadius = r.age * 1.35;
        const band = dist - waveRadius;
        const env = Math.exp(-band * band * 7.5) * (1 - r.age / 1.5);
        y += Math.sin(band * 14) * env * .075 * r.amp;
      }
      this.pos.setY(i, y);
    }
    this.pos.needsUpdate = true;

    const f = this.fall;
    const wfCount = f.pos.count;
    const flowAmp = .024 + this.surge * .038;
    for (let i = 0; i < wfCount; i++) {
      const r = f.row[i];
      const bx = f.baseX[i], by = f.baseY[i], bz = f.baseZ[i];
      const nx = f.outX[i], nz = f.outZ[i];
      const pondWave = this.heightAt(f.edgeX[i], f.edgeZ[i], t);
      if (r === 0) {
        f.pos.setXYZ(i, bx, POND_Y + pondWave, bz);
      } else if (r <= WF_ARCH_ROWS) {
        const u = r / WF_ARCH_ROWS;
        const carry = pondWave * (1 - u * .45);
        const swell = Math.sin(u * Math.PI) * this.surge * .035;
        f.pos.setXYZ(i, bx + nx * swell, by + carry + swell * .35, bz + nz * swell);
      } else {
        const v = (r - WF_ARCH_ROWS) / WF_DROP_ROWS;
        const rippleOut = Math.sin(r * .72 - t * 7.4 + (bx + bz) * 2.0) * flowAmp * (1 - v * .35);
        const surgeOut = this.surge * .045 * Math.sin(v * Math.PI * .7);
        const push = rippleOut + surgeOut;
        f.pos.setXYZ(i, bx + nx * push, by, bz + nz * push);
      }
    }
    f.pos.needsUpdate = true;
  }
}
