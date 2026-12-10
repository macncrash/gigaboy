// Mood presets: sky, sun, ambient, fog and backdrop for a time of day. One
// source for the game (Atmosphere) and the asset viewer. Colours are sRGB hex;
// sun `dir` points FROM the scene TO the sun. The street runs along Z and the
// rider travels toward -Z, so +Z is "behind the camera" and a sun with -Z
// stands in front of the chase camera (backlit, long shadows toward you).
//
// Calibration: with MeshStandardMaterial, a sunlit surface shows roughly its
// palette colour when  sun.intensity * cos / PI + hemi.intensity / PI ~= 1.1
// and shade sits near 0.5. Keep new presets inside that envelope or the
// palette washes out / goes muddy. (A low sun lights walls facing it at
// cos ~0.5-0.9 but the ground at only sin(elevation): low-sun presets carry a
// little more sun so the road stays readable.)
//
// Fields (all colours sRGB):
//   sky      { top, mid, horizon, ground, glow }       glow: horizon brightening toward the sun
//   sun      { dir, color, intensity, disc }           disc: sun disc + halo strength (0 = hidden)
//   moon?    { dir, size, color }                      size: angular radius in radians
//   hemi     { sky, ground, intensity }
//   rim      { color, intensity }                      kicker light opposite the sun (no shadows)
//   fog      { color, near, far, height, falloff, glow, sunColor? }
//            height: 0..1 how much roofs/treetops escape the fog; glow: sun in-scatter;
//            iso: haze over the far part of an orthographic (iso) view 0..1
//   clouds   { cover, thick, lit, shade, under, underAmount, cirrus, haze, speed, shadow }
//            cover 0..1; thick: slab depth (domed tops); under: base colour lit from below
//            at a low sun; cirrus 0..1; shadow: drifting cloud shadows on the ground 0..1
//   backdrop { light, sat, skyline, hazeStart, hazeL, hazeMax, mirror }
//            hills/town brightness and saturation; skyline: which town lies beyond the
//            street (atmosphere/skylines.js); haze: atmospheric perspective by true distance
//            (m) 1 - exp(-(d - start) / L), at most hazeMax; mirror flips it (the mirror world)
//   rain?    { amount, lightning, wet, puddles }       streaks/splashes 0..1, lightning rate,
//                                                      road wetness 0..1, puddle cover 0..1
//   windows? 0..1 building windows lit (defaults from emit)
//   stars, exposure, emit                              emit 0..1: lamps / windows / headlight
export const PRESETS = {
  // Level 1. Low warm sun behind the right shoulder, peach horizon, a few
  // fair-weather cumulus. The look the owner signed off.
  golden_morning: {
    sky: { top: '#3a86d8', mid: '#98c4f0', horizon: '#f6dcb6', ground: '#e8d8bf', glow: 0.35 },
    sun: { dir: [0.74, 0.34, 0.58], color: '#ffd9a8', intensity: 3.9, disc: 1 },
    hemi: { sky: '#c4d8f6', ground: '#a89c80', intensity: 1.45 },
    rim: { color: '#b8ccff', intensity: 0.35 },
    fog: { color: '#eadcc6', near: 55, far: 250, iso: 0.5, height: 0.45, falloff: 0.05, glow: 0.35 },
    clouds: {
      cover: 0.38, thick: 0.55, lit: '#fffaf0', shade: '#c3c4d4', under: '#ffe2c4', underAmount: 0.35,
      cirrus: 0.45, haze: 0.6, speed: 0.004, shadow: 0.34,
    },
    backdrop: { light: 1.0, sat: 0.9, skyline: 'valley', hazeL: 3600, hazeMax: 0.8 },
    stars: 0, exposure: 1.0, emit: 0.0,
  },
  // Level 2. High sun, deep saturated blue, towering bright cumulus with crisp
  // shadows sweeping over the street.
  noon: {
    sky: { top: '#1f6fd0', mid: '#7fb8ef', horizon: '#c8e4f6', ground: '#d2e2ea', glow: 0.12 },
    sun: { dir: [0.3, 0.88, 0.36], color: '#fffaf0', intensity: 4.0, disc: 1 },
    hemi: { sky: '#d4e6ff', ground: '#a9b08f', intensity: 1.55 },
    rim: { color: '#ffffff', intensity: 0.25 },
    fog: { color: '#cfe2f0', near: 70, far: 290, iso: 0.35, height: 0.5, falloff: 0.05, glow: 0.15 },
    clouds: {
      cover: 0.37, thick: 0.8, lit: '#ffffff', shade: '#b4c0d4', under: '#dfe8f2', underAmount: 0.15,
      cirrus: 0.2, haze: 0.5, speed: 0.005, shadow: 0.5,
    },
    backdrop: { light: 1.05, sat: 1.0, skyline: 'mountains', hazeL: 4500, hazeMax: 0.75 },
    stars: 0, exposure: 1.0, emit: 0.0,
  },
  // Level 3. The sun sits low over the far end of the street (in view of the
  // chase camera), shadows stream toward you, clouds glow from underneath.
  sunset: {
    sky: { top: '#2e3f94', mid: '#8a79c2', horizon: '#ffad70', ground: '#e79e7e', glow: 0.9 },
    sun: { dir: [-0.66, 0.15, -0.74], color: '#ff9a52', intensity: 5.0, disc: 1.5 },
    hemi: { sky: '#b4a6e6', ground: '#7a5e54', intensity: 1.4 },
    rim: { color: '#9fb0ff', intensity: 0.7 },
    fog: { color: '#e9a890', near: 45, far: 235, height: 0.5, falloff: 0.05, glow: 0.8, iso: 0.55, sunColor: '#ffb36b' },
    clouds: {
      cover: 0.48, thick: 0.4, lit: '#ffc8a0', shade: '#6f5a92', under: '#ff8a5c', underAmount: 0.85,
      cirrus: 0.65, haze: 0.5, speed: 0.004, shadow: 0.2,
    },
    backdrop: { light: 0.8, sat: 0.8, skyline: 'downtown', hazeL: 2000, hazeMax: 0.72 },
    stars: 0, exposure: 1.0, emit: 0.6,
  },
  // Level 5. Moon over the far end of the street, stars, deep blue ambient
  // that still shows the road and hazards; warm windows and lamps.
  night: {
    sky: { top: '#050920', mid: '#0f1a46', horizon: '#26346a', ground: '#1a2246', glow: 0.0 },
    sun: { dir: [-0.42, 0.7, 0.5], color: '#a9bcff', intensity: 0.9, disc: 0 },
    moon: { dir: [-0.32, 0.3, -0.9], size: 0.042, color: '#f3efe0' },
    hemi: { sky: '#5a6cb4', ground: '#1d1b2c', intensity: 0.95 },
    rim: { color: '#7f9cff', intensity: 0.9 },
    fog: { color: '#1a2348', near: 38, far: 210, iso: 0.5, height: 0.5, falloff: 0.05, glow: 0.35, sunColor: '#5f6fa8' },
    clouds: {
      cover: 0.32, thick: 0.35, lit: '#46528a', shade: '#121836', under: '#2b3566', underAmount: 0.3,
      cirrus: 0.3, haze: 0.7, speed: 0.003, shadow: 0.0,
    },
    backdrop: { light: 0.24, sat: 0.6, skyline: 'citynight', hazeL: 3000, hazeMax: 0.7 },
    stars: 1.25, exposure: 1.0, emit: 1.0,
  },
  // Level 4, rain. A low, dark cloud deck, flat cool light, barely-there
  // shadows, close grey haze; rain falling, a wet road mirroring the lamps and
  // headlights, lightning flickering far off; lamps and windows on.
  overcast_rain: {
    sky: { top: '#4f5866', mid: '#6b7480', horizon: '#959ca4', ground: '#8a9198', glow: 0.0 },
    sun: { dir: [0.25, 0.85, 0.45], color: '#e0e8f0', intensity: 0.95, disc: 0 },
    hemi: { sky: '#bccad8', ground: '#6f776d', intensity: 2.3 },
    rim: { color: '#d8e2ec', intensity: 0.3 },
    fog: { color: '#959da6', near: 18, far: 160, iso: 0.6, height: 0.3, falloff: 0.04, glow: 0.0 },
    clouds: {
      cover: 0.98, thick: 0.3, lit: '#8e97a3', shade: '#4a525e', under: '#626a77', underAmount: 0.3,
      cirrus: 0.0, haze: 0.85, speed: 0.009, shadow: 0.0,
    },
    backdrop: { light: 0.66, sat: 0.5, skyline: 'milltown', hazeStart: 120, hazeL: 900, hazeMax: 0.93 },
    rain: { amount: 1, lightning: 1, wet: 1, puddles: 0.55 },
    windows: 0.65,
    stars: 0, exposure: 1.0, emit: 0.62,
  },
  // Level 6, the mirror world: teal sky, magenta horizon, a mint-green sun on
  // the wrong side, magenta-lit clouds. Wrong but still readable.
  bizarro_dusk: {
    sky: { top: '#0b3b4a', mid: '#1f8a8c', horizon: '#ff5fb4', ground: '#c45a9e', glow: 0.8 },
    sun: { dir: [0.45, 0.26, -0.86], color: '#e4fff0', intensity: 3.9, disc: 1.6 },
    hemi: { sky: '#e2dcf4', ground: '#5a6a62', intensity: 1.6 },
    rim: { color: '#ff7ad9', intensity: 0.7 },
    fog: { color: '#b98aa8', near: 80, far: 270, height: 0.55, falloff: 0.05, glow: 0.7, iso: 0.3, sunColor: '#8affc4' },
    clouds: {
      cover: 0.44, thick: 0.45, lit: '#ffb3e6', shade: '#5a4f9a', under: '#7affc0', underAmount: 0.35,
      cirrus: 0.55, haze: 0.5, speed: 0.006, shadow: 0.2,
    },
    backdrop: { light: 0.8, sat: 0.85, skyline: 'bizarro', hazeL: 2000, hazeMax: 0.75, mirror: true },
    stars: 0.35, exposure: 1.0, emit: 0.7,
  },
};

export const PRESET_NAMES = Object.keys(PRESETS);

export const preset = (name) => PRESETS[name] ?? PRESETS.golden_morning;
