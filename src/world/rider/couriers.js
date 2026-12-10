// Which bike, courier and clip library each ride uses (data/vehicles.js id).
// Every entry falls back cleanly while a model is still in flight: a missing
// bike falls back to the e-bike *with the e-bike's clips* (the clips are
// authored to that bike's seat and pedals); a missing courier to char_rider.
const RIDES = {
  ebike: { bike: 'veh_ebike', courier: 'char_rider', clips: 'anim_rider_ebike', pedals: true },
  euni: { bike: 'veh_euni', courier: 'char_rider_zoomer', clips: 'anim_rider_euni', pedals: true },
  moped: { bike: 'veh_moped', courier: 'char_rider_multiapper', clips: 'anim_rider_moped', pedals: false },
};
const FALLBACK = RIDES.ebike;

/** { bike, courier, clips, pedals, fallback } resolved against what is loaded. */
export function resolveRide(id, assets) {
  const want = RIDES[id] || FALLBACK;
  const has = (n) => !!n && assets.has(n);
  const bikeOk = has(want.bike);
  const ride = bikeOk ? { ...want } : { ...FALLBACK, courier: want.courier };
  if (!has(ride.clips)) ride.clips = FALLBACK.clips;
  if (!has(ride.courier)) ride.courier = FALLBACK.courier;
  ride.fallback = !bikeOk;
  return ride;
}
