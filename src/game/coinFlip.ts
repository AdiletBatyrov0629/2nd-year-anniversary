import { Group } from 'three';
import { Voxels } from '../voxel/mesher';
import { palette as p } from '../config/palette';
import { story } from '../content/story';
import { SoundEngine } from '../audio/soundEngine';

export type Side = 'heads' | 'tails';
const faces = [
  ['..#.........#..', '..##.......##..', '..###########..', '.#############.', '.##..#####..##.', '.##..#####..##.', '.#############.', '..#####.#####..', '...#########...', '.....#####.....'],
  ['......#.#......', '...#..###..#...', '...#.#####.#...', '...#########...', '....#######....', '.....#####.....', '....#######....', '....#..#..#....', '.......#.......']
];
const length = 1.66;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function fairFlip(): Side {
  if (globalThis.crypto?.getRandomValues) {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return (buf[0] & 1) === 0 ? 'heads' : 'tails';
  }
  return Math.random() < .5 ? 'heads' : 'tails';
}

function buildCoinMesh(): Group {
  const voxels = new Voxels();
  for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) {
    const radius = Math.hypot(x, y);
    if (radius > 11.15 || (radius > 10.4 && (x + y) % 7 === 0)) continue;
    voxels.box(x, y, -2, 1, 1, 5, radius > 9.3 ? '#755239' : '#967044');
    voxels.box(x, y, -3, 1, 1, 1, radius > 9.2 ? '#d5a050' : '#503b35');
    voxels.box(x, y, 3, 1, 1, 1, radius > 9.2 ? '#d5a050' : '#503b35');
  }
  faces.forEach((face, side) => face.forEach((row, y) => Array.from(row).forEach((tone, x) => {
    if (tone === '#') voxels.box((x - 7) * (side ? -1 : 1), 5 - y, side ? -4 : 4, 1, 1, 1, (x + y) % 6 === 0 ? p.ochre : p.gold);
  })));
  const group = new Group();
  group.add(voxels.mesh(.094));
  return group;
}

export class CoinFlip {
  readonly mesh = new Group();
  private readonly coinA = buildCoinMesh();
  private readonly coinB = buildCoinMesh();
  private state: 'choose' | 'flip' | 'result' = 'choose';
  private elapsed = 0;
  private luckyMode = false;
  private landedA: Side = 'heads';
  private landedB: Side = 'heads';
  private won = false;
  private hit = false;

  constructor(
    private readonly audio: SoundEngine,
    private readonly status: (text: string) => void,
    private readonly settled: (won: boolean) => void,
    private readonly spark: () => void,
  ) {
    this.mesh.add(this.coinA, this.coinB);
    this.coinB.visible = false;
    this.mesh.visible = false;
  }

  private layoutCoins() {
    if (this.luckyMode) {
      this.coinA.position.set(-1.04, 0, 0);
      this.coinB.position.set(1.04, 0, 0);
      this.coinA.scale.setScalar(.78);
      this.coinB.scale.setScalar(.78);
      this.coinB.visible = true;
    } else {
      this.coinA.position.set(0, 0, 0);
      this.coinA.scale.setScalar(1);
      this.coinB.visible = false;
    }
  }

  setLucky(on: boolean) {
    if (this.state !== 'choose') return;
    this.luckyMode = on;
    this.layoutCoins();
  }

  open(lucky = false) {
    this.state = 'choose';
    this.elapsed = 0;
    this.luckyMode = lucky;
    this.layoutCoins();
    this.mesh.visible = true;
    this.audio.tension(true);
  }

  reset(lucky = this.luckyMode) {
    this.state = 'choose';
    this.elapsed = 0;
    this.luckyMode = lucky;
    this.hit = false;
    this.layoutCoins();
    this.status(story.coin.choose);
  }

  choose(side: Side, lucky = this.luckyMode) {
    if (this.state !== 'choose') return;
    this.luckyMode = lucky;
    this.layoutCoins();
    // 100% honest Fear & Hunger coin toss: 1 coin = 50%, Lucky Coin (2 coins) = 75%
    this.landedA = fairFlip();
    this.landedB = lucky ? fairFlip() : this.landedA;
    this.won = this.landedA === side || (lucky && this.landedB === side);
    this.elapsed = 0;
    this.state = 'flip';
    this.hit = false;
    this.status(story.coin.tossing);
    this.audio.play('flip');
  }

  update(dt: number) {
    if (!this.mesh.visible) return;
    this.elapsed += dt;
    if (this.state === 'choose') {
      const sway = Math.sin(this.elapsed) * (reduced ? .10 : .58);
      this.coinA.position.y = 0;
      this.coinA.rotation.set(.12, sway, .10);
      if (this.luckyMode) {
        this.coinB.position.y = 0;
        this.coinB.rotation.set(.12, -sway, -.10);
      }
      return;
    }
    if (this.state === 'result') return;

    const progress = Math.min(1, this.elapsed / length);
    const faceA = this.landedA === 'heads' ? 0 : Math.PI;
    this.coinA.position.y = reduced ? 0 : Math.sin(progress * Math.PI) * .61;
    this.coinA.rotation.set(reduced ? 0 : 2 * Math.PI * 3 * progress, faceA * progress, .11 * (1 - progress));

    if (this.luckyMode) {
      const p2 = Math.min(1, Math.max(0, (this.elapsed - .06) / (length - .06)));
      const faceB = this.landedB === 'heads' ? 0 : Math.PI;
      this.coinB.position.y = reduced ? 0 : Math.sin(p2 * Math.PI) * .58;
      this.coinB.rotation.set(reduced ? 0 : 2 * Math.PI * 3 * p2, faceB * p2, -.11 * (1 - p2));
    }

    if (progress === 1 && !this.hit) {
      this.hit = true;
      this.audio.play('land');
      if (!reduced) navigator.vibrate?.(32);
      if (this.won) this.spark();
    }
    if (this.elapsed > length + .65) {
      this.state = 'result';
      const label = (side: Side) => side === 'heads' ? story.coin.heads : story.coin.tails;
      const rolled = this.luckyMode ? `${label(this.landedA)} + ${label(this.landedB)}` : label(this.landedA);
      this.status(`${rolled}. ${this.won ? story.coin.win : story.coin.lose}`);
      this.settled(this.won);
    }
  }

  close() {
    this.mesh.visible = false;
    this.audio.tension(false);
  }
}
