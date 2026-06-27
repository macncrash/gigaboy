// Unified input: keyboard (desktop) + dual-thumb touch (mobile, per the HUD spec).
// Left thumb / A-D / arrows -> steering. Right thumb swipe or click -> throw.
// Shift / sustained left-thumb-up -> boost.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.onThrow = null;
    this.boost = false;

    this._keys = new Set();
    this._steerTouchId = null;
    this._steerValue = 0;
    this._throwStart = null;

    this._kd = (e) => this._keys.add(e.key.toLowerCase());
    this._ku = (e) => this._keys.delete(e.key.toLowerCase());
    this._down = (e) => this._pointerDown(e);
    this._move = (e) => this._pointerMove(e);
    this._up = (e) => this._pointerUp(e);
  }

  enable() {
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    this.canvas.addEventListener('pointerdown', this._down);
    window.addEventListener('pointermove', this._move);
    window.addEventListener('pointerup', this._up);
  }

  disable() {
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    this.canvas.removeEventListener('pointerdown', this._down);
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._up);
    this._keys.clear();
    this._steerTouchId = null;
    this._steerValue = 0;
    this.boost = false;
  }

  dispose() {
    this.disable();
  }

  steerAxis() {
    let k = 0;
    if (this._keys.has('a') || this._keys.has('arrowleft')) k -= 1;
    if (this._keys.has('d') || this._keys.has('arrowright')) k += 1;
    this.boost =
      this._keys.has('shift') ||
      this._keys.has('w') ||
      this._keys.has('arrowup') ||
      this.boost;
    return k || this._steerValue;
  }

  _pointerDown(e) {
    // Left half of the screen drives steering; right half arms a throw swipe.
    if (e.clientX < window.innerWidth / 2) {
      this._steerTouchId = e.pointerId;
      this._steerOrigin = e.clientX;
    } else {
      this._throwStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    }
  }

  _pointerMove(e) {
    if (e.pointerId === this._steerTouchId) {
      const dx = e.clientX - this._steerOrigin;
      this._steerValue = Math.max(-1, Math.min(1, dx / 80));
      this.boost = e.clientY < window.innerHeight * 0.4;
    }
  }

  _pointerUp(e) {
    if (e.pointerId === this._steerTouchId) {
      this._steerTouchId = null;
      this._steerValue = 0;
      this.boost = false;
    }
    if (this._throwStart && e.pointerId === this._throwStart.id) {
      const dx = e.clientX - this._throwStart.x;
      const dy = e.clientY - this._throwStart.y;
      // A swipe gives a direction; a tap throws straight at the nearest porch.
      const len = Math.hypot(dx, dy);
      const dir = len > 12 ? { x: dx / len, y: dy / len } : { x: 0, y: -1 };
      this.onThrow?.(dir);
      this._throwStart = null;
    }
  }
}
