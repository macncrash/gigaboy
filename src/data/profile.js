// Persistent-ish player profile. Loaded from localStorage so the star rating
// and tips survive page reloads, matching the PRD's PlayerProfile bindings.
const KEY = 'gigaboy.profile';

const DEFAULT_PROFILE = {
  starRating: 5.0,
  tips: 0, // soft currency
  selectedVehicle: 'ebike',
};

export function loadProfile() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch (e) {
    // ignore corrupt storage
  }
  return { ...DEFAULT_PROFILE };
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch (e) {
    // storage unavailable; keep going in-memory
  }
}
