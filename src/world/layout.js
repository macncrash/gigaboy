// Street layout constants — the single source of truth for the cross-section
// and streaming distances. Coordinates: the street runs along -Z (the rider
// travels toward negative Z), X is lateral, 1 unit = 1 m.

export const LANE_HALF = 3.2; // how far left/right the rider can steer
export const SEGMENT = 10; // spacing between house rows along Z
export const STREET_W = 8; // asphalt width (x ∈ [-4, 4])
export const KERB_W = 0.4; // concrete kerb strip outside the asphalt
export const SIDEWALK_X = 5.3; // sidewalk centre line (|x|)
export const SIDEWALK_W = 1.8;
export const LAWN_X = 9.5; // lawn strip centre (|x|)
export const LAWN_W = 11;

// Ground strips are one long mesh per shift; 800 units is plenty for any shift.
export const ROAD_LEN = 800;
export const ROAD_MID = -ROAD_LEN / 2 + 20;

// Lots.
export const HOUSE_SETBACK = 7.0; // + up to 0.9 jitter, keeps porches reachable
export const STREETLIGHT_X = 5.6;

// Streaming.
export const STREAM_AHEAD = 80; // keep house rows spawned this far ahead
export const CULL_BEHIND = 16; // drop house rows this far behind
export const MISSED_BEHIND = 5; // an undelivered house this far behind is missed
export const FIRST_ROW_Z = -SEGMENT;
export const INITIAL_ROWS = 8;
