import { Group } from 'three';
import { Voxels } from '../voxel/mesher';
import { palette as p } from '../config/palette';
import { story } from '../content/story';
import { SoundEngine } from '../audio/soundEngine';

export type Side = 'heads'|'tails';
const faces = [
  ['..#.........#..','..##.......##..','..###########..','.#############.','.##..#####..##.','.##..#####..##.','.#############.','..#####.#####..','...#########...','.....#####.....'],
  ['......#.#......','...#..###..#...','...#.#####.#...','...#########...','....#######....','.....#####.....','....#######....','....#..#..#....','.......#.......']
];
const length = 1.66;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class CoinFlip {
  readonly mesh=new Group();
  private state:'choose'|'flip'|'result'='choose';
  private elapsed=0;
  private selected:Side='heads';
  private landed:Side='heads';
  private rescued=false;
  private hit=false;
  private flipped=false;

  constructor(private readonly audio: SoundEngine, private readonly status: (text: string) => void,
    private readonly settled: () => void, private readonly spark: () => void) {
    const voxels=new Voxels();
    for(let y=-11;y<=11;y++) for(let x=-11;x<=11;x++) {
      const radius=Math.hypot(x,y);
      if(radius>11.15 || (radius>10.4 && (x+y)%7===0)) continue;
      voxels.box(x,y,-2,1,1,5,radius>9.3?'#755239':'#967044');
      voxels.box(x,y,-3,1,1,1,radius>9.2?'#d5a050':'#503b35');
      voxels.box(x,y,3,1,1,1,radius>9.2?'#d5a050':'#503b35');
    }
    faces.forEach((face,side)=>face.forEach((row,y)=>Array.from(row).forEach((tone,x)=>{
      if(tone==='#') voxels.box((x-7)*(side?-1:1),5-y,side?-4:4,1,1,1,(x+y)%6===0?p.ochre:p.gold);
    })));
    this.mesh.add(voxels.mesh(.094));
    this.mesh.visible=false;
  }

  open() {
    this.state='choose';
    this.elapsed=0;
    this.mesh.visible=true;
    this.audio.tension(true);
  }

  choose(side: Side, lucky=false) {
    if(this.state!=='choose') return;
    this.selected=side;
    this.landed=lucky || Math.random()<.62 ? side : side==='heads'?'tails':'heads';
    this.rescued=this.landed!==side;
    this.elapsed=0;
    this.state='flip';
    this.hit=false; this.flipped=false;
    this.status(story.coin.tossing);
    this.audio.play('flip');
  }

  update(dt: number) {
    if(!this.mesh.visible) return;
    this.elapsed+=dt;
    if(this.state==='choose') {
      this.mesh.rotation.set(.12,Math.sin(this.elapsed)*(reduced ? .10:.58),.10);
      return;
    }
    if(this.state==='result') return;
    const progress=Math.min(1,this.elapsed/length);
    const face=this.landed==='heads'?0:Math.PI;
    this.mesh.position.y=reduced ? 0 : Math.sin(progress*Math.PI)*.61;
    this.mesh.rotation.set(reduced?0:2*Math.PI*3*progress,face*progress,.11*(1-progress));
    if(progress===1 && !this.hit) {
      this.hit=true;
      this.audio.play('land');
      if(!reduced) navigator.vibrate?.(32);
      this.spark();
    }
    if(this.hit && this.rescued && this.elapsed>length+.53 && !this.flipped) {
      this.flipped=true;
      this.audio.play('tap');
      this.mesh.rotation.y=this.selected==='heads'?0:Math.PI;
      this.status(story.coin.saved);
    }
    if(this.elapsed>length+1.10) {
      this.state='result';
      if(!this.rescued) this.status(story.coin.win);
      this.settled();
    }
  }

  close() {
    this.mesh.visible=false;
    this.audio.tension(false);
  }
}
