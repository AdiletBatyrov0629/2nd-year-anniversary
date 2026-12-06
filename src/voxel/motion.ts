import { MathUtils, Vector3 } from 'three';
import type { Actor } from './creatures';
import { UNIT, neighbors, type Anchor, type Cell, type IslandMap } from './island';

const { clamp, lerp }=MathUtils;
const TAU=Math.PI*2;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const corners=[[1,1],[-1,1],[1,-1],[-1,-1]] as const;
export const invaders=['chocolate','chocolateB'] as const;
export type Invader=typeof invaders[number];
export const isInvader=(id:Anchor):id is Invader=>id==='chocolate'||id==='chocolateB';
export const movable:Anchor[]=['catA','catB','rice','duck','bird','boss','pinata','octopus','fish',...invaders,'sweet'];
export type MotionEvent='grab'|'land'|'void'|'respawn'|'splash';
type Phase='IDLE'|'MOVE'|'HELD'|'FALLING'|'SWIM';
const floorGap=.01;

export class Motion {
  readonly velocity=new Vector3();
  readonly holdAt=new Vector3();
  private readonly home=new Vector3();
  private cell!:Cell;
  private target!:Cell;
  private previous?:Cell;
  private phase:Phase='IDLE';
  private pace=0;
  private wait=0;
  private squash=0;
  private voidTime=0;
  private respawning=false;
  private kicked=false;
  private facing=0;
  private yaw=0;
  private fishPond=false;
  private swimTime=0;
  private midSplash=false;

  constructor(readonly id:Anchor,readonly actor:Actor,private readonly map:IslandMap,
    private readonly notify:(id:Anchor,event:MotionEvent)=>void) {
    this.place(actor.origin.x,actor.origin.z);
  }

  get held() {return this.phase==='HELD';}
  get swimming() {return this.phase==='SWIM';}
  get airborne() {return this.held||this.phase==='FALLING';}

  private inPond(x:number,z:number) {
    return x>=5.6*UNIT && x<=10.4*UNIT && z>=2.6*UNIT && z<=7.4*UNIT;
  }

  private allowed(x:number,z:number) {
    if(this.fishPond) return x>=6.5*UNIT && x<=9.5*UNIT && z>=3.5*UNIT && z<=6.5*UNIT && this.map.getSurfaceY(x,z)<-.8;
    if(!this.map.isWalkable(x,z)) return false;
    const r=Math.min(this.actor.radius,.40)*.82;
    for(const [dx,dz] of corners) if(!this.map.isWalkable(x+dx*r,z+dz*r)) return false;
    return true;
  }

  private support(x:number,z:number) {
    if(this.fishPond && this.allowed(x,z)) return this.map.getSurfaceY(x,z);
    let y=this.map.getSurfaceY(x,z);
    const r=Math.min(this.actor.radius,.40)*.82;
    for(const [dx,dz] of corners) y=Math.max(y,this.map.getSurfaceY(x+dx*r,z+dz*r));
    return y;
  }

  nearestSafe(x:number,z:number) {
    let cell=this.map.nearest(x,z,this.fishPond), distance=Infinity;
    for(const option of this.fishPond?this.map.pond:this.map.paths) {
      const ox=option.x*UNIT,oz=option.z*UNIT;
      const d=(x-ox)**2+(z-oz)**2;
      if(d<distance && this.allowed(ox,oz)) {cell=option;distance=d;}
    }
    return cell;
  }

  place(x:number,z:number,pond=this.id==='fish') {
    this.fishPond=pond;
    this.home.set(x,0,z);
    this.cell=this.nearestSafe(x,z);
    this.target=this.cell;
    this.previous=undefined;
    this.phase='IDLE';this.wait=.35+Math.random()*.7;
    this.voidTime=0;this.respawning=false;this.kicked=false;this.squash=0;this.swimTime=0;this.midSplash=false;
    const {root,footOffset}=this.actor;
    root.position.set(this.cell.x*UNIT,this.cell.y+footOffset+floorGap,this.cell.z*UNIT);
    root.scale.setScalar(1);
    root.rotation.set(0,this.facing,0);
  }

  grab() {
    const {root}=this.actor;
    this.phase='HELD';this.velocity.set(0,0,0);this.holdAt.copy(root.position);
    this.holdAt.y+=.85;this.yaw=root.rotation.y;
    this.notify(this.id,'grab');
  }

