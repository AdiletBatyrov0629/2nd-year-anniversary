import type {Snack} from '../content/story';

const shapes:Record<Snack,string>={
  rice:'M6 2h2v2h3V2h2v4h1v2h2v6H2V8h2V6h2z M7 10v4h4v-4z',
  octopus:'M5 3h8v2h2v7h-2v3h-2v-3H9v3H7v-3H5v3H3v-4H2V6h3z',
  bird:'M8 2h4v2h2v3h3v3h-3v4H4v-2H2V8h2V5h4z M10 6v2h2V6z',
  duck:'M6 2h7v2h2v3h2v3h-4v5H4v-2H2v-3h3V7h1z M10 5v2h2V5z',
  fish:'M4 5h10v2h3v4h-3v2H4v-2H2v3H0V5h2v2h2z M12 7v2h2V7z',
  boss:'M1 4h3v2h2v2h2V3h2v5h2V6h2V4h3v2h-1v7H2V6H1z M4 14h10v2H4z',
};
const svg = (path:string) => '<svg aria-hidden="true" viewBox="0 0 18 18" shape-rendering="crispEdges"><path fill-rule="evenodd" fill="currentColor" d="'+path+'"/></svg>';
export const snackIcon=(id:Snack)=>svg(shapes[id]);
export const soundIcon=(muted:boolean)=>svg('M2 6h3l4-4v14l-4-4H2z '+(muted?'M11 6h2v2h2V6h2v2h-2v2h2v2h-2v-2h-2v2h-2v-2h2V8h-2z':'M11 6h2v6h-2z M15 4h2v10h-2z'));
export const helpIcon=()=>svg('M6 3h6v2h2v4h-2v2h-2v1H8v-3h2V7h2V5H6v2H4V5h2z M8 13h2v2H8z');
export const wardrobeIcon=()=>svg('M7 3h4v2h1v2h-2V5H8v2H7z M8 7h2v2H8z M6 9h6v1h2v1h2v2H2v-2h2v-1h2z M4 13h10v2H4z');
export const heartIcon=()=>'<svg class="letter-heart" aria-hidden="true" viewBox="0 0 18 18" shape-rendering="crispEdges">'+
  '<path fill="#F68CB8" d="M3 3h4v1h1v1h2V4h1V3h4v1h1v5h-1v2h-2v2h-2v1h-1v1H8v-1H7v-1H5v-2H3V9H2V4h1z"/>'+
  '<path fill="#FFE4F0" d="M4 5h2v1H5v1H4z"/>'+
  '<path fill="#C95688" d="M14 9h1v2h-1z M12 11h2v2h-2z M10 13h2v1h-2z M9 14h1v1H9z"/>'+
'</svg>';

