// Local high-score table (top 10), persisted in localStorage. No backend — each
// device keeps its own board, so it's you + whoever plays on the same browser.
const KEY = 'gigaboy.leaderboard';
const MAX = 10;

export function loadLeaderboard() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

// Insert a score, keep the top 10, and return its rank (0-based) or -1 if it
// didn't make the cut.
export function submitScore(entry) {
  const list = loadLeaderboard();
  const row = {
    name: (entry.name || 'YOU').slice(0, 12),
    score: Math.round(entry.score),
    level: entry.level || '',
    delivered: entry.delivered || 0,
    date: entry.date || 0,
  };
  list.push(row);
  list.sort((a, b) => b.score - a.score);
  const top = list.slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(top));
  } catch (e) {
    // storage unavailable; leaderboard stays in-memory only
  }
  return top.indexOf(row);
}

export function clearLeaderboard() {
  try {
    localStorage.removeItem(KEY);
  } catch (e) {
    // ignore
  }
}
