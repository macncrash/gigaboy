// The GIGaBOY wordmark, drawn as SVG strokes (no font involved): a heavy
// monoline italic built on a 100-unit cap height, inked in the paper's ink
// with an offset "misregistered" second plate in delivery orange, and the
// lowercase "a" in the courier's neon. Colours come from CSS (.wm-*), so the
// same mark works on newsprint, on the dark pause card and in the HUD.
const STROKE = 24;

// [advance width, path data] per glyph, local coordinates, y down, cap 0..100.
const GLYPHS = {
  G: [80, 'M68 36Q68 12 42 12H38Q12 12 12 38V62Q12 88 38 88H42Q68 88 68 62V54H42'],
  I: [24, 'M12 0V100'],
  a: [70, 'M58 63Q58 48 39 48H33Q12 48 12 68Q12 88 33 88H39Q58 88 58 73M58 36V100'],
  B: [82, 'M12 0V100M12 12H44Q66 12 66 31Q66 50 44 50H12M12 50H48Q70 50 70 69Q70 88 48 88H12'],
  O: [80, 'M40 12H38Q12 12 12 38V62Q12 88 38 88H42Q68 88 68 62V38Q68 12 42 12Z'],
  Y: [82, 'M5 -8 41 48 77 -8M41 44V100'],
};
const GAP = 7;
const SKEW = -10; // degrees

function word(text) {
  let x = 0;
  const parts = [];
  for (const ch of text) {
    const g = GLYPHS[ch];
    if (!g) continue;
    parts.push({ ch, x, d: g[1] });
    x += g[0] + GAP;
  }
  return { parts, width: x - GAP };
}

let uid = 0;

/**
 * SVG markup for the wordmark. opts.cls: extra class; opts.label: accessible
 * name (default "GIGaBOY"); opts.plate: draw the offset orange plate.
 */
export function wordmark({ cls = '', label = 'GIGaBOY', plate = true } = {}) {
  const { parts, width } = word('GIGaBOY');
  const id = `wmclip${++uid}`;
  const pad = 22;
  const W = width + pad * 2;
  const glyphs = (klass) =>
    parts
      .map((p) => `<path class="${p.ch === 'a' ? `${klass} wm-a` : klass}" transform="translate(${p.x} 0)" d="${p.d}"/>`)
      .join('');
  return `<svg class="wordmark ${cls}" viewBox="0 -6 ${W} 114" role="img" aria-label="${label}" focusable="false">
    <defs><clipPath id="${id}"><rect x="-40" y="0" width="${W + 80}" height="100"/></clipPath></defs>
    <g transform="translate(${pad + 14} 0) skewX(${SKEW})" fill="none" stroke-width="${STROKE}" stroke-linejoin="miter" stroke-linecap="butt">
      ${plate ? `<g clip-path="url(#${id})" transform="translate(6 6)" class="wm-plate">${glyphs('wm-p')}</g>` : ''}
      <g clip-path="url(#${id})" class="wm-ink">${glyphs('wm-i')}</g>
    </g>
  </svg>`;
}
