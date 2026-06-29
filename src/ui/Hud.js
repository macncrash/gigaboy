// In-Game HUD overlay: ammo + stamina (top-left), score + stars (top-right),
// floating combat text, and touch-zone hints (bottom). Pure DOM over the canvas.
export class Hud {
  constructor(root) {
    this.root = root;
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="hud-tl">
        <div class="ammo" data-ammo>🍔 x 0</div>
        <div class="stamina" data-stamina></div>
        <div class="powerups" data-powerups></div>
      </div>
      <div class="hud-tr">
        <div class="score" data-score>$0.00</div>
        <div class="combo" data-combo></div>
        <div data-penalties style="font-size:.8rem;color:var(--danger);min-height:1em"></div>
        <div class="stars" data-stars>★★★★★</div>
        <div data-progress style="font-size:.8rem;opacity:.7">0 / 0</div>
      </div>
      <div class="timer" data-timer></div>
      <div class="knockdown" data-knockdown>🚲💥 WIPED OUT!<br /><span>getting back up…</span></div>
      <div class="touch-hint left">A / D steer · ↑ boost · ↓ brake · Tab music · +/- vol · ⌘P pause</div>
      <div class="touch-hint right">Space throw — line the marker up on the mat (mailbox = bonus)</div>
    `;
    this.ammoEl = this.el.querySelector('[data-ammo]');
    this.staminaEl = this.el.querySelector('[data-stamina]');
    this.scoreEl = this.el.querySelector('[data-score]');
    this.starsEl = this.el.querySelector('[data-stars]');
    this.progressEl = this.el.querySelector('[data-progress]');
    this.penaltiesEl = this.el.querySelector('[data-penalties]');
    this.timerEl = this.el.querySelector('[data-timer]');
    this.knockEl = this.el.querySelector('[data-knockdown]');
    this.powerupsEl = this.el.querySelector('[data-powerups]');
    this.comboEl = this.el.querySelector('[data-combo]');
  }

  mount() {
    this.root.appendChild(this.el);
  }
  unmount() {
    this.el.remove();
  }

  update(s) {
    this.ammoEl.textContent = `🍔 x ${s.ammo}`;
    this.ammoEl.classList.toggle('empty', s.ammo <= 0);
    this.staminaEl.style.setProperty('--pct', `${Math.round(s.stamina * 100)}%`);
    this.scoreEl.textContent = `$${s.score.toFixed(2)}`;
    this.starsEl.textContent = renderStars(s.stars);
    this.progressEl.textContent = `${s.delivered} / ${s.target}`;
    this.penaltiesEl.textContent = s.penalties > 0 ? `penalties -$${s.penalties}` : '';
    if (s.combo >= 2) {
      this.comboEl.textContent = `🔥 ${s.combo}x combo`;
      this.comboEl.style.display = 'block';
    } else {
      this.comboEl.style.display = 'none';
    }
    if (s.timeLeft != null) {
      const t = Math.ceil(s.timeLeft);
      const mm = Math.floor(t / 60);
      const ss = String(t % 60).padStart(2, '0');
      this.timerEl.textContent = `⏱ ${mm}:${ss}`;
      this.timerEl.classList.toggle('low', s.timeLeft <= 15);
    } else {
      this.timerEl.textContent = '';
    }
    this.knockEl.style.display = s.knockedDown ? 'block' : 'none';
    this._renderPowerups(s.powerups || []);
  }

  _renderPowerups(list) {
    this.powerupsEl.innerHTML = list
      .map((p) => {
        const pct = Math.max(0, Math.min(100, (p.remaining / p.duration) * 100));
        return `<div class="pu-chip"><span>${p.icon} ${p.name}</span>
          <i style="width:${pct}%"></i></div>`;
      })
      .join('');
  }

  // Floating combat text at a screen position (px).
  float(text, kind, x, y) {
    const f = document.createElement('div');
    f.className = `float-text ${kind}`;
    f.textContent = text;
    f.style.left = `${x}px`;
    f.style.top = `${y}px`;
    this.el.appendChild(f);
    setTimeout(() => f.remove(), 1000);
  }

  shake() {
    const c = document.getElementById('game-canvas');
    c.animate(
      [
        { transform: 'translate(0,0)' },
        { transform: 'translate(-8px,4px)' },
        { transform: 'translate(7px,-5px)' },
        { transform: 'translate(-4px,3px)' },
        { transform: 'translate(0,0)' },
      ],
      { duration: 220 }
    );
  }
}

function renderStars(n) {
  const full = Math.floor(n);
  const half = n - full >= 0.5;
  let out = '★'.repeat(full);
  if (half) out += '⯨';
  out += '☆'.repeat(Math.max(0, 5 - full - (half ? 1 : 0)));
  return out;
}
