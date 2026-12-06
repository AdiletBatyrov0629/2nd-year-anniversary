import { story, snacks, type Snack } from '../content/story';
import { snackIcon, soundIcon } from './icons';
import { SoundEngine } from '../audio/soundEngine';

const s=story;
export class Hud {
  readonly stage: HTMLElement;
  readonly marker: HTMLSpanElement;
  readonly sleep: HTMLSpanElement;
  readonly gesture: HTMLElement;
  readonly coin: HTMLDialogElement;
  readonly help: HTMLDialogElement;
  readonly letter: HTMLDialogElement;
  readonly letterButton: HTMLButtonElement;
  readonly coinView: HTMLElement;
  readonly music:HTMLElement;
  readonly waves:HTMLInputElement;
  private readonly chocolateActions:HTMLElement;
  private readonly spare:HTMLButtonElement;
  private readonly kick:HTMLButtonElement;
  readonly food = new Map<Snack, HTMLButtonElement>();
  private readonly speaker: HTMLElement;
  private readonly line: HTMLElement;
  private readonly next: HTMLButtonElement;
  private readonly expelled: HTMLElement;
  private timer = 0;

  constructor(root: HTMLElement, private readonly audio: SoundEngine) {
    root.innerHTML='<div class="frame"><header class="banner"><div class="brand"><div class="brand-meta"><span>'+s.layer+'</span><span>'+s.date+'</span></div><h1>'+s.title+'</h1></div><div class="clock"><time datetime="03:11">'+s.time+'</time><span>'+s.years+'</span></div></header>'+
      '<nav class="tools"><button data-ui="help" aria-label="'+s.help+'">?</button><button data-ui="sound"></button></nav>'+
      '<nav class="tracker" aria-label="'+s.tracker+'">'+snacks.map(id=>'<button data-snack="'+id+'" aria-label="'+s.snacks[id].name+'" aria-pressed="false">'+snackIcon(id)+'</button>').join('')+'</nav>'+
      '<div class="music"></div>'+
      '<div class="stage"><span class="marker" hidden>!</span><span class="sleep" hidden>'+s.zzz+'</span><span class="gesture" hidden><b>↔</b> '+s.gesture+'</span></div>'+
      '<section class="dialogue"><div class="speaker"></div><p class="line" aria-hidden="true"></p><span class="spoken sr" aria-live="polite"></span><button class="next" hidden></button><div class="chocolate-actions" hidden><button data-spare>' +s.spare.label+'</button><button data-kick>'+s.spare.kick+'</button></div></section>'+
      '<footer><span class="expelled">'+s.count+' <b>00</b></span><button data-ui="letter" hidden>'+s.finale.open+'</button></footer></div>'+
      '<dialog class="modal help"><h2>'+s.help+'</h2><ul>'+s.guide.map(([icon,copy])=>'<li><b>'+icon+'</b>'+copy+'</li>').join('')+'</ul><label class="waves"><input type="checkbox" checked> '+s.spare.setting+'</label><button data-ui="close">'+s.close+'</button></dialog>'+
      '<dialog class="modal coin"><h2>'+s.coin.title+'</h2><div class="coin-view"></div><p data-coin-status aria-live="polite">'+s.coin.choose+'</p><div class="choices"><button data-side="heads">'+s.coin.heads+'</button><button data-side="tails">'+s.coin.tails+'</button></div><button class="lucky" data-lucky>✦ '+s.coin.lucky+'</button><button data-accept hidden>'+s.coin.accept+'</button></dialog>'+
      '<dialog class="modal letter"><div class="letter-date">'+s.date+' / '+s.time+'</div><h2>'+s.finale.title+'</h2>'+s.finale.letter.map(line=>'<p>'+line+'</p>').join('')+'<button data-stay>'+s.finale.stay+'</button></dialog>';
    const find=<T extends HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
    this.stage=find('.stage'); this.marker=find('.marker'); this.sleep=find('.sleep'); this.gesture=find('.gesture');
    this.next=find('.next'); this.speaker=find('.speaker'); this.line=find('.line'); this.expelled=find('.expelled b');
    this.coin=find('.coin'); this.coinView=find('.coin-view'); this.help=find('.help'); this.letter=find('.letter');
    this.music=find('.music'); this.waves=find('.waves input');
    this.chocolateActions=find('.chocolate-actions'); this.spare=find('[data-spare]'); this.kick=find('[data-kick]');
    this.letterButton=find('[data-ui=letter]');
    for(const id of snacks) this.food.set(id,find('[data-snack='+id+']'));
    const mute=find<HTMLButtonElement>('[data-ui=sound]');
    const updateSound=()=>{
      mute.innerHTML=soundIcon(audio.muted);
      mute.setAttribute('aria-label',audio.muted?s.soundOn:s.soundOff);
      mute.setAttribute('aria-pressed',String(!audio.muted));
    };
    updateSound();
    mute.addEventListener('click',()=>{audio.toggle();updateSound();});
    find('[data-ui=help]').addEventListener('click',()=>{audio.play('tap');this.help.showModal();});
    find('[data-ui=close]').addEventListener('click',()=>this.help.close());
    this.letterButton.addEventListener('click',()=>this.letter.showModal());
    find('[data-stay]').addEventListener('click',()=>this.letter.close());
    this.coin.addEventListener('cancel',e=>e.preventDefault());
  }

  say(name:string,copy:string,voice=0,action?: {label:string; run:()=>void}) {
    this.chocolateChoice();
    window.clearInterval(this.timer);
    this.speaker.textContent=name;
    this.line.classList.toggle('em',name===s.author.world||name===s.idle||name===s.chest.name);
    this.line.textContent='';
    this.line.parentElement!.querySelector('.spoken')!.textContent=name+' — '+copy;
    this.next.hidden=!action;
    this.next.textContent=action?.label??'';
    this.next.onclick=action ? event=>{event.stopPropagation();action.run();} : null;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.line.textContent=copy; return;
    }
    let i=0;
    this.timer=window.setInterval(()=>{
      this.line.textContent=copy.slice(0,++i);
      if(copy[i-1]?.trim()) this.audio.blip(voice,i);
      if(i>=copy.length) window.clearInterval(this.timer);
    },22);
    this.line.parentElement!.onclick=()=>{
      window.clearInterval(this.timer);
      this.line.textContent=copy;
    };
  }

  chocolateChoice(onSpare?:()=>void,onKick?:()=>void) {
    this.chocolateActions.hidden=!onSpare;
    this.spare.onclick=onSpare??null;
    this.kick.onclick=onKick??null;
  }

  markCollected(id:Snack) {
    this.food.get(id)!.setAttribute('aria-pressed','true');
  }

  count(value:number) { this.expelled.textContent=String(value).padStart(2,'0'); }
}
