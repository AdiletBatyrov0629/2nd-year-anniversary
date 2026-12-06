import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import type { OrthographicCamera } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Anchor } from './island';
import type { Motion } from './motion';

export function bindGrab(canvas:HTMLCanvasElement,camera:OrthographicCamera, controls:OrbitControls,
  hit:(x:number,y:number)=>Anchor|undefined, movable:(id:Anchor)=>Motion|undefined,
  tap:(id:Anchor)=>void, orbit:()=>void, interact:()=>void,
  drop:(id:Anchor,x:number,z:number)=>boolean) {
  const ray=new Raycaster(), point=new Vector2(), plane=new Plane(new Vector3(0,1,0));
  const offset=new Vector3(), cursor=new Vector3();
  let active: {pointer:number; x:number; y:number; time:number; id?:Anchor; motion?:Motion; held:boolean; timer:number}|undefined;
  function aim(x:number,y:number) {
    const rect=canvas.getBoundingClientRect();
    point.set((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2);
    ray.setFromCamera(point,camera);
    return ray.ray.intersectPlane(plane,cursor);
  }

  function grab() {
    const current=active;
    if(!current?.motion || current.held) return;
    current.held=true;
    const {motion}=current;
    motion.grab();
    plane.constant=-motion.holdAt.y;
    const start=aim(current.x,current.y);
    if(start) offset.subVectors(motion.holdAt,start);
    else offset.set(0,0,0);
  }

  canvas.addEventListener('pointerdown',event=>{
    if(!event.isPrimary || event.button!==0) {
      if(active && !active.motion) active=undefined;
      return;
    }
    interact();
    const id=hit(event.clientX,event.clientY);
    const motion=id?movable(id):undefined;
    active={pointer:event.pointerId,x:event.clientX,y:event.clientY,time:performance.now(),id,motion,held:false,timer:0};
    if(!motion) return;
    controls.enabled=false;
    canvas.setPointerCapture(event.pointerId);
    active.timer=window.setTimeout(grab,150);
    event.stopImmediatePropagation();
  },true);

  canvas.addEventListener('pointermove',event=>{
    const current=active;
    if(!current?.motion || event.pointerId!==current.pointer) return;
    if(!current.held && Math.hypot(event.clientX-current.x,event.clientY-current.y)>=8) grab();
    if(current.held && aim(event.clientX,event.clientY)) current.motion.holdAt.copy(cursor).add(offset);
    event.stopImmediatePropagation();
  },true);

  const end=(event:PointerEvent)=>{
    const current=active;
    if(!current || event.pointerId!==current.pointer) return;
    active=undefined;
    window.clearTimeout(current.timer);
    if(current.motion) {
      event.stopImmediatePropagation();
      controls.enabled=true;
      if(canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      if(current.held) {
        const {x,z}=current.motion.holdAt;
        if(event.type==='pointercancel' || !current.id || !drop(current.id,x,z)) current.motion.release();
        return;
      }
    }
    if(event.type==='pointercancel') return;
    const distance=Math.hypot(event.clientX-current.x,event.clientY-current.y);
    if(distance<8 && performance.now()-current.time<180 && current.id) tap(current.id);
    else if(distance>=8) orbit();
  };
  canvas.addEventListener('pointerup',end,true);
  canvas.addEventListener('pointercancel',end,true);
}
