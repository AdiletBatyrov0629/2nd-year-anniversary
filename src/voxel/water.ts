import {
  BufferAttribute, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, NearestFilter, PlaneGeometry,
  RepeatWrapping, SRGBColorSpace, Vector3
} from 'three';
import { UNIT } from './island';

const POND_CX = 8 * UNIT;
const POND_CZ = 5 * UNIT;
const POND_Y = -.58;
const POND_SIZE = 5 * UNIT - .04;
const POND_HALF = POND_SIZE * .5;
const SEGMENTS = 12;

// Waterfall spills over the front-outer rim of the pond (x = 7..9, z = 7.5..8.55) and drops ~5.3 blocks down
const WF_WIDTH = 2.9 * UNIT;
const WF_DROP = 5.3 * UNIT;
const WF_CX = 8 * UNIT;
const WF_LIP_Z = 8.48 * UNIT;

type Ripple = { x: number; z: number; age: number; amp: number; active: boolean };

function makeWaterfallTextures() {
  // 16x32 crisp pixel waterfall texture with vertical turquoise bands & bubbly foam streaks
  const col = document.createElement('canvas');
  col.width = 16; col.height = 32;
  const ctx = col.getContext('2d')!;
  const stripes = ['#4AB3AE', '#5CC4BE', '#3F9FA0', '#69D0C8', '#4EB8B2', '#61C9C3'];
  for (let x = 0; x < 16; x++) {
    ctx.fillStyle = stripes[x % stripes.length];
    ctx.fillRect(x, 0, 1, 32);
  }
  // Crisp scrolling white/mint foam pixels
  const foams: [number, number, number, string][] = [
    [1, 2, 5, '#D7FAF5'], [2, 14, 7, '#B9EEE7'], [4, 6, 4, '#E8FFF9'],
    [5, 22, 6, '#C2F3EC'], [7, 0, 6, '#E8FFF9'], [8, 12, 8, '#D7FAF5'],
    [10, 4, 5, '#B9EEE7'], [11, 18, 7, '#E8FFF9'], [13, 9, 6, '#D7FAF5'],
    [14, 24, 5, '#B9EEE7'], [0, 18, 4, '#C2F3EC'], [15, 2, 5, '#C2F3EC'],
  ];
  for (const [fx, fy, fh, c] of foams) {
    ctx.fillStyle = c;
    ctx.fillRect(fx, fy, 1, fh);
  }
  const map = new CanvasTexture(col);
  map.magFilter = NearestFilter;
  map.minFilter = NearestFilter;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.repeat.set(1, 2.2);
  map.generateMipmaps = false;
  map.colorSpace = SRGBColorSpace;

  // Smooth alpha fade at the bottom 30% of the waterfall stream
  const alpha = document.createElement('canvas');
  alpha.width = 4; alpha.height = 64;
  const actx = alpha.getContext('2d')!;
  const grad = actx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#E8E8E8');
  grad.addColorStop(.68, '#D0D0D0');
  grad.addColorStop(.88, '#666666');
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
  private readonly lipTex: CanvasTexture;
  private readonly pos: BufferAttribute;
  private readonly baseX: Float32Array;
  private readonly baseZ: Float32Array;
  private readonly ripples: Ripple[] = Array.from({ length: 4 }, () => ({ x: 0, z: 0, age: 0, amp: 0, active: false }));
  private cursor = 0;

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
      const edgeDist = Math.min(POND_HALF - Math.abs(lx), POND_HALF - Math.abs(lz));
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

    // Animated waterfall lip + vertical cascading ribbon
    const { map, alphaMap } = makeWaterfallTextures();
    this.waterfallTex = map;
    this.lipTex = map.clone();
    this.lipTex.needsUpdate = true;
    this.lipTex.repeat.set(1, .55);

    const lipLen = 1.12 * UNIT;
    const lipGeo = new PlaneGeometry(WF_WIDTH, lipLen);
    lipGeo.rotateX(-Math.PI / 2);
    const lipMat = new MeshBasicMaterial({
      map: this.lipTex,
      transparent: true,
      opacity: .84,
      depthWrite: false,
      side: DoubleSide,
    });
    const lipMesh = new Mesh(lipGeo, lipMat);
    lipMesh.position.set(WF_CX, POND_Y - .015, 7.5 * UNIT + lipLen * .5 - .04);

    // Bright pixel foam crest right at the waterfall edge
    const crestGeo = new PlaneGeometry(WF_WIDTH, .16);
    crestGeo.rotateX(-Math.PI / 2);
    const crestMesh = new Mesh(crestGeo, new MeshBasicMaterial({
      color: '#DDFBF6', transparent: true, opacity: .82, depthWrite: false,
    }));
    crestMesh.position.set(WF_CX, POND_Y + .008, WF_LIP_Z - .04);

    const streamGeo = new PlaneGeometry(WF_WIDTH, WF_DROP);
    const streamMat = new MeshBasicMaterial({
      map: this.waterfallTex,
      alphaMap,
      transparent: true,
      opacity: .84,
      depthWrite: false,
      side: DoubleSide,
    });
    const streamMesh = new Mesh(streamGeo, streamMat);
    streamMesh.position.set(WF_CX, POND_Y - WF_DROP * .5, WF_LIP_Z);
    streamMesh.userData.water = true;
    this.waterfallHitMesh = streamMesh;

    this.waterfallGroup.add(lipMesh, crestMesh, streamMesh);
  }

  waterfallSprayOrigin(out: Vector3) {
    const atCrest = Math.random() < .45;
    out.set(
      WF_CX + (Math.random() - .5) * (WF_WIDTH * .82),
      atCrest ? POND_Y - .05 : POND_Y - WF_DROP * (.55 + Math.random() * .38),
      WF_LIP_Z + .08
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
    this.waterfallTex.offset.y = (t * .92) % 1;
    this.lipTex.offset.y = (t * .58) % 1;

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
        const band = dist - r.age * 1.35;
        const env = Math.exp(-band * band * 7.5) * (1 - r.age / 1.5);
        y += Math.sin(band * 14) * env * .075 * r.amp;
      }
      this.pos.setY(i, y);
    }
    this.pos.needsUpdate = true;
  }
}
