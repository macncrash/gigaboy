// UI-side records kept on the profile under `profile.gz` (additive: the
// profile module stores whatever the object carries, and loadProfile()
// shallow-merges, so older saves simply lack the field):
//   gz.reached        highest level index opened (0-based)
//   gz.best[i]        { score, net, stars, delivered, target, success } best run per level
//   gz.issue          edition number (shifts finished)
//   gz.settings       { volume, muted, track, quality, reduceMotion }
const prefersReduced = () => {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

export function records(profile) {
  if (!profile.gz || typeof profile.gz !== 'object') profile.gz = {};
  const gz = profile.gz;
  if (!Number.isFinite(gz.reached)) gz.reached = profile.levelIndex | 0;
  gz.reached = Math.max(gz.reached, profile.levelIndex | 0);
  if (!gz.best || typeof gz.best !== 'object') gz.best = {};
  if (!Number.isFinite(gz.issue)) gz.issue = 1;
  gz.settings = {
    volume: 0.5,
    muted: false,
    track: 0,
    quality: 'auto',
    reduceMotion: prefersReduced(),
    ...(gz.settings || {}),
  };
  return gz;
}

/** Fold a finished shift into the records. Returns { newBest }. */
export function recordShift(profile, levelIndex, result, { levels = 6 } = {}) {
  const gz = records(profile);
  gz.issue++;
  const prev = gz.best[levelIndex];
  const entry = {
    score: Math.round(result.score || 0),
    net: +(+result.net || 0).toFixed(2),
    stars: +(+result.stars || 0).toFixed(1),
    delivered: result.delivered | 0,
    target: result.target | 0,
    success: !!result.success,
  };
  const better = !prev || (entry.success && !prev.success) || (entry.success === prev.success && entry.score > prev.score);
  if (better) gz.best[levelIndex] = entry;
  if (result.success) gz.reached = Math.min(levels - 1, Math.max(gz.reached, levelIndex + 1));
  return { newBest: better && entry.score > 0 };
}
