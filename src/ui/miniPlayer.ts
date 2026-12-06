import { story } from '../content/story';
import type { Player } from '../audio/player';
import type { Station } from '../audio/playlist';

const icons={
  play:'M4 2h3v2h3v2h3v2h3v2h-3v2h-3v2H7v2H4z',
  pause:'M4 3h4v12H4zm6 0h4v12h-4z',
  next:'M3 3h2v2h3v2h3v2H8v2H5v2H3zm10 0h2v10h-2z',
  prev:'M15 3h-2v2h-3v2H7v2h3v2h3v2h2zM3 3h2v10H3z',
  mute:'M2 6h3l4-4v14l-4-4H2zm9 0h2v6h-2zm4-2h2v10h-2z',
  muted:'M2 6h3l4-4v14l-4-4H2zm9 0h2v2h2V6h2v2h-2v2h2v2h-2v-2h-2v2h-2v-2h2V8h-2z',
};
const icon=(name:keyof typeof icons)=>'<svg aria-hidden="true" viewBox="0 0 18 18"><path fill="currentColor" d="'+icons[name]+'"/></svg>';

export class MiniPlayer {
  private readonly panel:HTMLElement;
  private readonly fold:HTMLButtonElement;

  constructor(private readonly root:HTMLElement,player:Player,onTune:(station:Station)=>void) {
    const s=story.player;
    root.innerHTML='<div class="music-capsule"><button class="music-fold" type="button" aria-expanded="false" aria-label="'+s.open+'"><span class="equalizer" aria-hidden="true"><i></i><i></i><i></i></span><span class="music-short"><span></span></span></button><button type="button" class="music-play"></button></div>'+
      '<div class="music-panel" hidden><div class="music-stations"><button type="button" data-station="cozy">'+s.cozy+'</button><button type="button" data-station="radio">'+s.radio+'</button><button type="button" class="music-close" aria-label="'+s.close+'">×</button></div>'+
      '<strong class="music-title"></strong><span class="music-artist"></span><progress max="1" value="0" aria-label="'+s.progress+'"></progress><div class="music-controls"><button type="button" data-action="prev" aria-label="'+s.prev+'">'+icon('prev')+'</button><button type="button" class="music-play"></button><button type="button" data-action="next" aria-label="'+s.next+'">'+icon('next')+'</button><button type="button" class="music-mute"></button></div></div>';
    const find=<T extends HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
    this.panel=find('.music-panel');
    this.fold=find('.music-fold');
    const title=find('.music-title'), artist=find('.music-artist'), short=find('.music-short span');
    const trackProgress=find<HTMLProgressElement>('progress');
    const toggles=root.querySelectorAll<HTMLButtonElement>('.music-play');
    const mute=find<HTMLButtonElement>('.music-mute');
    const stations=root.querySelectorAll<HTMLButtonElement>('[data-station]');
    let displayed='',playing:boolean|undefined,muted:boolean|undefined;
    const sync=()=>{
      const track=player.track;
      const text=player.error?s.error:track.title;
      if(displayed!==text) {
        displayed=text;
        title.textContent=short.textContent=text;artist.textContent=track.artist;
        short.classList.toggle('overflow',short.scrollWidth>short.parentElement!.clientWidth);
      }
      const starts=player.playing;
      root.classList.toggle('blocked',player.blocked&&!starts);
      if(playing!==starts) {
        playing=starts;
        root.classList.toggle('playing',playing);
        for(const button of toggles) {
          button.innerHTML=icon(playing?'pause':'play');
          button.setAttribute('aria-label',playing?s.pause:s.play);
        }
      }
      if(muted!==player.muted) {
        muted=player.muted;
        mute.innerHTML=icon(muted?'muted':'mute');
        mute.setAttribute('aria-label',muted?s.unmute:s.mute);
      }
      for(const button of stations) button.setAttribute('aria-pressed',String(button.dataset.station===player.station));
      trackProgress.value=player.progress;
    };
    this.fold.addEventListener('click',()=>{
      const open=this.panel.hidden;
      this.panel.hidden=!open;
      this.fold.setAttribute('aria-expanded',String(open));
    });
    find('.music-close').addEventListener('click',()=>{this.close();this.fold.focus();});
    for(const button of toggles) button.addEventListener('click',()=>player.toggle());
    mute.addEventListener('click',()=>player.setMuted(!player.muted));
    for(const button of stations) button.addEventListener('click',()=>onTune(button.dataset.station as Station));
    find('[data-action=prev]').addEventListener('click',()=>player.next(-1));
    find('[data-action=next]').addEventListener('click',()=>player.next(1));
    player.addEventListener('change',sync);sync();
  }

  close() {this.panel.hidden=true;this.fold.setAttribute('aria-expanded','false');}
}
