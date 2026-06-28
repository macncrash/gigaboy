// Keyboard-first input (fully mouse-free), with optional touch for mobile.
//   A / D or ← / →  -> steer
//   Space           -> throw (auto-aimed at the targeted porch)
//   Shift           -> boost
// Touch (mobile): left-thumb drag steers, right-thumb tap/swipe throws.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.onThrow = null; // (dir|null) -> null means auto-aim
    this.boost = false;

    this._keys = new Set();
    this._spaceDown = false; // edge-detect so auto-repeat doesn't spam throws
    this._steerTouchId = null;
    this._steerValue = 0;
    this._throwStart = null;

    this._kd = (e) => this._onKeyDown(e);
    this._ku = (e) => this._onKeyUp(e);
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
    this._spaceDown = false;
    this._steerTouchId = null;
    this._steerValue = 0;
    this.boost = false;
  }

  dispose() {
    this.disable();
  }

  _onKeyDown(e) {
    const k = e.key.toLowerCase();
    // Space throws on the leading edge only (ignore OS key-repeat).
    if (k === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (!this._spaceDown) {
        this._spaceDown = true;
        this.onThrow?.(null); // null -> auto-aim at current target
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

  // -1 (left) .. 1 (right). Also refreshes boost state each frame.
  steerAxis() {
    let k = 0;
    if (this._keys.has('a') || this._keys.has('arrowleft')) k -= 1;
    if (this._keys.has('d') || this._keys.has('arrowright')) k += 1;
    // Boost on Up arrow / W (Shift is no longer used for speed).
    this.boost = this._keys.has('arrowup') || this._keys.has('w') || this._touchBoost;
    // Brake on Down arrow / S.
    this.brake = this._keys.has('arrowdown') || this._keys.has('s');
    return k || this._steerValue;
  }

  // ---- touch (mobile) ----
  _pointerDown(e) {
    if (e.pointerType === 'mouse') {
      // On desktop, a click also throws (auto-aim) so the game is usable
      // without touching the keyboard's space bar.
      this.onThrow?.(null);
      return;
    }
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
      this._touchBoost = e.clientY < window.innerHeight * 0.4;
    }
  }

  _pointerUp(e) {
    if (e.pointerId === this._steerTouchId) {
      this._steerTouchId = null;
      this._steerValue = 0;
      this._touchBoost = false;
    }
    if (this._throwStart && e.pointerId === this._throwStart.id) {
      const dx = e.clientX - this._throwStart.x;
      const dy = e.clientY - this._throwStart.y;
      const len = Math.hypot(dx, dy);
      // A real swipe aims; a tap auto-aims at the targeted porch.
      const dir = len > 18 ? { x: dx / len, y: dy / len } : null;
      this.onThrow?.(dir);
      this._throwStart = null;
    }
  }
}
