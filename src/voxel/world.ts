import {
  ACESFilmicToneMapping, Color, DirectionalLight, FogExp2, Group, HemisphereLight,
  Mesh, Object3D, OrthographicCamera, PointLight, Raycaster, Scene, Vector2, Vector3, WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { story } from '../content/story';
import { palette as p } from '../config/palette';
import { anchors, buildIsland, type Anchor } from './island';
import { makeActor, type Actor } from './creatures';
import { glow, shadows } from './glow';
import { Particles } from './particles';
import { Voxels } from './mesher';

export const cast = Object.keys(anchors) as Anchor[];
const targetY = -.45;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const groundActors: Anchor[] = ['catA','catB','rice','duck','bird','boss','pinata','chocolate'];
const picnic: Anchor[] = ['rice','octopus','bird','duck','fish','boss'];
const fireTints = [p.ochre,p.gold,'#cf6730'];

export class World {
  readonly renderer = new WebGLRenderer({alpha:true,antialias:devicePixelRatio<1.5,powerPreference:'high-performance'});
  readonly camera = new OrthographicCamera();
  readonly scene = new Scene();
  readonly actors = new Map<Anchor, Actor>();
  readonly particles = new Particles();
  readonly controls: OrbitControls;
  readonly finale = new Group();
  readonly stage = new Group();
  readonly pick = new Raycaster();
  readonly look = new Vector3();
  readonly marker = new Vector3();
  private readonly point = new Vector2();
  private readonly hot = new PointLight(p.gold,24,7,2);
  private readonly lights = [glow(p.gold,2.3,.40),glow(p.gold,1.65,.35),glow(p.gold,1.65,.35)];
  private readonly contacts = shadows(groundActors.length);
  private readonly contact = new Object3D();
  private readonly flames = (() => {
    const voxels = new Voxels();
    fireTints.forEach((color,index)=>{
      const x=(index-1)*2,z=(index%2)*3;
      voxels.box(x-2,0,z-2,5,3,5,color).box(x-1,3,z-1,3,4+index,3,color).box(x,7,z,1,2,1,color);
    });
    const mesh=voxels.mesh(.10);
    mesh.position.y=.42;
    return mesh;
  })();
  private readonly accent = new Color();
  private readonly fitTarget = new Vector3(0,targetY,0);
  private readonly desiredCamera = new Vector3();
  private readonly original = new Vector3(9,7.6,13);
  private readonly effects = new Map<Anchor,number>();

  private steering = false;
  private eyeTargetUntil = 0;
  private lastSpark = 0;
  private badFrames = 0;
  private averageMs = 16.7;
  private low = false;
  private pinchStart: {x:number;y:number} | null = null;
  private kickAt = 0;
  private kickFrom = new Vector3();
  private sleeping = true;
  private luredAt = -1;
  private roamingFrom = 0;
  party = false;
  celebrating = false;
  time = 0;
  focusId?: Anchor;
  idleId?: Anchor;
  onTap?: (id: Anchor) => void;
  onOrbit?: () => void;

  constructor(private readonly mount: HTMLElement) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
    this.renderer.toneMapping=ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.12;
    this.renderer.domElement.tabIndex=-1;
    this.renderer.domElement.setAttribute('aria-hidden','true');
    mount.append(this.renderer.domElement);
    this.scene.fog=new FogExp2(p.dusk,.031);
    this.scene.add(new HemisphereLight('#d5b9fb','#8b626b',2.05));
    const key=new DirectionalLight('#ffe3b9',2.2);
    key.position.set(3,8,5);
    this.scene.add(key, this.stage);
    this.stage.add(buildIsland(),this.particles.mesh,this.finale,this.flames,this.contacts);
    this.hot.position.set(0,1,0);
    this.stage.add(this.hot);
    this.lights[0].position.set(0,.96,0);
    this.lights[1].position.set(-2.28,2.0,-1.9);
    this.lights[2].position.set(2.29,2.0,2.28);
    this.stage.add(...this.lights);

    for (const id of cast) {
      const actor=makeActor(id);

      if (id==='octopus' || id.startsWith('wisp')) {
        const aura=glow(p.mint,id==='octopus'?1.7:1.25,.46);
        aura.position.y=.4;
        actor.root.add(aura);
      }
      actor.root.visible=!['boss','bird','chocolate'].includes(id);
      this.actors.set(id,actor);
      this.stage.add(actor.root);
    }
    this.finale.visible=false;
    this.buildFinaleText();
    this.camera.position.copy(this.original);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);
    this.controls.enableDamping=true;
    this.controls.dampingFactor=.10;
    this.controls.enablePan=false;
    this.controls.minZoom=.8;
    this.controls.maxZoom=2.6;
    this.controls.minPolarAngle=.46;
    this.controls.maxPolarAngle=1.29;
    this.controls.target.copy(this.fitTarget);
    this.controls.update();
    new ResizeObserver(()=>this.resize()).observe(mount);
    this.resize();
    const canvas=this.renderer.domElement;
    canvas.addEventListener('pointerdown',event=>{
      if(!event.isPrimary) { this.pinchStart=null; return; }
      this.steering=false;
      this.pinchStart={x:event.clientX,y:event.clientY};
    });
    canvas.addEventListener('pointercancel',()=>this.pinchStart=null);
    canvas.addEventListener('pointerup',event=>{
      const start=this.pinchStart;
      this.pinchStart=null;
      if(!event.isPrimary || !start) return;
      if(Math.hypot(event.clientX-start.x,event.clientY-start.y)>10) { this.onOrbit?.(); return; }
      this.tap(event.clientX,event.clientY);
    });
  }

  private resize() {
    const width=this.mount.clientWidth || 1, height=this.mount.clientHeight || 1, aspect=width/height;
    const span=Math.max(7.1,5.75/aspect);
    this.camera.left=-span*aspect; this.camera.right=span*aspect;
    this.camera.top=span; this.camera.bottom=-span;
    this.camera.near=.1; this.camera.far=90;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width,height,false);
  }

  private tap(x: number,y: number) {
    const rect=this.renderer.domElement.getBoundingClientRect();
    this.point.set((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1);
    this.pick.setFromCamera(this.point,this.camera);
    const roots=Array.from(this.actors.values(),actor=>actor.root).filter(root=>root.visible);
    const hit=this.pick.intersectObjects(roots,true).find(result=>result.object instanceof Mesh && result.object.geometry.type==='BufferGeometry');
    if (!hit) return;
    let object=hit.object;
    while(object.parent && !object.userData.actor) object=object.parent;
    const id=object.userData.actor as Anchor;
    if (!id) return;
    this.look.copy(hit.point);
    this.eyeTargetUntil=this.time+1.5;
    this.onTap?.(id);
  }

  actor(id: Anchor) { return this.actors.get(id)!; }
  reveal(id: Anchor,show=true) { this.actor(id).root.visible=show; }
  nudge(id: Anchor,tint=p.gold as string) {
    this.effects.set(id,this.time+.53);
    const at=this.actor(id).root.position.clone();
    at.y+=.45;
    this.particles.burst(at,tint);
  }
  wake() { this.sleeping=false; }
  lureOctopus() { if(this.luredAt<0) this.luredAt=this.time; }
  fishUp() { return Math.sin(this.time*2.45) > -.12; }
  capture(id: Anchor) {
    this.nudge(id,p.mint);

    if(!this.celebrating) this.reveal(id,false);
    this.focusId=undefined;
  }

  focus(id: Anchor) {
    this.focusId=id;
    const a=this.actor(id).origin;
    const angle=Math.atan2(a.x,a.z);
    this.desiredCamera.set(Math.sin(angle)*13,7.6,Math.cos(angle)*13);
    this.steering=true;
  }

  spawnChocolate() {
    this.kickAt=0;
    this.roamingFrom=this.time;
    this.reveal('chocolate');
  }

  kickChocolate() {
    const actor=this.actor('chocolate');
    this.kickFrom.copy(actor.root.position);
    this.kickAt=this.time || .001;
    this.nudge('chocolate','#d29772');
  }

  showFinale() {
    this.celebrating=true;
    this.finale.visible=true;
    this.desiredCamera.copy(this.original);
    this.steering=true;
    this.focusId=undefined;
    this.reveal('pinata',false);
    this.reveal('bush',false);
    for (const id of picnic) this.reveal(id);
    this.particles.burst(new Vector3(0,1,0),p.mint,36,true);
  }

  private buildFinaleText() {
    const canvas=document.createElement('canvas');
    canvas.width=96; canvas.height=34;
    const ctx=canvas.getContext('2d')!;
    ctx.font='bold 17px monospace'; ctx.textAlign='center'; ctx.fillText(story.time,48,15);
    ctx.font='bold 13px monospace'; ctx.fillText(story.years,48,31);
    const image=ctx.getImageData(0,0,96,34);
    const v=new Voxels();
    for(let y=0;y<34;y++) for(let x=0;x<96;x++) if(image.data[(y*96+x)*4+3]>135) {
      v.box(x-48,33-y,0,1,1,2,y<17?p.gold:p.mint);
    }
    this.finale.add(v.mesh(.075));
    this.finale.position.set(0,1.35,0);
  }

  project(id: Anchor, lift=.95) {
    const at=this.marker.copy(this.actor(id).root.position);
    at.y+=lift;
    at.project(this.camera);
    return {x:(at.x+1)*50,y:(1-at.y)*50, visible:at.x>-1 && at.x<1 && at.y>-1 && at.y<1};
  }

  update(ms: number) {
    const frame=ms/1000;
    const dt=Math.min(.05,frame);
    this.time+=dt;
    const t=this.time;
    this.averageMs+=(ms-this.averageMs)*.06;
    this.badFrames=this.averageMs>22 ? this.badFrames+dt : 0;
    if(this.badFrames>=2 && !this.low) {
      this.low=true;
      this.renderer.setPixelRatio(1);
      this.particles.limit=65;
    }

    const scale=reduced ? .20:1;
    this.accent.set(this.party?'#ba8cfa':p.gold);
    this.hot.color.copy(this.accent);
    this.hot.intensity=18+Math.sin(t*8.1)*1.6+Math.sin(t*14.4)*1.2;
    this.lights.forEach((light,index)=>{
      light.material.color.set(this.party ? (index===1 ? p.mint : '#a274f4') : p.gold);
      light.material.opacity=.40+Math.sin(t*(this.party?7:3)+index)*.095;
    });
    this.flames.scale.y=.94+Math.sin(t*8)*.12*scale;
    this.flames.rotation.y=Math.sin(t*4)*.13*scale;
    if(t-this.lastSpark > (this.low ? .19:.10)) {
      this.lastSpark=t;
      this.particles.burst(new Vector3(0,1,0),this.party || this.celebrating?p.mint:p.gold,this.low?1:2,true);
      if(Math.random()<.23) this.particles.burst(new Vector3(Math.sin(t*8)*3,-2.5,Math.cos(t*8)*2),p.lilac,1,true);
    }
    if(this.steering) {
      this.camera.position.lerp(this.desiredCamera,1-Math.exp(-5*dt));
      if(this.camera.position.distanceToSquared(this.desiredCamera)<.001) this.steering=false;
    }
    this.controls.update();
    let contactCount=0;
    this.contact.rotation.x=-Math.PI/2;
    for(const [id,actor] of this.actors) {
      const root=actor.root;
      if(!root.visible) continue;
      root.position.copy(actor.origin);
      const index=picnic.indexOf(id);
      if(this.celebrating && index>=0) {
        const angle=index/6*Math.PI*2+.2;
        root.position.set(Math.sin(angle)*1.65,.39+Math.max(0,Math.sin(t*6+index))*.17*scale,Math.cos(angle)*1.62);
      } else if(id==='fish') {
        root.position.y+=Math.max(-.23,Math.sin(t*2.45)*.48)+.03;
        if(Math.sin(t*2.45)<-.85 && Math.random()<dt*3) this.particles.burst(root.position,'#77c8ce',4);
      } else if(id==='rice') {
        const hop=(t*1.4)%3;
        root.position.x+=Math.sin(t*1.14)*.41;
        root.position.z+=Math.cos(t*.83)*.30;
        root.position.y+=Math.max(0,Math.sin(hop*3))*.22*scale;
      } else if(id==='octopus' || id.startsWith('wisp')) {
        root.position.y+=.24+Math.sin(t*2+(id==='wispA'?2:0))*.18*scale;
        root.position.z+=Math.cos(t*1.1)*.12*scale;
        if(id==='octopus' && this.luredAt>=0) root.position.z+=.56*(1-Math.exp(-(t-this.luredAt)*2.3));
      }
      if(id==='chocolate') {
        if(this.kickAt) {
          const elapsed=t-this.kickAt;
          root.position.copy(this.kickFrom).add(new Vector3(elapsed*3.8,elapsed*3-elapsed*6*elapsed,elapsed*.85));
          root.rotation.z=-elapsed*13;
          if(elapsed>.94) this.reveal(id,false);
        } else {
          root.position.lerp(new Vector3(1.0,.39,.7),Math.min((t-this.roamingFrom)/6.4,1));
          root.rotation.z=Math.sin(t*15)*.09;
        }
      } else {
        root.rotation.z=Math.sin(t*(this.party?8:2.4)+actor.origin.x)*(.025+(this.party || this.celebrating ? .052:0))*scale;
        root.rotation.y=id==='catA' ? .27 : id==='catB' ? -.26 : Math.sin(t*1.05)*.11;
      }
      const bounce=Math.max(0,(this.effects.get(id)??0)-t)/.53;
      const idle=this.idleId===id ? Math.max(0,Math.sin(t*3))**8 : 0;
      root.position.y+=(Math.sin(bounce*Math.PI)*.31+idle*.15)*scale;
      root.scale.set(1+bounce*.10,1-bounce*.14,1+bounce*.10);
      if(id==='duck' && this.sleeping) root.rotation.x=.16;
      else root.rotation.x=0;
      if (groundActors.includes(id) && !(id==='chocolate' && this.kickAt)) {
        this.contact.position.set(root.position.x,this.celebrating && index>=0 ? .203 : actor.origin.y-.17,root.position.z);
        this.contact.updateMatrix();
        this.contacts.setMatrixAt(contactCount++,this.contact.matrix);
      }
      actor.gaze?.(this.camera.position,t<this.eyeTargetUntil?this.look:null,t,dt);
    }
    this.contacts.count=contactCount;
    this.contacts.instanceMatrix.needsUpdate=true;
    if(this.celebrating){
      this.finale.rotation.y=Math.atan2(this.camera.position.x,this.camera.position.z);
      this.finale.position.y=1.5+Math.sin(t*2)*.06*scale;
    }
    this.particles.update(dt);
  }
}
