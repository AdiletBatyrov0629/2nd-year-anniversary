export type Station='cozy'|'radio';
export type Track={title:string;artist:string;file:string};

export const playlist:Record<Station,readonly Track[]>={
  cozy:[
    {title:'Snaxburg at Rest',artist:'Seth Parker',file:'Snaxburg at Rest.mp3'},
    {title:'My Castle Town',artist:'Toby Fox',file:'3. My Castle Town (DELTARUNE Chapter 2 Soundtrack) - Toby Fox.mp3'},
    {title:'Welcome to Snaxburg',artist:'Seth Parker',file:'Welcome to Snaxburg.mp3'},
  ],
  radio:[
    {title:"A CYBER’S WORLD?",artist:'Toby Fox',file:"6. A CYBER'S WORLD (DELTARUNE Chapter 2 Soundtrack) - Toby Fox.mp3"},
  ],
};

export const trackUrl=(track:Track)=>new URL(encodeURI('./audio/'+track.file),document.baseURI).href;