  release() {
    this.phase='FALLING';this.voidTime=0;this.respawning=false;
    this.velocity.clampLength(0,5.2);
  }

  kick() {
    this.release();
    this.kicked=true;
    const {x,z}=this.actor.root.position;
    const angle=Math.atan2(x,z);
    this.velocity.set(Math.sin(angle)*9,3,Math.cos(angle)*9);
  }

  private choose(others:readonly Motion[]) {
    const {root}=this.actor;
    let best=-Infinity;
    let goal:Cell|undefined;
    for(const [dx,dz] of neighbors) {
      const x=this.cell.x+dx,z=this.cell.z+dz, wx=x*UNIT,wz=z*UNIT;
      const cell=this.fishPond ? (this.allowed(wx,wz)?this.map.nearest(wx,wz,true):undefined) : this.map.cell(x,z);
      if(!cell || Math.abs(cell.y-this.cell.y)>UNIT+1e-4 || !this.allowed(wx,wz)) continue;
      if(!this.allowed(lerp(root.position.x,wx,.5),lerp(root.position.z,wz,.5))) continue;
      let score=Math.random()-(cell===this.previous ? .65:0);
      const distance=Math.hypot(wx-this.home.x,wz-this.home.z);
      score-=isInvader(this.id) ? Math.hypot(wx,wz)*1.85 : Math.max(0,distance-.75)*1.55;
      let blocked=false;
      for(const other of others) {
        if(other===this || !other.actor.root.visible || other.airborne) continue;
        const pos=other.actor.root.position;
        if(Math.abs(pos.y-root.position.y)>.65) continue;
        const gap=Math.hypot(wx-pos.x,wz-pos.z),desired=this.actor.radius+other.actor.radius;
        if(gap<desired*.79 && gap<Math.hypot(root.position.x-pos.x,root.position.z-pos.z)-.02) {
          blocked=true;break;
        }
        if(gap<desired) score-=(desired-gap)*4.2;
      }
      if(!blocked && score>best) {best=score;goal=cell;}
    }
    if(!goal) return;
    this.target=goal;
    this.phase='MOVE';this.pace=0;
    this.facing=Math.atan2(goal.x-this.cell.x,goal.z-this.cell.z);
  }

