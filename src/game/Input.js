// Input intents from keyboard, mouse, and (on mobile) the on-screen
// TouchControls. Exposes a steer axis, boost/brake flags, and an onThrow()
// callback the game reads each frame.
//   A / D or ← / →  -> steer      Space -> throw
//   ↑ / W           -> boost       ↓ / S -> brake
//   click (desktop) -> throw       touch -> on-screen buttons (this.touch)
//   game controller -> input/Gamepad.js (this.pad): stick/D-pad steer, Cross
//                      throw, R2 boost, L2 brake; it also drives the menus.
import { GamepadInput } from '../input/Gamepad.js';

export class Input {
  constructor(canvas, { bus = null } = {}) {
    this.canvas = canvas;
    this.enabled = false;
    this.pad = new GamepadInput({ active: () => this.enabled, onThrow: () => this.onThrow?.() });
    this.pad.bind(bus);
    this.onThrow = null; // () -> the standard directional throw
    this.boost = false;
    this.brake = false;
    this.touch = null; // a TouchControls instance, set by main.js (mobile)

    this._keys = new Set();
    this._spaceDown = false; // edge-detect so key auto-repeat doesn't spam throws

    this._kd = (e) => this._onKeyDown(e);
    this._ku = (e) => this._onKeyUp(e);
    this._down = (e) => this._pointerDown(e);
  }

  enable() {
    this.enabled = true;
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    this.canvas.addEventListener('pointerdown', this._down);
  }

  disable() {
    this.enabled = false;
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    this.canvas.removeEventListener('pointerdown', this._down);
    this._keys.clear();
    this._spaceDown = false;
    this.boost = false;
    this.brake = false;
  }

  dispose() {
    this.disable();
    this.pad.dispose();
  }

  /** 'gamepad' | 'touch' | 'keyboard' — what the player is holding right now. */
  get scheme() {
    if (this.pad.used) return 'gamepad';
    return this.touch && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
  }

  _onKeyDown(e) {
    if (isTyping(e)) return;
    const k = e.key.toLowerCase();
    // Space throws on the leading edge only (ignore OS key-repeat).
    if (k === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (!this._spaceDown) {
        this._spaceDown = true;
        this.onThrow?.();
      }
      return;
    }
    this._keys.add(k);
  }

  _onKeyUp(e) {
    const k = e.key.toLowerCase();
    if (k === ' ' || e.code === 'Space') {
      this._spaceDown = false;
      return;
    }
    this._keys.delete(k);
  }

  // -1 (left) .. 1 (right). Also refreshes boost/brake each frame.
  steerAxis() {
    let k = 0;
    if (this._keys.has('a') || this._keys.has('arrowleft')) k -= 1;
    if (this._keys.has('d') || this._keys.has('arrowright')) k += 1;
    const pad = this.pad;
    pad.poll(); // fresh state for this simulation step
    this.boost = this._keys.has('arrowup') || this._keys.has('w') || !!this.touch?.boost || pad.boost;
    this.brake = this._keys.has('arrowdown') || this._keys.has('s') || !!this.touch?.brake || pad.brake;
    return k || pad.steer || (this.touch ? this.touch.steer : 0);
  }

  // Desktop mouse click also throws, so the game is playable without the
  // keyboard. Touch input is handled entirely by the on-screen TouchControls.
  _pointerDown(e) {
    if (e.pointerType === 'mouse') this.onThrow?.();
  }
}

// True when a key event is aimed at a text field (so game keys stay out of it).
export function isTyping(e) {
  const t = e.target;
  if (!t || t === window || t === document) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!t.isContentEditable;
}
