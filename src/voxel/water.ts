import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group,
  Mesh, MeshLambertMaterial, NearestFilter, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Vector3
} from 'three';
import { UNIT } from './island';

const POND_CX = 8 * UNIT;
const POND_CZ = 5 * UNIT;
const POND_Y = -.58;
const POND_SIZE = 5 * UNIT;
const POND_HALF = POND_SIZE * .5;
const SEGMENTS = 12;

// Seamless curved waterfall pouring directly from the pond's outer edge (z = 7.5 * UNIT) over the carved lip (z = 8.56 * UNIT)
const WF_X0 = 6.52 * UNIT;
const WF_X1 = 9.48 * UNIT;
const WF_COLS = 8;
const WF_ARCH_ROWS = 4;
const WF_DROP_ROWS = 10;
const WF_TOTAL_ROWS = WF_ARCH_ROWS + WF_DROP_ROWS;
const WF_EDGE_Z = POND_CZ + POND_HALF; // 7.5 * UNIT (100% flush with pond outer edge!)
const WF_LIP_Z = 8.58 * UNIT;          // cleanly clears cliff blocks at z = 8.5 * UNIT
const WF_DROP = 5.2 * UNIT;

type Ripple = { x: number; z: number; age: number; amp: number; active: boolean };

function makeWaterfallMaps() {
  // Subtle scrolling pixel foam highlights (white/aqua streaks over bright base so vertex colors unify seamlessly with pond)
  const col = document.createElement('canvas');
  col.width = 16; col.height = 32;
  const ctx = col.getContext('2d')!;
  ctx.fillStyle = '#DDF4F2';
  ctx.fillRect(0, 0, 16, 32);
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

  // Vertical alphaMap: solid at pond seam & crest, smooth fade to 0 at bottom 28%
  const alpha = document.createElement('canvas');
  alpha.width = 4; alpha.height = 64;
  const actx = alpha.getContext('2d')!;
  const grad = actx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(.68, '#ECECEC');
  grad.addColorStop(.86, '#707070');
  grad.addColorStop(1, '#000000');
  actx.fillStyle = grad;
  actx.fillRect(0, 0, 4, 64);
  const alphaMap = new CanvasTexture(alpha);
  alphaMap.generateMipmaps = false;

  return { map, alphaMap };
}

export class PondWater {
  readonly mesh: Mesh;
  readonly waterfallGroup = new Group();
  readonly waterfallHitMesh: Mesh;
  private readonly waterfallTex: CanvasTexture;
  private readonly wfPos: BufferAttribute;
  private readonly wfBaseX: Float32Array;
  private readonly wfBaseY: Float32Array;
  private readonly wfBaseZ: Float32Array;
  private readonly wfRow: Uint8Array;
  private readonly pos: BufferAttribute;
  private readonly baseX: Float32Array;
  private readonly baseZ: Float32Array;
  private readonly ripples: Ripple[] = Array.from({ length: 4 }, () => ({ x: 0, z: 0, age: 0, amp: 0, active: false }));
  private cursor = 0;
  surge = 0;
  onSurge?: () => void;

