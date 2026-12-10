// Street layout constants — the single source of truth for the cross-section
// and streaming distances. Coordinates: the street runs along -Z (the rider
// travels toward negative Z), X is lateral, 1 unit = 1 m.

// The original game was toy-scale (houses 10 m apart). Real models need real
// lots, so the street is stretched along Z by this factor. EVERY along-street
// distance and speed tuned in the original (rider speed, hazard speeds and
// spawn offsets, throw lead, streaming) is multiplied by Z_SCALE so that every
// timing in SECONDS is unchanged. Lateral (X) distances are not scaled.
export const Z_SCALE = 1.5;

export const LANE_HALF = 3.2; // how far left/right the rider can steer
export const SEGMENT = 10 * Z_SCALE; // lot pitch: spacing between house rows along Z (15 m)
export const STREET_W = 8; // asphalt width (x ∈ [-4, 4])
// Cross-section, |x| from the road centre (docs/overhaul/STYLE.md).
export const ROAD_HALF = STREET_W / 2; // 4.0
export const KERB_W = 0.2; // kerb 4.0 - 4.2
export const KERB_H = 0.14; // everything outside the road sits this high
export const STRIP_X = 4.6; // park strip centre: mailboxes, streetlights, street trees
export const SIDEWALK_IN = 5.0;
export const LOT_LINE = 6.0; // sidewalk 5 - 6; lot line = house origin, fences
export const SIDEWALK_X = 5.5; // sidewalk centre line
export const SIDEWALK_W = 1.0;
export const GROUND_HALF = 400; // lawn/ground reaches this far to each side
export const LAWN_X = (LOT_LINE + GROUND_HALF) / 2;
export const LAWN_W = GROUND_HALF - LOT_LINE;
export const FAR_ROW_X = 36; // second row of (lod1) houses for depth

// Ground strips are one long mesh per shift, sized from the level: the
// fastest vehicle boosting for the whole time limit, plus GROUND_MARGIN
// (Street extends it if anyone ever gets further).
export const GROUND_BEHIND = 90; // the ground starts this far behind the start line
export const GROUND_MARGIN = 300;

// Lots.
export const HOUSE_SETBACK = 7.0; // placeholder houses only: + up to 0.9 jitter
export const STREETLIGHT_X = STRIP_X;
export const LOD_NEAR = 75; // houses nearer than this ahead use lod0 and full dressing

// Streaming.
export const STREAM_AHEAD = 230; // keep house rows spawned this far ahead
export const CULL_BEHIND = 26; // drop house rows this far behind
export const MISSED_BEHIND = 5 * Z_SCALE; // an undelivered house this far behind is missed
export const FIRST_ROW_Z = -SEGMENT;
export const INITIAL_ROWS = 16;
