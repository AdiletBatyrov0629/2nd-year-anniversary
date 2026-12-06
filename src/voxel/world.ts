import {
  ACESFilmicToneMapping, AdditiveBlending, BoxGeometry, CanvasTexture, Color, DirectionalLight, FogExp2,
  Group, HemisphereLight, Mesh, MeshBasicMaterial, NearestFilter, Object3D, OrthographicCamera,
  PlaneGeometry, PointLight, Raycaster, Scene, Sprite, SpriteMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { story } from '../content/story';
import { palette as p } from '../config/palette';
import { anchors, buildIsland, lanternCoreWorldPositions, UNIT, type Anchor } from './island';
import { cherry } from './homage';
import { bindGrab } from './grab';
import { Motion, movable, invaders, type Invader, type MotionEvent } from './motion';
import { makeActor, type Actor } from './creatures';
import { glow, shadows } from './glow';
import { Particles } from './particles';
import { Voxels } from './mesher';
import { SkyBackdrop } from './sky';
import { PondWater } from './water';
import { FinaleShow } from './finale';
import { AccessoryRig, WARDROBE_ACTORS, type Outfit, type WardrobeActorId } from './accessories';

export const cast = Object.keys(anchors) as Anchor[];
const targetY = -.45;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const inactive:Anchor[]=['bird',...invaders,'sweet'];
const picnic: Anchor[] = ['rice','octopus','bird','duck','fish','boss'];

function makeSleepTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const ctx = c.getContext('2d')!;
  const rows = [
    '.......',
    '.#####.',
    '....##.',
    '...##..',
    '..##...',
    '.##....',
    '.#####.',
  ];
  ctx.fillStyle = '#1B1626';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '#') ctx.fillRect(x * 2, y * 2, 4, 4);
    }
  });
  ctx.fillStyle = '#F6EFE2';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '#') ctx.fillRect(x * 2 + 1, y * 2 + 1, 2, 2);
    }
  });
  const tex = new CanvasTexture(c);
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function makeNoteTexture(bitmap: readonly string[]) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(27, 22, 38, 0.72)';
  bitmap.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '#') ctx.fillRect(x * 2, y * 2, 4, 4);
    }
  });
  ctx.fillStyle = '#FFFFFF';
  bitmap.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '#') ctx.fillRect(x * 2 + 1, y * 2 + 1, 2, 2);
    }
  });
  const tex = new CanvasTexture(c);
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

const noteSingle = [
  '...##..',
  '...###.',
  '...#.#.',
  '...#...',
  '.###...',
  '####...',
  '.##....',
];
const noteDouble = [
  '..#####',
  '..#...#',
  '..#####',
  '..#...#',
  '.##..##',
  '###.###',
  '.#...#.',
];
const noteColors = ['#F6A8C8', '#A9E8D6', '#F4C878', '#C8B0F0'];

function makePixelRingTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 24;
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const d = Math.hypot(x - 11.5, y - 11.5);
      if (d >= 8.5 && d <= 10.8) {
        ctx.fillStyle = d >= 9.2 && d <= 10.1 ? '#FFFFFF' : 'rgba(184, 247, 228, 0.55)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new CanvasTexture(c);
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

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
  readonly marker = new Vector3();
  private readonly point = new Vector2();
  private readonly hot = new PointLight(p.gold,24,7,2);
  private readonly lights = [glow(p.gold,2.3,.40),glow(p.gold,1.65,.35),glow(p.gold,1.65,.35)];
  private readonly contacts = shadows(movable.length);
  private readonly sky = new SkyBackdrop();
  private readonly pond = new PondWater();
  private readonly finaleShow = new FinaleShow();
  private readonly terrain=buildIsland();
  readonly map=this.terrain.map;
  private readonly motions=new Map<Anchor,Motion>();
  private readonly walkers:Motion[]=[];
  private readonly pickables:Group[]=[];
  private readonly spark=new Vector3();
  private readonly dropVel=new Vector3();
  private readonly campfireHit = new Mesh(new BoxGeometry(1.15, 1.15, 1.15), new MeshBasicMaterial({ visible: false }));
  private campfireCharge = 0;
  private campfireHop = 0;
  private campfireCooldown = 0;
  private nextPetal=0;
  private chestOpened=false;
  private readonly residents=new Set<Anchor>();
  private readonly contact = new Object3D();
  private readonly flames = (() => {
    const group = new Group();
    group.position.set(0, .38, 0);
    const s = .062;
    // Sculpted 3-tongue lively campfire flame (central bright spire + 2 licking side tongues)
    const baseV = new Voxels();
    baseV.box(-2, 0, -2, 5, 2, 5, '#E84A1A')
      .box(-3, 0, 0, 1, 2, 1, '#F26B1D').box(3, 0, -1, 1, 2, 1, '#F26B1D')
      .box(0, 0, -3, 1, 2, 1, '#F26B1D').box(-1, 0, 3, 1, 2, 1, '#F26B1D')
      .box(-2, 2, -2, 5, 2, 5, '#F57F20');
    const midV = new Voxels();
    midV.box(-2, 3, -1, 4, 2, 3, '#FFA329')
      .box(-1, 5, -1, 3, 2, 3, '#FFC03D')
      .box(-3, 2, 1, 2, 3, 2, '#F78A22')
      .box(2, 2, -2, 2, 3, 2, '#F78A22');
    const tipV = new Voxels();
    tipV.box(-1, 6, 0, 2, 2, 2, '#FFE278')
      .box(0, 8, 0, 1, 2, 1, '#FFF6C2')
      .box(-2, 5, 1, 1, 2, 1, '#FFD666')
      .box(2, 5, -1, 1, 2, 1, '#FFD666');
    const base = new Mesh(baseV.mesh(s).geometry, new MeshBasicMaterial({ vertexColors: true }));
    const mid = new Mesh(midV.mesh(s).geometry, new MeshBasicMaterial({ vertexColors: true }));
    const tip = new Mesh(tipV.mesh(s).geometry, new MeshBasicMaterial({ vertexColors: true }));
    group.add(base, mid, tip);
    return { group, base, mid, tip };
  })();
  private readonly sleepTex = makeSleepTexture();
  private readonly sleepSprites = Array.from({ length: 3 }, () => {
    const sp = new Sprite(new SpriteMaterial({ map: this.sleepTex, transparent: true, opacity: 0, depthWrite: false }));
    sp.visible = false;
    return sp;
  });
  private readonly wispAuras = new Map<'wispA' | 'wispB', Sprite>();
  private readonly wispLit = new Set<'wispA' | 'wispB'>();
  private readonly wispPulses = new Map<'wispA' | 'wispB', number>();
  private readonly ringTex = makePixelRingTexture();
  private readonly wispRings = Array.from({ length: 2 }, () => {
    const mat = new MeshBasicMaterial({
      map: this.ringTex, color: '#9EF5DC', transparent: true, opacity: 0,
      blending: AdditiveBlending, depthWrite: false,
    });
    const m = new Mesh(new PlaneGeometry(1, 1), mat);
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    return { mesh: m, mat, age: -1 };
  });
  private ringCursor = 0;
  private readonly arcOrbs = (() => {
    const geo = new BoxGeometry(.095, .095, .095);
    return Array.from({ length: 8 }, () => {
      const mat = new MeshBasicMaterial({ color: '#B8F7E4', transparent: true, opacity: .95 });
      const mesh = new Mesh(geo, mat);
      mesh.visible = false;
      return {
        mesh, mat,
        start: new Vector3(), end: new Vector3(),
        age: 0, delay: 0, duration: .65, active: false, lead: false, trailTimer: 0,
      };
    });
  })();
  private arcCursor = 0;
  private readonly noteTextures = [makeNoteTexture(noteSingle), makeNoteTexture(noteDouble)];
  private readonly notePool = Array.from({ length: 20 }, (_, i) => {
    const sp = new Sprite(new SpriteMaterial({
      map: this.noteTextures[i % 2],
      color: noteColors[i % noteColors.length],
      transparent: true, opacity: 0, depthWrite: false,
    }));
    sp.visible = false;
    return { sp, bx: 0, by: 0, bz: 0, age: 0, ttl: 0, phase: i * 1.3 };
  });
  private noteCursor = 0;
  private nextNote = 0;
  private danceMix = 0;
  private readonly accent = new Color();
  private readonly shadowFade=new Color();
  private readonly fitTarget = new Vector3(0,targetY,0);
  private readonly desiredCamera = new Vector3();
  private readonly desiredTarget = new Vector3(0, targetY, 0);
  private readonly original = new Vector3(9,7.6,13);
  private readonly effects = new Map<Anchor,number>();
  private readonly rigs = new Map<WardrobeActorId, AccessoryRig>();
  private wardrobeActor?: WardrobeActorId;
  private desiredZoom = 1;
  private zoomActive = false;

  private steering = false;
  private lastSpark = 0;
  private lastMist = 0;
  private lastDrop = 0;
  private badFrames = 0;
  private averageMs = 16.7;
  private low = false;
  private sleeping = true;
  private fishWasUp = false;
  private shakeTime = 0;
  private shakeDuration = 0;
  private shakeStrength = 0;
  private readonly shakeOffset = new Vector3();

  party = false;
  celebrating = false;
  time = 0;
  focusId?: Anchor;
  idleId?: Anchor;
  onTap?: (id: Anchor) => void;
  onOrbit?: () => void;
  onInteract?:()=>void;
  onMotion?:(id:Anchor,event:MotionEvent)=>void;
  onDrop?:(id:Anchor,x:number,z:number)=>boolean;
  canGrab?:()=>boolean;
  onFinaleSound?:(kind:'tap'|'catch'|'kick'|'alert'|'land'|'party'|'tnt'|'firework'|'eat'|'burp')=>void;
  onWaterTap?: () => void;
  onMelonBite?: (kind: 'eat' | 'burp' | 'regrown') => void;
  onHoldChange?: (id: Anchor, holding: boolean) => void;
  onCloudPop?: () => void;
  onMoonTap?: (phase: number) => void;
  onCampfireTap?: () => void;
  get isFinalePlaying() { return this.finaleShow.playing; }

  constructor(private readonly mount: HTMLElement) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
    this.renderer.toneMapping=ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.06;
    this.renderer.domElement.tabIndex=-1;
    this.renderer.domElement.setAttribute('role','img');
    this.renderer.domElement.setAttribute('aria-label',story.title);
    mount.append(this.renderer.domElement);
    this.scene.fog=new FogExp2('#6F4A78',.008);
    this.scene.add(new HemisphereLight('#F8E2DF','#4D3660',2.05));
    const key=new DirectionalLight('#FFE4C4',1.92);
    key.position.set(4,9,6);
    this.scene.add(key, this.sky.group, this.stage);
    this.campfireHit.position.set(0, .62, 0);
    this.stage.add(
      this.terrain.island, this.pond.mesh, this.pond.waterfallGroup, this.campfireHit, this.particles.mesh, this.finale, this.finaleShow.group,
      this.flames.group, this.contacts, ...this.sleepSprites,
      ...this.wispRings.map(r => r.mesh), ...this.arcOrbs.map(o => o.mesh),
      ...this.notePool.map(n => n.sp)
    );
    this.hot.position.set(0,1,0);
    this.stage.add(this.hot);
    this.lights[0].position.set(0,.96,0);
    this.lights[1].position.copy(lanternCoreWorldPositions[0]);
    this.lights[2].position.copy(lanternCoreWorldPositions[1]);
    this.stage.add(...this.lights);

    for (const id of cast) {
      const actor=makeActor(id);

      if (id==='octopus' || id.startsWith('wisp')) {
        const aura=glow(p.mint,id==='octopus'?1.7:1.25,.46);
        aura.position.y=.4;
        actor.root.add(aura);
        if (id==='wispA' || id==='wispB') this.wispAuras.set(id, aura);
      }
      actor.root.visible=!inactive.includes(id);
      if ((WARDROBE_ACTORS as readonly string[]).includes(id)) {
        const wid = id as WardrobeActorId;
        const rig = new AccessoryRig(wid);
        actor.root.add(rig.group);
        this.rigs.set(wid, rig);
      }
      this.actors.set(id,actor);
      this.stage.add(actor.root);
      this.pickables.push(actor.root);
      if(movable.includes(id)) {
        const motion=new Motion(id,actor,this.map,(id,event)=>this.motionEffect(id,event));
        this.motions.set(id,motion);
        this.walkers.push(motion);
      }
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
    this.pond.onSurge = () => {
      const burstCount = this.low ? 4 : 8;
      for (let i = 0; i < burstCount; i++) {
        this.pond.crestDropOrigin(this.spark, this.dropVel);
        this.particles.droplet(
          this.spark.x, this.spark.y, this.spark.z,
          this.dropVel.x * 1.35, .15 + Math.random() * .22, this.dropVel.z * 1.35,
          Math.random() < .5 ? '#C8FAF2' : '#6ED4CE', .058 + Math.random() * .042, .95, 5.8
        );
      }
    };
    this.sky.onCloudPop = pos => {
      this.particles.burst(pos, '#F6DFDC', this.low ? 6 : 10, false);
      this.particles.burst(pos, '#F0CFD2', this.low ? 3 : 4, true);
      this.onCloudPop?.();
    };
    this.sky.onCloudRespawn = pos => {
      this.particles.burst(pos, p.gold, this.low ? 4 : 7, true);
    };
    bindGrab(this.renderer.domElement,this.camera,this.controls,(x,y)=>this.pickActor(x,y),
      id=>this.canGrab?.()?this.motions.get(id):undefined,id=>this.onTap?.(id),
      ()=>this.onOrbit?.(),()=>{this.steering=false;this.onInteract?.();},
      (id,x,z)=>this.onDrop?.(id,x,z)??false,
      (id,holding)=>this.onHoldChange?.(id,holding));
    let waterTapX=0, waterTapY=0, waterTapT=0;
    this.renderer.domElement.addEventListener('pointerdown',e=>{
      if(!e.isPrimary || e.button!==0) return;
      waterTapX=e.clientX; waterTapY=e.clientY; waterTapT=performance.now();
    },{passive:true});
    this.renderer.domElement.addEventListener('pointerup',e=>{
      if(!e.isPrimary || performance.now()-waterTapT>240) return;
      if(Math.hypot(e.clientX-waterTapX,e.clientY-waterTapY)>=8) return;
      if(this.pickActor(e.clientX,e.clientY)) return;
      const rect=this.renderer.domElement.getBoundingClientRect();
      this.point.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
      this.pick.setFromCamera(this.point,this.camera);
      // 0) Campfire interactive replay trigger (5 taps after first finale)
      if(this.pick.intersectObject(this.campfireHit,false).length) {
        this.onCampfireTap?.();
        return;
      }
      // 1) Edible watermelon tap
      const melonHits=this.pick.intersectObject(this.terrain.melon.hitMesh,false);
      if(melonHits.length) {
        const res=this.terrain.melon.bite();
        if(res==='eat' || res==='burp') {
          const mp=this.terrain.melon.worldPos;
          this.spark.set(mp.x,mp.y+.24,mp.z);
          this.particles.burst(this.spark,'#E35263',this.low?3:5,false);
          this.particles.burst(this.spark,'#56882E',this.low?2:3,false);
          this.onMelonBite?.(res);
        }
        return;
      }
      // 2) Pond or Waterfall tap
      const waterHits=this.pick.intersectObjects([this.pond.mesh,this.pond.waterfallHitMesh],false);
      if(waterHits.length) {
        const pt=waterHits[0].point;
        if(waterHits[0].object===this.pond.mesh) {
          this.splashPond(pt.x,pt.z,1.0);
        } else {
          this.pond.surge = Math.min(1.25, this.pond.surge + .8);
          this.pond.onSurge?.();
          this.spark.copy(pt);
          this.particles.burst(this.spark,'#C8FAF2',this.low?5:8,false);
        }
        this.onWaterTap?.();
        return;
      }
      // 3) Interactive 5-phase Moon tap
      if(this.pick.intersectObject(this.sky.moonHitMesh,false).length) {
        const phase=this.sky.cycleMoonPhase();
        const tint=phase===4 ? '#F6B8DC' : '#FFE89A';
        this.particles.burst(this.sky.moonWorldPos,tint,this.low?7:13,true);
        this.onMoonTap?.(phase);
        return;
      }
      // 4) Poppable sky clouds tap
      const cloudHits=this.pick.intersectObjects(this.sky.cloudHits,false);
      if(cloudHits.length) {
        const idx=cloudHits[0].object.userData.cloudIndex as number;
        this.sky.popCloud(idx);
      }
    },{passive:true});
  }

  splashPond(wx:number,wz:number,amp=1) {
    if(!this.pond.splash(wx,wz,amp)) return;
    this.spark.set(wx,-.52,wz);
    this.particles.burst(this.spark,'#AEECE5',this.low?4:7,false);
  }

  private resize() {
    const width=this.mount.clientWidth || 1, height=this.mount.clientHeight || 1, aspect=width/height;
    const span=Math.max(7.1,5.75/aspect);
    this.camera.left=-span*aspect; this.camera.right=span*aspect;
    this.camera.top=span; this.camera.bottom=-span;
    this.camera.near=.1; this.camera.far=120;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width,height,false);
  }

  private pickActor(x: number,y: number) {
    const rect=this.renderer.domElement.getBoundingClientRect();
    this.point.set((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1);
    this.pick.setFromCamera(this.point,this.camera);
    const hits=this.pick.intersectObjects(this.pickables,true);
    for(const hit of hits) {
      if(!(hit.object instanceof Mesh) || hit.object.geometry.type!=='BufferGeometry') continue;
      let object:Object3D=hit.object;
      while(object.parent && !object.userData.actor) object=object.parent;
      const id=object.userData.actor as Anchor|undefined;
      if(id && object.visible) return id;
    }
  }

  actor(id: Anchor) { return this.actors.get(id)!; }
  held(id:Anchor) {return this.motions.get(id)?.held??false;}
  get chestOpen() { return this.chestOpened; }
  setChestOpen(open: boolean) { this.chestOpened = open; }
  private motionEffect(id:Anchor,event:MotionEvent) {
    const actor=this.actor(id);
    if(event==='splash') {
      this.splashPond(actor.root.position.x,actor.root.position.z,1.25);
    } else if(event==='land' || event==='respawn') {
      this.spark.copy(actor.root.position);
      this.spark.y+=event==='respawn' ? .18:.04;
      this.particles.burst(this.spark,event==='respawn'?p.mint:'#C7AB91',event==='respawn'?8:13);
      if(event==='land' && this.pond.contains(actor.root.position.x,actor.root.position.z)) {
        this.splashPond(actor.root.position.x,actor.root.position.z,1.15);
      }
    }
    this.onMotion?.(id,event);
  }
  reveal(id: Anchor,show=true) { this.actor(id).root.visible=show; }
  nudge(id: Anchor,tint=p.gold as string) {
    this.effects.set(id,this.time+.53);
    const at=this.actor(id).root.position.clone();
    at.y+=.45;
    this.particles.burst(at,tint);
  }

  flashWisp(id: 'wispA' | 'wispB') {
    this.wispLit.add(id);
    this.wispPulses.set(id, 0);
    this.effects.set(id, this.time + .53);
    const wp = this.actor(id).root.position;
    this.spark.set(wp.x, wp.y + .42, wp.z);
    this.particles.burst(this.spark, '#9EF5DC', 14, false);
    this.particles.burst(this.spark, '#FFE29A', 6, true);

    const ring = this.wispRings[this.ringCursor++ % this.wispRings.length];
    ring.age = 0;
    ring.mesh.position.set(wp.x, wp.y + .22, wp.z);
    ring.mesh.scale.setScalar(.3);
    ring.mat.opacity = .95;
    ring.mesh.visible = true;

    const octo = this.actor('octopus').root.position;
    for (let i = 0; i < 4; i++) {
      const orb = this.arcOrbs[this.arcCursor++ % this.arcOrbs.length];
      orb.start.set(wp.x, wp.y + .44, wp.z);
      orb.end.set(octo.x, octo.y + .45, octo.z);
      orb.age = 0;
      orb.delay = i * .065;
      orb.duration = .64;
      orb.active = true;
      orb.lead = i === 0;
      orb.trailTimer = 0;
      orb.mesh.visible = false;
      orb.mat.color.set(i % 2 === 0 ? '#9EF5DC' : '#F4CC84');
    }
  }
  wake() { this.sleeping=false; }
  lureOctopus() {this.motions.get('octopus')!.place(3.04,-.58);}
  fishUp() { return Math.sin(this.time*2.45) > -.12; }
  capture(id: Anchor) {
    this.nudge(id,p.mint);

    this.setPicnicSpot(id);
    this.reveal(id);
    this.focusId=undefined;
  }

  focus(id: Anchor) {
    this.focusId=id;
    const a=this.actor(id).root.position;
    const angle=Math.atan2(a.x,a.z);
    this.desiredCamera.set(Math.sin(angle)*13,7.6,Math.cos(angle)*13);
    this.steering=true;
  }

  applyOutfit(id: WardrobeActorId, outfit: Outfit) {
    this.rigs.get(id)?.apply(outfit);
  }

  setWardrobeFocus(id?: WardrobeActorId) {
    this.wardrobeActor = id;
    if (id) {
      const a = this.actor(id).root.position;
      this.desiredTarget.set(a.x, a.y - .38, a.z);
      const angle = Math.atan2(a.x || .6, a.z || 1);
      this.desiredCamera.set(a.x + Math.sin(angle) * 7.5, a.y + 4.4, a.z + Math.cos(angle) * 7.5);
      this.desiredZoom = 1.85;
      this.zoomActive = true;
      this.steering = true;
    } else {
      this.desiredTarget.copy(this.fitTarget);
      this.desiredCamera.copy(this.original);
      this.desiredZoom = 1;
      this.zoomActive = true;
      this.steering = true;
    }
  }

  spawnChocolate(id:Invader,awayFrom?:Invader) {
    const edge=this.map.edge;
    let cell=edge[Math.floor(Math.random()*edge.length)];
    if(awayFrom) {
      const other=this.actor(awayFrom).root.position;
      for(let tries=0;tries<12 && (cell.x*UNIT*other.x+cell.z*UNIT*other.z)>0;tries++) {
        cell=edge[Math.floor(Math.random()*edge.length)];
      }
    }
    this.motions.get(id)!.place(cell.x*UNIT,cell.z*UNIT);
    this.reveal(id);
  }

  kickChocolate(id:Invader) {
    this.motions.get(id)!.kick();
    this.nudge(id,'#C69276');
  }

  spareChocolate() {
    this.motions.get('sweet')!.place(1.42,-.75);
    this.reveal('sweet');this.nudge('sweet','#D99FAD');
  }

  private setPicnicSpot(id:Anchor) {
    this.residents.add(id);
    const index=picnic.indexOf(id), angle=index/6*Math.PI*2+.25;
    const x=Math.sin(angle)*1.68,z=Math.cos(angle)*1.68;
    const guest=this.motions.get(id)!;
    let best=Infinity, nextX=x, nextZ=z;
    for(const cell of this.map.paths) {
      const wx=cell.x*UNIT,wz=cell.z*UNIT;
      const ring=Math.hypot(wx,wz);
      if(ring<1.1 || ring>2.10) continue;
      let cost=(wx-x)**2+(wz-z)**2;
      for(const walker of this.walkers) {
        if(walker===guest || !walker.actor.root.visible || walker.airborne) continue;
        const {x:ox,z:oz}=walker.actor.root.position;
        const gap=Math.hypot(ox-wx,oz-wz);
        cost+=Math.max(0,guest.actor.radius+walker.actor.radius+.21-gap)*4;
      }
      if(cost<best) {best=cost;nextX=wx;nextZ=wz;}
    }
    guest.place(nextX,nextZ,false);
  }

  shake(intensity=.17,duration=.22) {
    if(reduced) return;
    this.shakeStrength=intensity;
    this.shakeDuration=duration;
    this.shakeTime=duration;
  }

  celebrateHop() {
    for(const id of picnic) {
      if(this.actor(id).root.visible) this.effects.set(id,this.time+.53);
    }
  }

  pulseCampfire(charge: number, peak = false) {
    this.campfireCharge = peak ? 0 : charge;
    this.campfireHop = 1;
    this.campfireCooldown = peak ? 0 : 6.0;
    this.spark.set(0, .95, 0);
    this.particles.burst(this.spark, p.gold, peak ? 24 : 8 + charge * 3, true);
    this.particles.burst(this.spark, '#F68CB8', peak ? 14 : 2 + charge, true);
  }

  replayFinale() {
    if (this.finaleShow.playing) return;
    this.celebrating = true;
    this.desiredCamera.copy(this.original);
    this.steering = true;
    this.particles.burst(new Vector3(0, 1, 0), p.mint, 24, true);
    this.finaleShow.start({
      onRocket: () => this.onFinaleSound?.('firework'),
      onBurst: () => this.onFinaleSound?.('firework'),
      onFuse: () => this.onFinaleSound?.('alert'),
      onBoom: () => {
        this.onFinaleSound?.('tnt');
        this.shake(.17, .22);
        this.celebrateHop();
      },
      onHeartMeet: () => this.onFinaleSound?.('party'),
      onDissolve: () => this.onFinaleSound?.('catch'),
      onComplete: () => { },
    });
  }

  showFinale(onComplete?:()=>void) {
    this.celebrating=true;
    this.finale.visible=false;
    this.desiredCamera.copy(this.original);
    this.steering=true;
    this.focusId=undefined;
    this.reveal('bush',false);
    for (const id of picnic) {if(!this.residents.has(id)) this.setPicnicSpot(id);this.reveal(id);}
    this.particles.burst(new Vector3(0,1,0),p.mint,28,true);
    this.finaleShow.start({
      onRocket:()=>this.onFinaleSound?.('firework'),
      onBurst:()=>this.onFinaleSound?.('firework'),
      onFuse:()=>this.onFinaleSound?.('alert'),
      onBoom:()=>{
        this.onFinaleSound?.('tnt');
        this.shake(.17,.22);
        this.celebrateHop();
      },
      onHeartMeet:()=>this.onFinaleSound?.('party'),
      onDissolve:()=>this.onFinaleSound?.('catch'),
      onComplete:()=>onComplete?.(),
    });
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
    this.sky.update(dt,t);
    this.pond.update(dt,t);
    if(this.terrain.melon.update(dt,t)) {
      const mp=this.terrain.melon.worldPos;
      this.spark.set(mp.x,mp.y+.28,mp.z);
      this.particles.burst(this.spark,p.gold,this.low?5:10,true);
      this.onMelonBite?.('regrown');
    }
    if(t-this.lastDrop>(this.low?.14:.075)) {
      this.lastDrop=t;
      this.pond.crestDropOrigin(this.spark, this.dropVel);
      this.particles.droplet(
        this.spark.x, this.spark.y, this.spark.z,
        this.dropVel.x, this.dropVel.y, this.dropVel.z,
        Math.random() < .55 ? '#B9EEE7' : '#65CAC4', .052 + Math.random() * .038, .92, 5.6
      );
    }
    if(t-this.lastMist>(this.low?.52:.26)) {
      this.lastMist=t;
      this.particles.burst(this.pond.bottomMistOrigin(this.spark),'#D4FBF4',1,true);
    }
    this.averageMs+=(ms-this.averageMs)*.06;
    this.badFrames=this.averageMs>22 ? this.badFrames+dt : 0;
    if(this.badFrames>=2 && !this.low) {
      this.low=true;
      this.renderer.setPixelRatio(1);
      this.particles.limit=65;
    }

    const scale=reduced ? .20:1;
    this.accent.set(this.party?'#C6AFD5':p.gold);
    this.hot.color.copy(this.accent);
    if (this.campfireCooldown > 0) {
      this.campfireCooldown = Math.max(0, this.campfireCooldown - dt);
      if (this.campfireCooldown === 0) this.campfireCharge = 0;
    }
    if (this.campfireHop > 0) this.campfireHop = Math.max(0, this.campfireHop - dt * 3.2);
    const chargeBoost = 1 + this.campfireCharge * .14 + Math.sin(this.campfireHop * Math.PI) * .36;
    this.hot.intensity = (15 + this.campfireCharge * 3.2 + Math.sin(this.campfireHop * Math.PI) * 9) + Math.sin(t*8.1)*1.6+Math.sin(t*14.4)*1.2;
    this.lights.forEach((light,index)=>{
      light.material.color.set(this.party ? (index===1 ? p.mint : '#BA9EC7') : p.gold);
      light.material.opacity=.40+Math.sin(t*(this.party?7:3)+index)*.095;
    });
    this.flames.group.scale.set((1 + Math.sin(t * 6.5) * .04 * scale) * (1 + this.campfireCharge * .06), (.95 + Math.sin(t * 9.2) * .11 * scale) * chargeBoost, (1 + Math.cos(t * 5.8) * .04 * scale) * (1 + this.campfireCharge * .06));
    this.flames.mid.scale.y = .95 + Math.sin(t * 11.4 + 1) * .12 * scale;
    this.flames.tip.position.set(Math.sin(t * 7.5) * .025 * scale, Math.sin(t * 13) * .025 * scale, Math.cos(t * 6.4) * .025 * scale);
    this.flames.tip.scale.y = .9 + Math.sin(t * 14.5) * .20 * scale;

    const duckActor = this.actors.get('duck');
    const showSleep = this.sleeping && !this.celebrating && !!duckActor?.root.visible;
    for (let i = 0; i < this.sleepSprites.length; i++) {
      const sp = this.sleepSprites[i];
      if (!showSleep || !duckActor) { sp.visible = false; continue; }
      sp.visible = true;
      const phase = (t * .52 + i / this.sleepSprites.length) % 1;
      const dp = duckActor.root.position;
      sp.position.set(dp.x + Math.sin(t * 2.1 + i * 2) * .12 * scale, dp.y + .95 + phase * .78, dp.z + .12);
      sp.scale.setScalar(.22 + phase * .17);
      sp.material.opacity = Math.sin(phase * Math.PI) * .95;
    }
    if(t-this.lastSpark > (this.low ? .19:.10)) {
      this.lastSpark=t;
      this.particles.burst(this.spark.set(0,1,0),this.party || this.celebrating?p.mint:p.gold,this.low?1:2,true);
      if(Math.random()<.23) this.particles.burst(this.spark.set(Math.sin(t*8)*3,-2.5,Math.cos(t*8)*2),p.lilac,1,true);
    }
    if(this.shakeOffset.lengthSq()>0) {
      this.camera.position.sub(this.shakeOffset);
      this.shakeOffset.set(0,0,0);
    }
    if(this.wardrobeActor) {
      const wa = this.actor(this.wardrobeActor).root.position;
      this.desiredTarget.set(wa.x, wa.y - .38, wa.z);
    }
    if(this.steering || this.zoomActive) {
      const k = 1 - Math.exp(-5.5 * dt);
      if (this.steering) {
        this.camera.position.lerp(this.desiredCamera, k);
        if (this.camera.position.distanceToSquared(this.desiredCamera) < .002) this.steering = false;
      }
      if (this.zoomActive) {
        this.controls.target.lerp(this.desiredTarget, k);
        this.camera.zoom += (this.desiredZoom - this.camera.zoom) * k;
        this.camera.updateProjectionMatrix();
        if (!this.wardrobeActor && Math.abs(this.camera.zoom - this.desiredZoom) < .008 && this.controls.target.distanceToSquared(this.desiredTarget) < .002) {
          this.camera.zoom = this.desiredZoom;
          this.camera.updateProjectionMatrix();
          this.controls.target.copy(this.desiredTarget);
          this.zoomActive = false;
        }
      }
    }
    this.controls.update();
    if(this.shakeTime>0) {
      this.shakeTime=Math.max(0,this.shakeTime-dt);
      const decay=this.shakeDuration>0 ? this.shakeTime/this.shakeDuration : 0;
      const mag=this.shakeStrength*decay;
      this.shakeOffset.set((Math.random()-.5)*2*mag,(Math.random()-.5)*2*mag,0);
      this.camera.position.add(this.shakeOffset);
    }
    if(t>=this.nextPetal) {
      this.nextPetal=t+1+Math.random()*1.65;
      this.particles.petal(cherry.x*UNIT+(Math.random()-.5)*1.8,2+Math.random()*.6,cherry.z*UNIT+Math.random()*.65,'#E9ACC5');
    }

    let contactCount=0;
    this.danceMix += ((this.party ? 1 : 0) - this.danceMix) * Math.min(1, dt * 5.5);
    this.contact.rotation.x=-Math.PI/2;
    for(const [id,actor] of this.actors) {
      const root=actor.root;
      if(!root.visible) continue;
      const motion=this.motions.get(id);
      if(motion) {
        const wave=motion.swimming ? this.pond.heightAt(root.position.x,root.position.z,t) : 0;
        motion.update(dt,t,this.walkers,(id==='duck'&&this.sleeping) || id===this.wardrobeActor,wave);
        const rig = this.rigs.get(id as WardrobeActorId);
        if (rig) {
          rig.update(t, root.position, this.low, (aura, at) => {
            if (aura === 'petals') {
              this.particles.petal(at.x + (Math.random() - .5) * .6, at.y + 1.05, at.z + (Math.random() - .5) * .6, '#F3AFCB');
            } else if (aura === 'notes') {
              const note = this.notePool[this.noteCursor++ % this.notePool.length];
              note.bx = at.x + (Math.random() - .5) * .5;
              note.by = at.y + .95;
              note.bz = at.z + (Math.random() - .5) * .5;
              note.age = 0; note.ttl = 1.45;
              note.sp.visible = true;
            } else {
              const tint = aura === 'wisps' ? '#9EF5DC' : aura === 'hearts' ? (Math.random() < .5 ? '#F68CB8' : '#FFD1E4') : '#FFE68A';
              this.spark.set(at.x + (Math.random() - .5) * .65, at.y + .55 + Math.random() * .55, at.z + (Math.random() - .5) * .65);
              this.particles.burst(this.spark, tint, 1, true);
            }
          });
        }
        if(this.danceMix>.01 && !motion.airborne && !motion.swimming) {
          const beat=t*9.2+(id.charCodeAt(0)%3)*.12;
          const bounceBeat=Math.abs(Math.sin(beat));
          root.rotation.z=Math.sin(beat)*.22*this.danceMix*scale;
          root.rotation.y+=Math.cos(beat)*.11*this.danceMix*scale;
          root.position.y+=bounceBeat*.14*this.danceMix*scale;
          const sq=(bounceBeat-.5)*.18*this.danceMix*scale;
          root.scale.x*=1-sq;
          root.scale.y*=1+sq;
          root.scale.z*=1-sq;
        }
        if(id==='fish' && !this.residents.has('fish') && !motion.airborne && !motion.swimming) {
          const up=this.fishUp();
          if(up!==this.fishWasUp) {
            this.fishWasUp=up;
            this.splashPond(root.position.x,root.position.z,.85);
          }
          root.position.y+=this.pond.heightAt(root.position.x,root.position.z,t)*.95;
        }
        const ground=this.map.getSurfaceY(root.position.x,root.position.z);
        if(!motion.swimming && Number.isFinite(ground)) {
          const lift=Math.max(0,root.position.y-actor.footOffset-ground);
          const shadowScale=Math.max(.24,1-lift*.55);
          this.contact.position.set(root.position.x,ground+.009,root.position.z);
          this.contact.scale.setScalar(shadowScale);
          this.contact.updateMatrix();
          this.contacts.setMatrixAt(contactCount++,this.contact.matrix);
          this.contacts.setColorAt(contactCount-1,this.shadowFade.setRGB(shadowScale,shadowScale,shadowScale));
        }
      } else if(id==='wispA' || id==='wispB') {
        root.position.y=actor.origin.y+.24+Math.sin(t*2+(id==='wispA'?2:0))*.18*scale;
        const pulseAge=this.wispPulses.get(id);
        const aura=this.wispAuras.get(id);
        if(pulseAge!==undefined) {
          const nextAge=pulseAge+dt;
          if(nextAge>=.72) {
            this.wispPulses.delete(id);
            root.scale.setScalar(1);
            if(aura) { aura.scale.setScalar(1.55); aura.material.opacity=.68; aura.material.color.set('#9EF5DC'); }
          } else {
            this.wispPulses.set(id, nextAge);
            const prog=nextAge/.72;
            const sq=Math.sin(prog*Math.PI*2)*Math.exp(-prog*2.2)*.42;
            root.scale.set(1+sq, 1-sq*.8, 1+sq);
            if(aura) {
              aura.scale.setScalar(1.3 + Math.sin(prog*Math.PI)*1.8);
              aura.material.opacity=Math.min(1, .55 + Math.sin(prog*Math.PI)*.45);
              aura.material.color.set(prog < .35 ? '#FFE59E' : '#9EF5DC');
            }
          }
        } else if(this.wispLit.has(id) && aura) {
          aura.scale.setScalar(1.5 + Math.sin(t*4)*.15);
          aura.material.opacity=.62 + Math.sin(t*4)*.1;
        }
      } else if(actor.lid) {
        actor.lid.rotation.x+=((this.chestOpened?-0.83:0)-actor.lid.rotation.x)*Math.min(1,dt*10);
      }
      if(!motion || !motion.airborne) {
        const bounce=Math.max(0,(this.effects.get(id)??0)-t)/.53;
        const idle=this.idleId===id?Math.max(0,Math.sin(t*3))**8:0;
        if(motion) root.position.y+=(Math.sin(bounce*Math.PI)*.20+idle*.12)*scale;
        if(id==='bush') root.rotation.z=Math.sin(t*18)*bounce*.13;
      }
    }
    if(this.contacts.instanceColor) this.contacts.instanceColor.needsUpdate=true;
    this.contacts.count=contactCount;
    this.contacts.instanceMatrix.needsUpdate=true;
    if(this.celebrating){
      this.finaleShow.update(dt,this.camera.position);
    }
    this.terrain.signSparkles.forEach((sp,idx)=>{
      const pulse=.5+.5*Math.sin(t*3.2+idx*2.1);
      (sp.material as {opacity:number}).opacity=.35+.65*pulse;
      sp.scale.setScalar(.75+.45*pulse);
    });
    for(const ring of this.wispRings) {
      if(ring.age<0) continue;
      ring.age+=dt;
      if(ring.age>=.65) { ring.age=-1; ring.mesh.visible=false; continue; }
      const p=ring.age/.65;
      ring.mesh.scale.setScalar(.3+p*2.1);
      ring.mat.opacity=(1-p)*.95;
    }
    for(const orb of this.arcOrbs) {
      if(!orb.active) continue;
      if(orb.delay>0) { orb.delay-=dt; continue; }
      orb.age+=dt;
      const p=orb.age/orb.duration;
      if(p>=1) {
        orb.active=false; orb.mesh.visible=false;
        if(orb.lead) this.nudge('octopus', '#9EF5DC');
        continue;
      }
      orb.mesh.visible=true;
      const arc=Math.sin(p*Math.PI)*1.28;
      orb.mesh.position.lerpVectors(orb.start,orb.end,p);
      orb.mesh.position.y+=arc;
      orb.mesh.rotation.set(t*5,t*7,0);
      orb.trailTimer+=dt;
      if(orb.trailTimer>=.05) {
        orb.trailTimer=0;
        this.particles.burst(orb.mesh.position,'#9EF5DC',1,true);
      }
    }
    if(this.party && t>=this.nextNote) {
      this.nextNote=t+(this.low ? .34:.17);
      const entry=this.notePool[this.noteCursor++ % this.notePool.length];
      const dancers=this.walkers.filter(m=>m.actor.root.visible && !m.airborne);
      const src = (this.noteCursor % 5 === 0 || !dancers.length)
        ? this.actor('radio').root.position
        : dancers[this.noteCursor % dancers.length].actor.root.position;
      entry.bx=src.x+(Math.random()-.5)*.38;
      entry.by=src.y+.72+Math.random()*.22;
      entry.bz=src.z+(Math.random()-.5)*.38;
      entry.age=0;
      entry.ttl=1.75;
      entry.sp.visible=true;
      entry.sp.scale.setScalar(.28);
    }
    for(const n of this.notePool) {
      if(n.age>=n.ttl) { n.sp.visible=false; continue; }
      n.age+=dt;
      const p=n.age/n.ttl;
      if(p>=1) { n.sp.visible=false; continue; }
      n.sp.position.set(n.bx+Math.sin(n.age*4.2+n.phase)*.16, n.by+n.age*.64, n.bz);
      n.sp.scale.setScalar(.24+Math.sin(p*Math.PI)*.09);
      n.sp.material.opacity=Math.sin(p*Math.PI)*.95;
    }
    this.particles.update(dt);
  }
}
