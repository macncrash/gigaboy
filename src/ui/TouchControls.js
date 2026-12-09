// On-screen touch controls for mobile: visible buttons that drive the same
// input intents as the keyboard (steer axis, throw, boost, brake, pause).
// Multi-touch works because each button captures its own pointer, so you can
// steer with one thumb and throw with the other.
export class TouchControls {
  constructor(root) {
    this.root = root;
    this.steer = 0;
    this.boost = false;
    this.brake = false;
    this.onThrow = null;
    this.onPause = null;

    this.el = document.createElement('div');
    this.el.className = 'touch-controls';
    this.el.innerHTML = `
      <button class="tc-btn tc-steer" data-steer="-1" aria-label="steer left">‹</button>
      <button class="tc-btn tc-steer" data-steer="1" aria-label="steer right">›</button>
      <button class="tc-btn tc-brake" data-hold="brake">BRAKE</button>
      <button class="tc-btn tc-boost" data-hold="boost">BOOST</button>
      <button class="tc-btn tc-throw" data-throw aria-label="throw">THROW</button>
      <button class="tc-btn tc-pause" data-pause aria-label="pause">❚❚</button>
    `;
    this._wire();
  }

  _wire() {
    for (const btn of this.el.querySelectorAll('.tc-btn')) {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try {
          btn.setPointerCapture(e.pointerId);
        } catch (err) {
          /* older browsers */
        }
        btn.classList.add('active');
        if (btn.dataset.steer) this.steer = +btn.dataset.steer;
        else if (btn.dataset.hold === 'boost') this.boost = true;
        else if (btn.dataset.hold === 'brake') this.brake = true;
        else if ('throw' in btn.dataset) this.onThrow?.();
        else if ('pause' in btn.dataset) this.onPause?.();
      });
      const release = () => {
        btn.classList.remove('active');
        // Only clear steer if this button owned the current direction, so
        // releasing one steer button doesn't cancel the other still held.
        if (btn.dataset.steer && this.steer === +btn.dataset.steer) this.steer = 0;
        else if (btn.dataset.hold === 'boost') this.boost = false;
        else if (btn.dataset.hold === 'brake') this.brake = false;
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
    }
  }

  mount() {
    this.reset();
    this.root.appendChild(this.el);
  }
  unmount() {
    this.el.remove();
    this.reset();
  }
  reset() {
    this.steer = 0;
    this.boost = false;
    this.brake = false;
  }
}
