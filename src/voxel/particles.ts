import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';

type Particle = { at: Vector3; velocity: Vector3; ttl: number; age: number; gravity: number; size: number; color: Color };

export class Particles {
  private readonly pool: Particle[] = Array.from({ length: 160 }, () => ({
    at: new Vector3(), velocity: new Vector3(), ttl: 0, age: 0, gravity: 0, size: 0, color: new Color()
  }));
  readonly mesh = new InstancedMesh(new BoxGeometry(1,1,1), new MeshBasicMaterial(), this.pool.length);
  private readonly dummy = new Object3D();
  private cursor = 0;
  limit = 160;

  constructor() {
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  burst(at: Vector3, tint: string, count = 10, rise = false) {
    for (let i = 0; i < count; i++) {
      const p = this.pool[this.cursor++ % this.limit];
      p.at.copy(at);
      p.velocity.set((Math.random()-.5)*(rise ? .55:3.2), .5+Math.random()*(rise ? .7:2.4), (Math.random()-.5)*(rise ? .55:3.2));
      p.ttl = (rise ? 1.3 : .55) + Math.random()*.65;
      p.age = 0;
      p.gravity = rise ? -.16 : 3.8;
      p.size = .035 + Math.random()*.095;
      p.color.set(tint);
    }
  }

  droplet(x: number, y: number, z: number, vx: number, vy: number, vz: number, tint: string, size = .075, ttl = .92, gravity = 5.6) {
    const p = this.pool[this.cursor++ % this.limit];
    p.at.set(x, y, z);
    p.velocity.set(vx, vy, vz);
    p.age = 0;
    p.ttl = ttl;
    p.gravity = gravity;
    p.size = size;
    p.color.set(tint);
  }

  petal(x:number,y:number,z:number,tint:string) {
    const p=this.pool[this.cursor++%this.limit];
    p.at.set(x,y,z);
    p.velocity.set(.18+Math.random()*.13,-.21,Math.random()*.20-.10);
    p.age=0;p.ttl=3.25;p.gravity=.12;p.size=.073;
    p.color.set(tint);
  }

  update(dt: number) {
    let count = 0;
    for (const p of this.pool) {
      if (p.age >= p.ttl) continue;
      p.age += dt;
      p.velocity.y -= p.gravity*dt;
      p.at.addScaledVector(p.velocity, dt);
      this.dummy.position.copy(p.at);
      this.dummy.rotation.set(p.age*2, p.age*3, 0);
      this.dummy.scale.setScalar(p.size*Math.max(0, 1-p.age/p.ttl));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(count, this.dummy.matrix);
      this.mesh.setColorAt(count++,p.color);
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
