// Persistent-ish player profile. Loaded from localStorage so the star rating
// and tips survive page reloads, matching the PRD's PlayerProfile bindings.
const KEY = 'gigaboy.profile';

const DEFAULT_PROFILE = {
  starRating: 5.0,
  tips: 0, // soft currency
  selectedVehicle: 'ebike',
  name: 'YOU', // leaderboard handle
  upgrades: { bags: 0, arm: 0, battery: 0 }, // owned upgrade levels
  levelIndex: 0, // campaign position (0-based), advanced on a completed shift
  cameraPick: null, // 'iso' | 'chase' once the player toggles (C / CAM); null = the default view
};

export function loadProfile() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Shallow-merge top level, but deep-merge the nested upgrades object so
      // newly-added upgrade ids still get their default level.
      return {
        ...DEFAULT_PROFILE,
        ...parsed,
        upgrades: { ...DEFAULT_PROFILE.upgrades, ...(parsed.upgrades || {}) },
      };
    }
  } catch (e) {
    // ignore corrupt storage
  }
  return { ...DEFAULT_PROFILE, upgrades: { ...DEFAULT_PROFILE.upgrades } };
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch (e) {
    // storage unavailable; keep going in-memory
  }
}
