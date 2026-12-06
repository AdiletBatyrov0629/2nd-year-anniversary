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
const POND_W = POND_X1 - POND_X0; // 4 * UNIT
const POND_D = POND_Z1 - POND_Z0; // 5 * UNIT
const POND_CX = (POND_X0 + POND_X1) * .5; // 7.5 * UNIT
const POND_CZ = (POND_Z0 + POND_Z1) * .5; // 5.0 * UNIT
const POND_Y = -.58;
const SEG_X = 10;
const SEG_Z = 12;

// Two-sided seamless waterfall spilling cleanly OUTSIDE both cliff edges (+Z at z = POND_Z1, +X at x = POND_X1)
// Clearance >= +0.06 outside cliff walls so water NEVER intersects any rock or corner block!
const WF_OUT = .14;
const WF_ARCH_ROWS = 4;
const WF_DROP_ROWS = 11;
const WF_TOTAL_ROWS = WF_ARCH_ROWS + WF_DROP_ROWS;
const WF_DROP = 6.7 * UNIT;
// Open cliff spans: +Z spans x = [5.52..9.50]*UNIT; +X spans z = [3.52..7.50]*UNIT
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
  const bands = ['#CBECE9', '#E6FAF8', '#D4F1EE', '#F0FFFD'];
  for (let x = 0; x < 16; x++) {
    ctx.fillStyle = bands[x % bands.length];
    ctx.fillRect(x, 0, 1, 32);
  }
  const streaks: [number, number, number][] = [
    [1, 2, 5], [3, 14, 6], [5, 5, 4], [7, 20, 6], [9, 1, 5],
    [11, 11, 7], [13, 22, 5], [14, 6, 4], [2, 26, 4], [10, 27, 4],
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

  const alpha = document.createElement('canvas');
  alpha.width = 4; alpha.height = 64;
  const actx = alpha.getContext('2d')!;
  const grad = actx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(.68, '#ECECEC');
  grad.addColorStop(.86, '#6E6E6E');
  grad.addColorStop(1, '#000000');
  actx.fillStyle = grad;
  actx.fillRect(0, 0, 4, 64);
  const alphaMap = new CanvasTexture(alpha);
  alphaMap.generateMipmaps = false;

  return { map, alphaMap };
}

