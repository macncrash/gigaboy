// Mood presets: sky, sun, ambient and fog for a time of day. One source for
// the game (Atmosphere) and the asset viewer. Colours are sRGB hex; sun `dir`
// points FROM the scene TO the sun. The street runs along Z and the rider
// travels toward -Z, so +Z is "behind the camera".
//
// Calibration: with MeshStandardMaterial, a sunlit surface shows roughly its
// palette colour when  sun.intensity * cos / PI + hemi.intensity / PI ~= 1.1
// and shade sits near 0.5. Keep new presets inside that envelope or the
// palette washes out / goes muddy.
export const PRESETS = {
  golden_morning: {
    sky: { top: '#3d8fde', mid: '#9fc9f2', horizon: '#f3dfbf', ground: '#cdbf9e' },
    sun: { dir: [0.5, 0.58, 0.64], color: '#ffe6c2', intensity: 3.3, disc: 1 },
    hemi: { sky: '#d6e8ff', ground: '#b3a98a', intensity: 1.7 },
    fog: { color: '#e6dcc8', near: 70, far: 300 },
    clouds: { cover: 0.46, lit: '#fff8ea', shade: '#c5bccb', speed: 0.004 },
    stars: 0, exposure: 1.0, emit: 0.0,
  },
  noon: {
    sky: { top: '#2b7ad6', mid: '#93c6f3', horizon: '#c4e3f8', ground: '#b9c9c4' },
    sun: { dir: [0.28, 0.86, 0.42], color: '#fff7ea', intensity: 3.5, disc: 1 },
    hemi: { sky: '#dcecff', ground: '#a9b08f', intensity: 1.8 },
    fog: { color: '#cfe4f2', near: 90, far: 340 },
    clouds: { cover: 0.4, lit: '#ffffff', shade: '#b9c3d6', speed: 0.004 },
    stars: 0, exposure: 1.0, emit: 0.0,
  },
  sunset: {
    sky: { top: '#3f55ad', mid: '#9a86c9', horizon: '#ffb27a', ground: '#b98f7c' },
    sun: { dir: [-0.62, 0.27, -0.6], color: '#ff9c5c', intensity: 3.4, disc: 1.4 },
    hemi: { sky: '#c2b1e4', ground: '#8a6a58', intensity: 1.5 },
    fog: { color: '#eeb194', near: 55, far: 260 },
    clouds: { cover: 0.52, lit: '#ffd0a0', shade: '#8a6a9c', speed: 0.004 },
    stars: 0, exposure: 1.0, emit: 0.6,
  },
  night: {
    sky: { top: '#060a20', mid: '#111b47', horizon: '#232e5c', ground: '#141a33' },
    sun: { dir: [-0.42, 0.7, 0.5], color: '#a9bcff', intensity: 0.9, disc: 0.6 },
    hemi: { sky: '#5a6cb4', ground: '#1d1b2c', intensity: 0.95 },
    fog: { color: '#18203f', near: 45, far: 220 },
    clouds: { cover: 0.34, lit: '#3a4678', shade: '#131a3a', speed: 0.003 },
    stars: 1, exposure: 1.0, emit: 1.0,
  },
};

export const preset = (name) => PRESETS[name] ?? PRESETS.golden_morning;