  update(dt:number,t:number,others:readonly Motion[],locked=false,waveOffset=0) {
    const {root,footOffset}=this.actor;
    if(this.phase==='SWIM') {
      this.swimTime-=dt;
      const sq=this.squash>0?Math.sin(Math.min(1,this.squash)*Math.PI/2)*.28:0;
      this.squash=Math.max(0,this.squash-dt*2.7);
      root.scale.set(1+sq,1-sq,1+sq);
      root.position.y=-.58+waveOffset+footOffset*.52+Math.sin(t*5.2)*.03;
      root.rotation.set(Math.cos(t*5.2)*.09,this.facing+Math.sin(t*2.5)*.25,Math.sin(t*7.2)*.18);
      if(this.swimTime<1.3 && !this.midSplash) {
        this.midSplash=true;
        this.notify(this.id,'splash');
      }
      if(this.swimTime<=0) {
        const shore=this.nearestSafe(root.position.x,root.position.z);
        this.phase='FALLING';this.voidTime=0;this.respawning=false;
        this.velocity.set((shore.x*UNIT-root.position.x)*1.45,4.3,(shore.z*UNIT-root.position.z)*1.45);
        this.facing=Math.atan2(this.velocity.x,this.velocity.z);
        this.notify(this.id,'splash');
      }
      return;
    }
    if(this.phase==='HELD') {
      this.velocity.x+=(38*(this.holdAt.x-root.position.x)-12*this.velocity.x)*dt;
      this.velocity.y+=(38*(this.holdAt.y-root.position.y)-12*this.velocity.y)*dt;
      this.velocity.z+=(38*(this.holdAt.z-root.position.z)-12*this.velocity.z)*dt;
      root.position.addScaledVector(this.velocity,dt);
      root.position.y=Math.max(root.position.y,this.support(root.position.x,root.position.z)+footOffset+.38);
      this.yaw+=dt*(reduced ? .55:2.7);
      root.rotation.set(clamp(this.velocity.z*.16,-.6,.6),this.yaw,clamp(-this.velocity.x*.16,-.6,.6));
      root.scale.setScalar(1);
      return;
    }
    if(this.phase==='FALLING') {
      const {x:fromX,y:fromY,z:fromZ}=root.position;
      this.velocity.y-=13*dt;
      root.position.addScaledVector(this.velocity,dt);
      root.rotation.x+=dt*(this.kicked?5:1.8);
      root.rotation.z+=dt*(this.kicked?7:.95);
      if(this.kicked) {
        this.voidTime+=dt;
        if(this.voidTime>.72) root.visible=false;
        return;
      }
      const {x,z}=root.position;
      if(!this.fishPond && this.velocity.y<=0 && this.inPond(x,z) && root.position.y<=-.58+footOffset*.55) {
        this.phase='SWIM';
        this.swimTime=2.4+Math.random()*.65;
        this.midSplash=false;
        this.squash=1.15;
        this.velocity.set(0,0,0);
        root.position.x=clamp(x,6.35*UNIT,9.65*UNIT);
        root.position.z=clamp(z,3.35*UNIT,6.65*UNIT);
        root.position.y=-.58+footOffset*.52;
        this.notify(this.id,'splash');
        return;
      }
      const ground=this.support(x,z)+footOffset+floorGap;
      const fromGround=this.support(fromX,fromZ)+footOffset+floorGap;
      if(Number.isFinite(ground) && ground>fromGround+.03 && fromY<ground && root.position.y<ground) {
        root.position.x=fromX;root.position.z=fromZ;
        this.velocity.x*=-.2;this.velocity.z*=-.2;
        return;
      }
      if(!Number.isFinite(ground) || this.voidTime>0) {
        if(this.voidTime===0) this.notify(this.id,'void');
        this.voidTime+=dt;
        if(this.voidTime>.55) {
          const home=this.nearestSafe(this.home.x,this.home.z);
          root.position.set(home.x*UNIT,home.y+4.35,home.z*UNIT);
          this.velocity.set(0,-1,0);this.voidTime=0;this.respawning=true;
          this.notify(this.id,'respawn');
        }
        return;
      }
      if(this.velocity.y<=0 && (root.position.y<=ground || fromY<ground)) {
        const landing=this.nearestSafe(x,z);
        this.cell=landing;
        this.target=landing;
        this.phase='IDLE';this.wait=.80;
        this.velocity.set(0,0,0);
        this.squash=this.respawning?1.35:1;this.respawning=false;
        root.position.set(landing.x*UNIT,this.support(landing.x*UNIT,landing.z*UNIT)+footOffset+floorGap,landing.z*UNIT);
        root.rotation.set(0,this.facing,0);
        this.notify(this.id,'land');
      }
      return;
    }
    if(this.phase==='IDLE' && !locked) {
      this.wait-=dt;
      if(this.wait<=0) {this.wait=.45+Math.random();this.choose(others);}
    }
    let hop=0;
    if(this.phase==='MOVE') {
      this.pace=Math.min(1,this.pace+dt*(isInvader(this.id)?2.7:2.15));
      const progress=this.pace*this.pace*(3-2*this.pace);
      root.position.x=lerp(this.cell.x,this.target.x,progress)*UNIT;
      root.position.z=lerp(this.cell.z,this.target.z,progress)*UNIT;
      hop=Math.sin(Math.PI*this.pace)*(reduced ? .035:.14);
      if(this.pace>=1) {
        this.previous=this.cell;this.cell=this.target;this.phase='IDLE';
        this.wait=isInvader(this.id) ? .05:.45+Math.random()*1.25;
      }
    }
    const bob=this.id==='octopus' ? .18+.12*Math.sin(t*2.5) :
      this.fishPond ? Math.max(0,Math.sin(t*2.45))*.52 : 0;
    const bounce=this.squash>0?Math.sin(this.squash*TAU)*-.05:0;
    const squeeze=this.squash>0?Math.sin(Math.min(1,this.squash)*Math.PI/2)*.38:0;
    this.squash=Math.max(0,this.squash-dt*2.7);
    const breath=Math.sin(t*3+this.home.x)*.022;
    root.scale.set(1+squeeze-hop*.18,1-squeeze+hop*.35+breath,1+squeeze-hop*.18);
    root.position.y=this.support(root.position.x,root.position.z)+footOffset*root.scale.y+floorGap+hop+bob+Math.max(0,bounce);
    const angle=(this.facing-root.rotation.y+Math.PI*3)%TAU-Math.PI;
    root.rotation.set(0,root.rotation.y+angle*Math.min(1,dt*12),0);
  }
}
