import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial } from 'three';

type Axis = [number, number, number];
const faces: [Axis, Axis, Axis][] = [
  [[1,0,0],[0,1,0],[0,0,1]], [[-1,0,0],[0,0,1],[0,1,0]],
  [[0,1,0],[0,0,1],[1,0,0]], [[0,-1,0],[1,0,0],[0,0,1]],
  [[0,0,1],[1,0,0],[0,1,0]], [[0,0,-1],[0,1,0],[1,0,0]],
];
const corners = [[-1,-1],[1,-1],[1,1],[-1,1]];
const material = new MeshLambertMaterial({ vertexColors: true });
const key = (x: number, y: number, z: number) => x + ',' + y + ',' + z;

export class Voxels {
  private cells = new Map<string, [Axis, string]>();

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
    for (let i = x; i < x+w; i++) for (let j = y; j < y+h; j++) for (let k = z; k < z+d; k++) {
      this.cells.set(key(i,j,k), [[i,j,k], color]);
    }
    return this;
  }

  columnTops() {
    const tops=new Map<string,Axis>();
    for(const [[x,y,z]] of this.cells.values()) {
      const column=x+','+z;
      const prev=tops.get(column);
      if(!prev || y>prev[1]) tops.set(column,[x,y,z]);
    }
    return tops;
  }

  merge(other:Voxels) {
    for(const [key,cell] of other.cells) this.cells.set(key,cell);
    return this;
  }

  mesh(unit = 1) {
    const positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
    const color = new Color();
    for (const [point, tint] of this.cells.values()) {
      color.set(tint);
      for (const [n,u,v] of faces) {
        const occupied = (a: number, b: number) => this.cells.has(key(
          point[0]+n[0]+u[0]*a+v[0]*b, point[1]+n[1]+u[1]*a+v[1]*b, point[2]+n[2]+u[2]*a+v[2]*b
        ));
        if (occupied(0,0)) continue;
        const start = positions.length / 3;
        const light = corners.map(([a,b]) => {
          const edgeA = Number(occupied(a,0)), edgeB = Number(occupied(0,b));
          const shade = edgeA && edgeB ? 3 : edgeA + edgeB + Number(occupied(a,b));
          for (let i = 0; i < 3; i++) positions.push((point[i]+(n[i]+u[i]*a+v[i]*b)*0.5)*unit);
          normals.push(...n);
          const brightness = 1 - shade * 0.16;
          colors.push(color.r*brightness, color.g*brightness, color.b*brightness);
          return brightness;
        });
        const order = light[0]+light[2] > light[1]+light[3] ? [0,1,3,1,2,3] : [0,1,2,0,2,3];
        indices.push(...order.map(i => start+i));
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    return new Mesh(geometry, material);
  }
}
