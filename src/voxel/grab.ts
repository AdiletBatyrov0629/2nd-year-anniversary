import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import type { OrthographicCamera } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Anchor } from './island';
import type { Motion } from './motion';

const HOLD_MS = 160;

export function bindGrab(
  canvas: HTMLCanvasElement,
  camera: OrthographicCamera,
  controls: OrbitControls,
  hit: (x: number, y: number) => Anchor | undefined,
  movable: (id: Anchor) => Motion | undefined,
  tap: (id: Anchor) => void,
  orbit: () => void,
  interact: () => void,
  drop: (id: Anchor, x: number, z: number) => boolean,
  onHoldChange?: (id: Anchor, holding: boolean) => void,
) {
  const ray = new Raycaster(), point = new Vector2(), plane = new Plane(new Vector3(0, 1, 0));
  const offset = new Vector3(), cursor = new Vector3();
  let active: {
    pointer: number; x: number; y: number; time: number;
    id?: Anchor; motion?: Motion; held: boolean; purrHold: boolean; timer: number;
  } | undefined;

  function aim(x: number, y: number) {
    const rect = canvas.getBoundingClientRect();
    point.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    ray.setFromCamera(point, camera);
    return ray.ray.intersectPlane(plane, cursor);
  }

  function startHold() {
    const current = active;
    if (!current) return;
    if (current.id === 'catA' && !current.purrHold) {
      current.purrHold = true;
      onHoldChange?.('catA', true);
    }
    if (!current.motion || current.held) return;
    current.held = true;
    const { motion } = current;
    motion.grab();
    plane.constant = -motion.holdAt.y;
    const start = aim(current.x, current.y);
    if (start) offset.subVectors(motion.holdAt, start);
    else offset.set(0, 0, 0);
  }

  function cancelActive() {
    const current = active;
    if (!current) return;
    active = undefined;
    window.clearTimeout(current.timer);
    if (current.purrHold && current.id) onHoldChange?.(current.id, false);
    if (current.motion) {
      controls.enabled = true;
      if (canvas.hasPointerCapture(current.pointer)) canvas.releasePointerCapture(current.pointer);
      if (current.held) current.motion.release();
    }
  }

  window.addEventListener('blur', cancelActive);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelActive(); });

  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) {
      if (active && !active.motion && !active.purrHold) active = undefined;
      return;
    }
    interact();
    const id = hit(event.clientX, event.clientY);
    const motion = id ? movable(id) : undefined;
    active = {
      pointer: event.pointerId, x: event.clientX, y: event.clientY,
      time: performance.now(), id, motion, held: false, purrHold: false, timer: 0,
    };
    if (motion) {
      controls.enabled = false;
      try { canvas.setPointerCapture(event.pointerId); } catch { /* synthetic */ }
      active.timer = window.setTimeout(startHold, HOLD_MS);
      event.stopImmediatePropagation();
    } else if (id === 'catA') {
      // Allow hold-to-purr on Pharaoh even when dragging is disabled (e.g. inside Wardrobe)
      active.timer = window.setTimeout(startHold, HOLD_MS);
    }
  }, true);

  canvas.addEventListener('pointermove', event => {
    const current = active;
    if (!current || event.pointerId !== current.pointer) return;
    if (!current.motion) {
      if (current.id === 'catA' && !current.purrHold && Math.hypot(event.clientX - current.x, event.clientY - current.y) >= 10) {
        window.clearTimeout(current.timer);
      }
      return;
    }
    if (!current.held && Math.hypot(event.clientX - current.x, event.clientY - current.y) >= 8) startHold();
    if (current.held && aim(event.clientX, event.clientY)) current.motion.holdAt.copy(cursor).add(offset);
    event.stopImmediatePropagation();
  }, true);

  const end = (event: PointerEvent) => {
    const current = active;
    if (!current || event.pointerId !== current.pointer) return;
    active = undefined;
    window.clearTimeout(current.timer);
    const wasPurrHold = current.purrHold;
    if (wasPurrHold && current.id) onHoldChange?.(current.id, false);
    if (current.motion) {
      event.stopImmediatePropagation();
      controls.enabled = true;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      if (current.held) {
        const { x, z } = current.motion.holdAt;
        if (event.type === 'pointercancel' || !current.id || !drop(current.id, x, z)) current.motion.release();
        return;
      }
    }
    if (event.type === 'pointercancel' || wasPurrHold) return;
    const distance = Math.hypot(event.clientX - current.x, event.clientY - current.y);
    const elapsed = performance.now() - current.time;
    if (distance < 8 && elapsed < HOLD_MS + 30 && current.id) tap(current.id);
    else if (distance >= 8) orbit();
  };
  canvas.addEventListener('pointerup', end, true);
  canvas.addEventListener('pointercancel', end, true);
}