function buildCornerWaterfallSheet(mat: MeshLambertMaterial): FallSheet {
  // Continuous polyline along BOTH open edges wrapping smoothly around the outer corner (POND_X1, POND_Z1):
  // Points 0..6: +Z face from (WF_Z_X0, POND_Z1) -> (POND_X1, POND_Z1)
  // Point 7: rounded outer corner miter at (POND_X1, POND_Z1) pushing diagonally (+0.707, +0.707)
  // Points 8..14: +X face from (POND_X1, POND_Z1) -> (POND_X1, WF_X_Z0)
  const samples: { ex: number; ez: number; nx: number; nz: number }[] = [];
  const segZ = 7;
  for (let i = 0; i < segZ; i++) {
    const t = i / segZ;
    samples.push({ ex: WF_Z_X0 + (WF_Z_X1 - WF_Z_X0) * t, ez: POND_Z1, nx: 0, nz: 1 });
  }
  // Smooth corner wrap (3 samples sharing the exact corner vertex at Row 0, fanning outward cleanly around the 90-deg cliff corner)
  samples.push({ ex: POND_X1, ez: POND_Z1, nx: .38, nz: .92 });
  samples.push({ ex: POND_X1, ez: POND_Z1, nx: .71, nz: .71 });
  samples.push({ ex: POND_X1, ez: POND_Z1, nx: .92, nz: .38 });
  const segX = 7;
  for (let i = 1; i <= segX; i++) {
    const t = i / segX;
    samples.push({ ex: POND_X1, ez: WF_X_Z1 + (WF_X_Z0 - WF_X_Z1) * t, nx: 1, nz: 0 });
  }

  const cols = samples.length - 1;
  const vertsPerRow = samples.length;
  const totalVerts = (WF_TOTAL_ROWS + 1) * vertsPerRow;
  const positions = new Float32Array(totalVerts * 3);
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
  const streamMid = new Color('#58BEB8');
  const crestFoam = new Color('#B9EEE7');
  const c = new Color();

  // Varied organic drop lengths per column (shorter jagged streams at outer edges, longer dramatic tongues in middle/corner)
  const colDropMult = [
    .72, .86, 1.04, .92, 1.10, .98, 1.06,
    1.14, 1.18, 1.12,
    1.04, .95, 1.08, .90, 1.02, .84, .70,
  ];

  for (let r = 0; r <= WF_TOTAL_ROWS; r++) {
    let push = 0;
    let vFrac = 0;
    if (r <= WF_ARCH_ROWS) {
      const u = r / WF_ARCH_ROWS; // 0..1
      push = WF_OUT * Math.sin(u * Math.PI * .5);
    } else {
      vFrac = (r - WF_ARCH_ROWS) / WF_DROP_ROWS;
      push = WF_OUT + Math.sin(vFrac * Math.PI * .5) * .04;
    }
    const vCoord = r / WF_TOTAL_ROWS;

    for (let col = 0; col <= cols; col++) {
      const idx = r * vertsPerRow + col;
      const s = samples[col];
      const uCoord = col / cols;
      const wx = s.ex + s.nx * push;
      const wz = s.ez + s.nz * push;
      const colDrop = WF_DROP * (colDropMult[col % colDropMult.length] ?? 1);
      const y = r <= WF_ARCH_ROWS
        ? POND_Y - ((r / WF_ARCH_ROWS) ** 2) * .30
        : POND_Y - .30 - vFrac * (colDrop - .30);

      baseX[idx] = wx;
      baseY[idx] = y;
      baseZ[idx] = wz;
      edgeX[idx] = s.ex;
      edgeZ[idx] = s.ez;
      outX[idx] = s.nx;
      outZ[idx] = s.nz;
      rowArr[idx] = r;

      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = wz;
      uvs[idx * 2] = uCoord * 2.1;
      uvs[idx * 2 + 1] = vCoord;

      const endDist = Math.min(uCoord, 1 - uCoord);
      const sideFoam = endDist < .09 ? (1 - endDist / .09) * .42 : 0;
      const crestMix = Math.exp(-((r - WF_ARCH_ROWS) ** 2) * .45) * .48;
      c.copy(r === 0 ? deep : streamMid).lerp(crestFoam, Math.min(1, crestMix + sideFoam));
      colors[idx * 3] = c.r;
      colors[idx * 3 + 1] = c.g;
      colors[idx * 3 + 2] = c.b;
    }
  }

  for (let r = 0; r < WF_TOTAL_ROWS; r++) {
    for (let col = 0; col < cols; col++) {
      const a = r * vertsPerRow + col;
      const b = a + 1;
      const d = a + vertsPerRow;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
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

    const halfW = POND_W * .5;
    const halfD = POND_D * .5;

    for (let i = 0; i < count; i++) {
      const lx = this.pos.getX(i);
      const lz = this.pos.getZ(i);
      this.baseX[i] = lx;
      this.baseZ[i] = lz;
      const wx = POND_CX + lx;
      const wz = POND_CZ + lz;
      // Only add bank foam along the TWO closed inner walls (x = POND_X0 and z = POND_Z0, plus x = POND_X1 for z < WF_X_Z0)
      // Leave BOTH open waterfall spillover edges completely seamless turquoise!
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
    // Matching gently scrolling pixel-aqua texture on the main pond surface so it merges seamlessly into the waterfall!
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
    // Emit droplets evenly across BOTH open cliff faces (+Z and +X) strictly outside the rock!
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
        POND_Y - WF_DROP + .25 + Math.random() * .35,
        POND_Z1 + WF_OUT + .08
      );
    } else {
      out.set(
        POND_X1 + WF_OUT + .08,
        POND_Y - WF_DROP + .25 + Math.random() * .35,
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

    // 1) Update pond surface vertices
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
        const band = dist - r.age * 1.35;
        const env = Math.exp(-band * band * 7.5) * (1 - r.age / 1.5);
        y += Math.sin(band * 14) * env * .075 * r.amp;
      }
      this.pos.setY(i, y);
    }
    this.pos.needsUpdate = true;

    // 2) Update BOTH faces of the seamless corner waterfall:
    // Row 0 strictly inherits pond wave height at (edgeX, edgeZ) — 0 gap, 100% locked!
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
