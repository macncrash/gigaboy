// Tiny synchronous event bus. Gameplay emits; FX, audio and UI subscribe.
// The event catalogue (names + payloads) lives in ./events.js.
export class EventBus {
  constructor() {
    this._map = new Map(); // type -> Set<fn>
    this._any = new Set(); // fn(type, payload) — debug/telemetry taps
  }

  /** Subscribe; returns an unsubscribe function. */
  on(type, fn) {
    let set = this._map.get(type);
    if (!set) this._map.set(type, (set = new Set()));
    set.add(fn);
    return () => this.off(type, fn);
  }

  /** Subscribe for a single delivery. */
  once(type, fn) {
    const off = this.on(type, (payload) => {
      off();
      fn(payload);
    });
    return off;
  }

  off(type, fn) {
    this._map.get(type)?.delete(fn);
  }

  /** Observe every event (type, payload). Used by Debug's ring buffer. */
  onAny(fn) {
    this._any.add(fn);
    return () => this._any.delete(fn);
  }

  /** Synchronously call every listener of `type`, in subscription order. */
  emit(type, payload = {}) {
    for (const fn of this._any) fn(type, payload);
    const set = this._map.get(type);
    if (!set) return;
    for (const fn of [...set]) fn(payload);
  }

  /** Drop all listeners (or only those of one type). */
  clear(type) {
    if (type) this._map.delete(type);
    else {
      this._map.clear();
      this._any.clear();
    }
  }
}
