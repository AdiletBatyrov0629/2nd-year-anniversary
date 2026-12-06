import { BufferAttribute, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial, PlaneGeometry } from 'three';
import { UNIT } from './island';

const POND_CX = 8 * UNIT;
const POND_CZ = 5 * UNIT;
const POND_Y = -.58;
const POND_SIZE = 5 * UNIT - .04;
const POND_HALF = POND_SIZE * .5;
const SEGMENTS = 12;

type Ripple = { x: number; z: number; age: number; amp: number; active: boolean };

export class PondWater {
  readonly mesh: Mesh;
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
