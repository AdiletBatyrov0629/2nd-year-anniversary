import { AdditiveBlending, CanvasTexture, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, PlaneGeometry, Sprite, SpriteMaterial } from 'three';

function radial() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'rgba(255,255,255,1)');
  gradient.addColorStop(.24,'rgba(255,255,255,.48)');
  gradient.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,64,64);
  return new CanvasTexture(canvas);
}
const texture = radial();

export function glow(color: string, scale: number, opacity = .55) {
  const sprite = new Sprite(new SpriteMaterial({map:texture,color,opacity,transparent:true,blending:AdditiveBlending,depthWrite:false}));
  sprite.scale.setScalar(scale);
  return sprite;
}

export function shadows(capacity: number) {
  const plane = new InstancedMesh(new PlaneGeometry(1.75,1.38), new MeshBasicMaterial({
    map: texture, color: '#190e22', transparent:true, opacity:.54, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2
  }), capacity);
  plane.instanceMatrix.setUsage(DynamicDrawUsage);
  plane.count=0;
  plane.frustumCulled=false;
  return plane;
}