  constructor() {
    const geom = new PlaneGeometry(POND_SIZE, POND_SIZE, SEGMENTS, SEGMENTS);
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
      // Leave the waterfall outlet rim (z = +POND_HALF, x in WF_X0..WF_X1) smooth turquoise instead of hard edge foam
      const atOutlet = lz > POND_HALF - .24 && wx >= WF_X0 && wx <= WF_X1;
      const edgeDist = atOutlet
        ? Math.min(POND_HALF - Math.abs(lx), POND_HALF + lz)
        : Math.min(POND_HALF - Math.abs(lx), POND_HALF - Math.abs(lz));
      const foamMix = edgeDist < .24 ? 1 - edgeDist / .24 : 0;
      c.copy(deep).lerp(foam, foamMix * foamMix * .85);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geom.setAttribute('color', new Float32BufferAttribute(colors, 3));

    const mat = new MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      opacity: .78,
      depthWrite: false,
    });
    this.mesh = new Mesh(geom, mat);
    this.mesh.position.set(POND_CX, POND_Y, POND_CZ);
    this.mesh.userData.water = true;

    // Build continuous curved parabolic waterfall geometry seamlessly stitched to z = WF_EDGE_Z
    const vertsPerRow = WF_COLS + 1;
    const totalVerts = (WF_TOTAL_ROWS + 1) * vertsPerRow;
    const positions = new Float32Array(totalVerts * 3);
    const wfColors = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const indices: number[] = [];

    this.wfBaseX = new Float32Array(totalVerts);
    this.wfBaseY = new Float32Array(totalVerts);
    this.wfBaseZ = new Float32Array(totalVerts);
    this.wfRow = new Uint8Array(totalVerts);

    const crestFoam = new Color('#B9EEE7');
    const streamMid = new Color('#58BEB8');

    for (let r = 0; r <= WF_TOTAL_ROWS; r++) {
      let y = POND_Y;
      let z = WF_EDGE_Z;
      if (r <= WF_ARCH_ROWS) {
        // Parabolic horizontal-to-vertical spillway arch (rows 0..4)
        const u = r / WF_ARCH_ROWS; // 0..1
        z = WF_EDGE_Z + (WF_LIP_Z - WF_EDGE_Z) * u;
        y = POND_Y - (u * u * u) * .34;
      } else {
        // Smooth vertical cascade (rows 5..14)
        const v = (r - WF_ARCH_ROWS) / WF_DROP_ROWS; // 0..1
        z = WF_LIP_Z + Math.sin(v * Math.PI * .5) * .05;
        y = POND_Y - .34 - v * (WF_DROP - .34);
      }
      const vCoord = r / WF_TOTAL_ROWS;

      for (let col = 0; col <= WF_COLS; col++) {
        const idx = r * vertsPerRow + col;
        const uCoord = col / WF_COLS;
        const x = WF_X0 + (WF_X1 - WF_X0) * uCoord;
        this.wfBaseX[idx] = x;
        this.wfBaseY[idx] = y;
        this.wfBaseZ[idx] = z;
        this.wfRow[idx] = r;

        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = z;
        uvs[idx * 2] = uCoord;
        uvs[idx * 2 + 1] = vCoord;

        // Row 0 matches pond deep color identically -> seamless transition; frothy crest right at r = WF_ARCH_ROWS
        const edgeSide = Math.min(uCoord, 1 - uCoord);
        const sideFoam = edgeSide < .16 ? (1 - edgeSide / .16) * .45 : 0;
        const crestMix = Math.exp(-((r - WF_ARCH_ROWS) ** 2) * .45) * .52;
        c.copy(r === 0 ? deep : streamMid).lerp(crestFoam, Math.min(1, crestMix + sideFoam));
        wfColors[idx * 3] = c.r;
        wfColors[idx * 3 + 1] = c.g;
        wfColors[idx * 3 + 2] = c.b;
      }
    }

    for (let r = 0; r < WF_TOTAL_ROWS; r++) {
      for (let col = 0; col < WF_COLS; col++) {
        const a = r * vertsPerRow + col;
        const b = a + 1;
        const d = a + vertsPerRow;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }

    const wfGeo = new BufferGeometry();
    wfGeo.setAttribute('position', new Float32BufferAttribute(positions, 3));
    wfGeo.setAttribute('color', new Float32BufferAttribute(wfColors, 3));
    wfGeo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    wfGeo.setIndex(indices);
    wfGeo.computeVertexNormals();
    this.wfPos = wfGeo.attributes.position as BufferAttribute;

    const { map, alphaMap } = makeWaterfallMaps();
    this.waterfallTex = map;
    const wfMat = new MeshLambertMaterial({
      vertexColors: true,
      map: this.waterfallTex,
      alphaMap,
      transparent: true,
      opacity: .80,
      depthWrite: false,
      side: DoubleSide,
    });
    const wfMesh = new Mesh(wfGeo, wfMat);
    wfMesh.userData.water = true;
    this.waterfallHitMesh = wfMesh;
    this.waterfallGroup.add(wfMesh);
  }

  crestDropOrigin(out: Vector3) {
    out.set(
      WF_X0 + .08 + Math.random() * (WF_X1 - WF_X0 - .16),
      POND_Y - .24,
      WF_LIP_Z + .05 + Math.random() * .06
    );
    return out;
  }

  bottomMistOrigin(out: Vector3) {
    out.set(
      WF_X0 + .12 + Math.random() * (WF_X1 - WF_X0 - .24),
      POND_Y - WF_DROP + .22 + Math.random() * .35,
      WF_LIP_Z + .10
    );
    return out;
  }

  contains(wx: number, wz: number) {
    return Math.abs(wx - POND_CX) <= POND_HALF + .12 && Math.abs(wz - POND_CZ) <= POND_HALF + .12;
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

    // 2) Update waterfall vertices: row 0 inherits pond edge wave height 100% identically!
    const wfCount = this.wfPos.count;
    const flowAmp = .028 + this.surge * .042;
    for (let i = 0; i < wfCount; i++) {
      const r = this.wfRow[i];
      const bx = this.wfBaseX[i];
      const by = this.wfBaseY[i];
      const bz = this.wfBaseZ[i];
      const pondWave = this.heightAt(bx, WF_EDGE_Z, t);
      if (r === 0) {
        this.wfPos.setXYZ(i, bx, POND_Y + pondWave, bz);
      } else if (r <= WF_ARCH_ROWS) {
        const u = r / WF_ARCH_ROWS;
        const carry = pondWave * (1 - u * .45);
        const swell = Math.sin(u * Math.PI) * this.surge * .04;
        this.wfPos.setXYZ(i, bx, by + carry + swell * .4, bz + swell);
      } else {
        const v = (r - WF_ARCH_ROWS) / WF_DROP_ROWS;
        const rippleZ = Math.sin(r * .72 - t * 7.4 + bx * 2.2) * flowAmp * (1 - v * .35);
        const surgeOut = this.surge * .055 * Math.sin(v * Math.PI * .7);
        this.wfPos.setXYZ(i, bx, by, bz + rippleZ + surgeOut);
      }
    }
    this.wfPos.needsUpdate = true;
  }
}
