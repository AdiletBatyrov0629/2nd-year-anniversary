import { ACESFilmicToneMapping, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { SoundEngine } from '../audio/soundEngine';
import { Player } from '../audio/player';
import type { Station } from '../audio/playlist';
import { MiniPlayer } from '../ui/miniPlayer';
import { invaders, isInvader, type Invader } from '../voxel/motion';
import { story, snacks, type Snack } from '../content/story';
import { Hud } from '../ui/hud';
import { palette } from '../config/palette';
import { World } from '../voxel/world';
import type { Anchor } from '../voxel/island';
import { CoinFlip, type Side } from './coinFlip';
import { WardrobeDrawer } from '../ui/wardrobe';
import { WARDROBE_ACTORS, type WardrobeActorId } from '../voxel/accessories';

const s = story;
const idleOrder: Snack[] = ['rice', 'octopus', 'bird', 'duck', 'fish', 'boss'];
const isSnack = (id: Anchor): id is Snack => snacks.some(snack => snack === id);

export function createPicnic(root: HTMLElement) {
  const audio = new SoundEngine();
  const hud = new Hud(root, audio);
  const world = new World(hud.stage);
  const player = new Player();
  const ensureAudio = () => { audio.unlock(); player.bind(audio.audioContext, audio.bgmInput); };
  player.setUnlock(ensureAudio);
  const music = new MiniPlayer(hud.music, player, tune);
  player.addEventListener('change', () => { world.party = player.station === 'radio' && player.playing; });
  (window as Window & { __audioDiag?: () => unknown }).__audioDiag = () => ({
    ctxState: audio.state, muted: audio.muted, playing: player.playing, blocked: player.blocked,
    error: player.error, track: player.track.file, time: player.currentTime, duration: player.duration,
    sfxLoaded: audio.loadedCount, sfxActive: audio.activeVoiceCount,
  });
  const invaderClocks = new Map<Invader, number>();
  let spawnWaves = true, waveNumber = 0;
  const coinScene = new Scene();
  const coinCamera = new OrthographicCamera(-1.6, 1.6, 1.48, -1.48, .1, 20);
  coinCamera.position.z = 8;
  const collected = new Set<Snack>();
  const wisps = new Set<Anchor>();
  const taps = { rice: 0, bush: 0, duck: 0 };
  let started = false, finished = false, picnic = false, useLucky = false, sweetSpared = false;
  let chestAutoClose = 0;
  let campfireTaps = 0, campfireLastAt = 0;
  let nextInvader = 16, kicked = 0, lastInput = 0, stickerUntil = 0;
  let lastFrame = performance.now(), lastSpark = 0;
  const status = hud.coin.querySelector<HTMLElement>('[data-coin-status]')!;
  const choices = hud.coin.querySelector<HTMLElement>('.choices')!;
  const lucky = hud.coin.querySelector<HTMLButtonElement>('[data-lucky]')!;
  const accept = hud.coin.querySelector<HTMLButtonElement>('[data-accept]')!;
  const loseActions = hud.coin.querySelector<HTMLElement>('[data-lose-actions]')!;
  const retry = hud.coin.querySelector<HTMLButtonElement>('[data-retry]')!;
  const retreat = hud.coin.querySelector<HTMLButtonElement>('[data-retreat]')!;
  const say = (copy: string, name: string = s.author.world, voice = 0) => hud.say(name, copy, voice);
  const lineCursor = new Map<string, number>();
  const nextLine = (key: string, lines: readonly string[]) => {
    const idx = lineCursor.get(key) ?? 0;
    lineCursor.set(key, (idx + 1) % lines.length);
    return lines[idx];
  };
  const buzz = (ms: number) => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.(ms); };
  const coin = new CoinFlip(audio, copy => {
    status.textContent = copy;
    if (copy === s.coin.tossing) { choices.hidden = true; lucky.hidden = true; }
  }, won => {
    if (won) {
      accept.hidden = false; accept.focus();
    } else {
      hud.coin.classList.add('lost');
      loseActions.hidden = false; retry.focus();
    }
  }, () => {
    hud.coin.classList.add('landed');
    world.particles.burst(new Vector3(0, .65, 0), palette.gold, 21);
  });
  coinScene.add(coin.mesh);
  world.scene.children.filter(object => object.type === 'HemisphereLight' || object.type === 'DirectionalLight')
    .forEach(light => coinScene.add(light.clone()));

  const wardrobe = new WardrobeDrawer(hud.frame, {
    isUnlocked: id => {
      if (id === 'catA' || id === 'catB') return true;
      if (id === 'sweet') return sweetSpared;
      return finished || collected.has(id);
    },
    onOpenChange: (open, selected) => {
      hud.frame.classList.toggle('wardrobe-open', open);
      hud.wardrobeButton.setAttribute('aria-pressed', String(open));
      if (open && selected) {
        music.close();
        world.setWardrobeFocus(selected);
      } else {
        world.setWardrobeFocus(undefined);
        audio.setPurr(false);
      }
    },
    onSelectActor: id => {
      audio.setPurr(false);
      world.setWardrobeFocus(id);
      world.nudge(id, palette.gold);
      audio.creature(id, 'tap');
    },
    onEquip: (id, outfit, spark) => {
      world.applyOutfit(id, outfit);
      world.nudge(id, spark ? palette.gold : palette.mint);
      audio.play(spark ? 'catch' : 'tap');
    },
    onLockedHint: () => audio.play('alert'),
    onTapUi: () => audio.play('tap'),
  });
  for (const id of WARDROBE_ACTORS) {
    world.applyOutfit(id, wardrobe.getOutfit(id));
  }
  hud.wardrobeButton.addEventListener('click', () => {
    if (!started) return;
    wardrobe.toggle();
  });

  world.onFinaleSound = kind => audio.play(kind);

  function finale() {
    if (finished) return;
    finished = true;
    for (const id of snacks) { collected.add(id); hud.markCollected(id); }
    hud.letterButton.hidden = false;
    hud.gesture.hidden = true;
    say(s.finale.picnic);
    audio.play('party');
    world.showFinale(() => { if (!hud.letter.open) hud.openLetter(); });
  }

  function collect(id: Snack) {
    if (collected.has(id)) return;
    collected.add(id);
    hud.markCollected(id);
    world.capture(id);
    wardrobe.refresh();
    audio.play('catch');
    say(s.snacks[id].got, s.snacks[id].name, snacks.indexOf(id) + 2);
    if (collected.size === snacks.length) finale();
  }

  function hint(id: Snack) {
    if (!started) return;
    lastInput = world.time;
    if (collected.has(id)) {
      say(nextLine(id, s.snacks[id].picnic), s.snacks[id].name, snacks.indexOf(id) + 2);
      if (finished) world.nudge(id, palette.mint);
      return;
    }
    const location = id === 'bird' && taps.bush < 2 ? 'bush' : id;
    world.focus(location);
    stickerUntil = world.time + 4;
    say(id === 'boss' && collected.size >= 5 ? s.coin.title : s.snacks[id].hint, s.snacks[id].name);
    audio.play('tap');
  }
  for (const [id, button] of hud.food) button.addEventListener('click', () => hint(id));

  function start() {
    started = true;
    lastInput = world.time;
    nextInvader = world.time + 15 + Math.random() * 3;
    say(s.idleText, s.idle);
    hud.gesture.hidden = false;
    window.setTimeout(() => hud.gesture.hidden = true, 3000);
  }
  hud.say(s.author.catA, s.intro[0], 0, {
    label: s.next, run: () =>
      hud.say(s.author.catB, s.intro[1], 1, { label: s.begin, run: start })
  });
  function unlock(event: Event) {
    ensureAudio();
    if (!(event.target instanceof Element) || !hud.music.contains(event.target)) player.firstGesture();
  }
  document.addEventListener('pointerdown', unlock, { passive: true, capture: true });
  document.addEventListener('touchstart', unlock, { passive: true, capture: true });
  document.addEventListener('click', unlock, { passive: true, capture: true });
  document.addEventListener('keydown', unlock, { passive: true, capture: true });

  function resetCoinUi() {
    hud.coin.classList.remove('landed', 'lost');
    choices.hidden = false;
    lucky.hidden = false;
    accept.hidden = true;
    loseActions.hidden = true;
    lucky.setAttribute('aria-pressed', String(useLucky));
    status.textContent = s.coin.choose;
  }
  function closeCoinModal() {
    coin.close();
    hud.coin.close();
    coinRenderer?.domElement.remove();
    coinRenderer?.dispose();
    coinRenderer?.forceContextLoss();
    coinRenderer = undefined;
  }
  function openCoin() {
    if (hud.coin.open) return;
    useLucky = false;
    resetCoinUi();
    hud.coin.showModal();
    coin.open(false);
  }
  hud.coin.querySelectorAll<HTMLButtonElement>('[data-side]').forEach(button =>
    button.addEventListener('click', () => coin.choose(button.dataset.side as Side, useLucky)));
  lucky.addEventListener('click', () => {
    useLucky = !useLucky;
    lucky.setAttribute('aria-pressed', String(useLucky));
    coin.setLucky(useLucky);
    audio.play('tap');
  });
  retry.addEventListener('click', () => {
    audio.play('tap');
    resetCoinUi();
    coin.reset(useLucky);
  });
  retreat.addEventListener('click', () => {
    audio.play('tap');
    closeCoinModal();
  });
  accept.addEventListener('click', () => {
    closeCoinModal();
    collect('boss');
  });
  hud.letter.addEventListener('close', () => { picnic = true; });

  function tune(station: Station) {
    player.tune(station);
    if (station === 'radio' && !player.playing) player.toggle();
    world.party = station === 'radio';
    say(world.party ? s.radioParty : s.radioQuiet, s.author.radio, 3);
  }

  function kick(id: Invader) {
    if (!invaderClocks.delete(id)) return;
    world.kickChocolate(id); hud.count(++kicked);
    if (!invaderClocks.size) nextInvader = world.time + 15 + Math.random() * 3;
    audio.play('kick'); buzz(38); say(s.kicked);
  }

  function spare(id: Invader) {
    if (!invaderClocks.has(id)) return false;
    for (const active of invaderClocks.keys()) world.reveal(active, false);
    invaderClocks.clear();
    spawnWaves = false; hud.waves.checked = false;
    sweetSpared = true;
    world.spareChocolate(); wardrobe.refresh(); audio.play('catch'); say(s.spare.calmed, s.author.sweet, 4);
    return true;
  }

  hud.waves.addEventListener('change', () => {
    spawnWaves = hud.waves.checked;
    if (spawnWaves) nextInvader = world.time + 3;
    else {
      for (const id of invaderClocks.keys()) world.reveal(id, false);
      invaderClocks.clear();
      hud.chocolateChoice();
    }
  });

  const ready = () => started && (!finished || picnic) && !hud.coin.open && !hud.help.open && !hud.letter.open;
  world.canGrab = () => ready() && !wardrobe.isOpen;
  world.onInteract = () => music.close();
  world.onOrbit = () => { hud.gesture.hidden = true; lastInput = world.time; };
  world.onWaterTap = () => audio.splash();
  world.onCloudPop = () => audio.playWispChime();
  world.onMoonTap = phase => { lastInput = world.time; audio.moonChime(phase); buzz(10); };
  world.onCampfireTap = () => {
    if (!ready() || !finished || wardrobe.isOpen || world.isFinalePlaying) return;
    lastInput = world.time;
    if (world.time - campfireLastAt > 6.0) campfireTaps = 0;
    campfireLastAt = world.time;
    campfireTaps++;
    if (campfireTaps >= 5) {
      campfireTaps = 0;
      buzz(28);
      audio.campfireChime(5);
      world.pulseCampfire(5, true);
      world.replayFinale();
    } else {
      buzz(10);
      audio.campfireChime(campfireTaps);
      world.pulseCampfire(campfireTaps, false);
    }
  };
  world.onHoldChange = (id, holding) => {
    if (id === 'catA') audio.setPurr(holding);
  };
  world.onMelonBite = kind => {
    lastInput = world.time;
    if (kind === 'eat') { audio.play('eat'); buzz(10); }
    else if (kind === 'burp') { audio.play('burp'); buzz(24); }
    else audio.play('catch');
  };
  world.onMotion = (id, event) => {
    lastInput = world.time;
    if (id === 'catA' && event !== 'grab') audio.setPurr(false);
    if (event === 'void' && isInvader(id) && invaderClocks.has(id)) kick(id);
    else if (event === 'splash') audio.splash();
    else audio.creature(id, event);
  };
  world.onDrop = (id, x, z) => {
    if (!isInvader(id) || !invaderClocks.has(id)) return false;
    if (Math.hypot(x, z) < 1.55) return spare(id);
    if (!Number.isFinite(world.map.getSurfaceY(x, z))) { kick(id); return true; }
    return false;
  };
  world.onTap = id => {
    if (!ready()) return;
    lastInput = world.time;
    buzz(12);
    audio.creature(id, 'tap');
    if (wardrobe.isOpen) {
      if ((WARDROBE_ACTORS as readonly string[]).includes(id)) {
        const wid = id as WardrobeActorId;
        world.nudge(wid, palette.gold);
      }
      return;
    }
    if (id === 'radio') {
      tune(world.party ? 'cozy' : 'radio');
      world.nudge(id, world.party ? palette.mint : palette.gold);
      return;
    }
    if (id === 'chest') {
      if (world.chestOpen) return;
      window.clearTimeout(chestAutoClose);
      world.setChestOpen(true);
      audio.wood();
      say(s.chest.line, s.chest.name);
      const { count } = wardrobe.unlockPirate();
      hud.showPirateToken(count, () => {
        window.clearTimeout(chestAutoClose);
        world.setChestOpen(false);
      });
      chestAutoClose = window.setTimeout(() => world.setChestOpen(false), 1600);
      return;
    }
    if (id === 'sweet') { world.nudge(id, '#D99FAD'); say(nextLine('sweet', s.spare.friendly), s.author.sweet, 4); return; }
    if (isInvader(id)) {
      if (invaderClocks.has(id)) {
        const { x, z } = world.actor(id).root.position;
        if (Math.hypot(x, z) < 1.95) {
          say(s.spare.prompt);
          hud.chocolateChoice(() => spare(id), () => kick(id));
        } else kick(id);
      }
      return;
    }
    if (isSnack(id) && collected.has(id)) {
      world.nudge(id, palette.mint); say(nextLine(id, s.snacks[id].picnic), s.snacks[id].name, snacks.indexOf(id) + 2);
      return;
    }
    if (finished) {
      if (id === 'catA' || id === 'catB') {
        world.nudge(id, palette.mint);
        say(nextLine(id, s.cats[id]), s.author[id], id === 'catA' ? 0 : 1);
      }
      return;
    }
    switch (id) {
      case 'rice': if (++taps.rice >= 2) collect(id); else { world.nudge(id); say(s.snacks.rice.step, s.snacks.rice.name, 2); } break;
      case 'wispA': case 'wispB':
        if (collected.has('octopus')) break;
        wisps.add(id); world.flashWisp(id);
        if (wisps.size === 2) world.lureOctopus();
        say(wisps.size === 2 ? s.wispReady : s.snacks.octopus.step, s.snacks.octopus.name, 3);
        break;
      case 'octopus': if (wisps.size === 2) collect(id); else hint(id); break;
      case 'bush':
        if (taps.bush < 2) {
          world.nudge(id);
          if (++taps.bush === 2) { world.reveal('bird'); world.reveal('bush', false); world.nudge('bird'); }
          say(s.snacks.bird.step, s.snacks.bird.name, 4);
        }
        break;
      case 'bird': collect(id); break;
      case 'duck': case 'lantern':
        if (collected.has('duck')) break;
        if (++taps.duck >= 2) collect('duck'); else { world.wake(); world.nudge('duck'); say(s.snacks.duck.step, s.snacks.duck.name, 5); }
        break;
      case 'fish': if (world.fishUp()) collect(id); else { world.nudge(id, '#77c8ce'); say(s.snacks.fish.step, s.snacks.fish.name, 6); } break;
      case 'boss':
        if (collected.size < 5) {
          world.nudge('boss');
          hint(snacks.find(snack => snack !== 'boss' && !collected.has(snack))!);
          break;
        }
        world.nudge('boss', palette.gold);
        say(s.bossAppears, s.snacks.boss.name, 7);
        openCoin();
        break;
      case 'catA': case 'catB':
        say(nextLine(id, s.cats[id]), s.author[id], id === 'catA' ? 0 : 1);
        world.nudge(id);
        break;
    }
  };

  const preview = new URLSearchParams(location.search).get('finale') === '1';
  if (preview) { started = true; finale(); }
  function marker(element: HTMLElement, id: Anchor | undefined, lift: number) {
    if (!id) { element.hidden = true; return; }
    const point = world.project(id, lift);
    element.hidden = !point.visible;
    element.style.left = point.x + '%'; element.style.top = point.y + '%';
  }
  let coinRenderer: WebGLRenderer | undefined;
  world.renderer.setAnimationLoop(now => {
    const ms = Math.min(80, now - lastFrame);
    lastFrame = now;
    world.update(ms);
    const t = world.time;
    audio.update();
    if (ready()) {
      for (const [id, deadline] of invaderClocks) {
        if (world.held(id)) invaderClocks.set(id, t + 8);
        else if (t > deadline) { world.reveal(id, false); invaderClocks.delete(id); hud.chocolateChoice(); }
      }
      if (spawnWaves && !invaderClocks.size && t > nextInvader) {
        const double = ++waveNumber >= 2 && (waveNumber === 3 || Math.random() < .42);
        world.spawnChocolate(invaders[0]); invaderClocks.set(invaders[0], t + 18);
        if (double) { world.spawnChocolate(invaders[1], invaders[0]); invaderClocks.set(invaders[1], t + 18); }
        nextInvader = t + 33; audio.play('alert');
        if (t - lastInput > 2) say(double ? s.spare.waves : s.chocolate);
      }
    }
    const pending = idleOrder.find(id => !collected.has(id));
    const idle = t - lastInput > 6 && started && !finished ? pending : undefined;
    world.idleId = idle === 'bird' && taps.bush < 2 ? 'bush' : idle;
    if (world.idleId && t - lastSpark > 3) { lastSpark = t; world.nudge(world.idleId); }
    marker(hud.marker, t < stickerUntil ? world.focusId : undefined, 1.53);
    hud.sleep.hidden = true;
    world.renderer.setViewport(0, 0, hud.stage.clientWidth, hud.stage.clientHeight);
    world.renderer.render(world.scene, world.camera);
    if (hud.coin.open) {
      coin.update(Math.min(.05, ms / 1000));
      if (!coinRenderer) {
        coinRenderer = new WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' });
        coinRenderer.setPixelRatio(1);
        coinRenderer.toneMapping = ACESFilmicToneMapping;
        hud.coinView.append(coinRenderer.domElement);
      }
      const w = hud.coinView.clientWidth, h = hud.coinView.clientHeight;
      if (!w || !h) return;
      if (coinRenderer.domElement.width !== w || coinRenderer.domElement.height !== h) {
        coinRenderer.setSize(w, h, false);
        coinCamera.left = -w / h * 1.48;
        coinCamera.right = w / h * 1.48;
        coinCamera.updateProjectionMatrix();
      }
      coinRenderer.render(coinScene, coinCamera);
    }
  });
}
