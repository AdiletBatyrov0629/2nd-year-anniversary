import './ui/styles.css';
import { createPicnic } from './game/picnic';
import { story } from './content/story';

const app=document.querySelector<HTMLElement>('#app')!;
try {
  createPicnic(app);
} catch(error) {
  console.error(error);
  app.replaceChildren();
  const fallback=document.createElement('p');
  fallback.className='fallback';
  fallback.textContent=story.unavailable;
  app.append(fallback);
}
