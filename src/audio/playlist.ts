export type Station = 'cozy' | 'radio';
export type Track = { title: string; artist: string; file: string };

export const playlist: Record<Station, readonly Track[]> = {
  cozy: [
    { title: 'Snaxburg at Rest', artist: 'Seth Parker', file: 'snaxburg-at-rest.mp3' },
    { title: 'My Castle Town', artist: 'Toby Fox', file: 'my-castle-town.mp3' },
    { title: 'Welcome to Snaxburg', artist: 'Seth Parker', file: 'welcome-to-snaxburg.mp3' },
  ],
  radio: [
    { title: 'Abracadabra', artist: 'Lady Gaga', file: 'abracadabra.mp3' },
    { title: 'Poker Face', artist: 'Lady Gaga', file: 'poker-face.mp3' },
    { title: 'MEOW', artist: 'MEOVV', file: 'meovv.mp3' },
    { title: 'Fukkireta', artist: 'Kasane Teto', file: 'fukkireta.mp3' },
    { title: 'Shut Me Up', artist: 'MSI', file: 'shut-me-up.mp3' },
    { title: 'A CYBER’S WORLD?', artist: 'Toby Fox', file: 'cybers-world.mp3' },
  ],
};

export const trackUrl = (track: Track) => new URL('./audio/' + track.file, document.baseURI).href;
