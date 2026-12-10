// Classifieds: spend tips on permanent upgrades. Each ad is an article with a
// real Buy button (data-act buy, data-id). onBuy(id) mutates + saves the
// profile; the flow then re-renders the page in place (Shop.refresh).
import { UPGRADES, upgradeCost } from '../../data/upgrades.js';
import { chip, esc, money, page, sectionHead, wire } from '../gazette/paper.js';
import { icon } from '../gazette/icons.js';
import { clean } from '../gazette/headlines.js';

const AD = {
  bags: { glyph: 'bag', head: 'Thermal Bags', effect: '+2 orders carried per level' },
  arm: { glyph: 'target', head: 'Throwing Arm', effect: 'A bigger landing zone per level' },
  battery: { glyph: 'bolt', head: 'Battery', effect: '12% less boost drain per level' },
};

function body(profile) {
  const ads = UPGRADES.map((u, i) => {
    const a = AD[u.id] || { glyph: 'wrench', head: clean(u.name), effect: clean(u.effect) };
    const level = profile.upgrades[u.id] || 0;
    const maxed = level >= u.max;
    const cost = upgradeCost(u, level);
    const afford = profile.tips >= cost;
    let lv = '';
    for (let k = 0; k < u.max; k++) lv += `<i class="${k < level ? 'on' : ''}"></i>`;
    const label = maxed ? 'Sold out' : afford ? `Buy · ${money(cost)}` : `Need ${money(cost)}`;
    return `<article class="gz-ad${maxed ? ' maxed' : ''}">
      <p class="gz-ad-kicker">For sale · No. ${i + 1}</p>
      <h3 class="gz-ad-head">${icon(a.glyph)}<span>${esc(a.head)}</span></h3>
      <p class="gz-ad-copy">${esc(clean(u.desc))}</p>
      <p class="gz-ad-effect">${esc(a.effect)}</p>
      <p class="gz-ad-level"><span class="gz-pips" aria-label="level ${level} of ${u.max}">${lv}</span><small>Level ${level} of ${u.max}</small></p>
      <button type="button" class="gz-buy${afford && !maxed ? ' can' : ''}" data-act="buy" data-id="${u.id}"${maxed || !afford ? ' disabled' : ''}>${label}</button>
    </article>`;
  }).join('');
  return `<div class="gz-ads">${ads}</div>
    <div class="gz-actions">${chip({ act: 'back', label: 'Back', glyph: 'back' })}</div>`;
}

function head(profile) {
  return sectionHead({
    section: 'Section B1 · Classifieds',
    title: 'Upgrades',
    glyph: 'wrench',
    deck: `Your account: <b class="gz-balance">${money(profile.tips)}</b> in tips. Upgrades are yours for every shift.`,
  });
}

export function Shop({ profile, onBuy, onBack }) {
  const el = page({ id: 'shop', head: head(profile), body: body(profile), wide: true });
  el._wire = () =>
    wire(el, {
      buy: (e, b) => onBuy(b.dataset.id),
      back: onBack,
    });
  el._wire();
  return el;
}

// Re-render in place after a purchase, keeping focus on the same ad.
Shop.refresh = function (el, profile, onBuy, onBack) {
  const focusId = document.activeElement?.dataset?.id;
  el.querySelector('.gz-head').innerHTML = head(profile);
  el.querySelector('.gz-body').innerHTML = body(profile);
  wire(el, { buy: (e, b) => onBuy(b.dataset.id), back: onBack });
  const again = focusId && el.querySelector(`[data-id="${focusId}"]`);
  (again && !again.disabled ? again : el.querySelector('[data-act="back"]'))?.focus({ preventScroll: true });
};
