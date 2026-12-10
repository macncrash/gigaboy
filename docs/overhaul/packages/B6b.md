# B6b — Signs that somebody lives here (yard and household models)

Read `WAVE2.md`, then `ASSETS.md`. Every lot today is lawn + hedge or picket
fence + mailbox. A real street tells you who lives in each house.

## Build (write the catalogue entry for any name that has none)

Existing entries: `prop_flamingo`, `prop_gnome`, `prop_hoop` (driveway
basketball hoop), `prop_sprinkler` (node `head` spins), `prop_yard_sign`.

New — aim for all of these, small and cheap (60–500 tris each):

- **Outbuildings**: `prop_garage_a` (detached one-car, door node `door_roll`),
  `prop_shed_a`, `prop_carport_a`, `prop_doghouse`.
- **Family**: `prop_trike`, `prop_bike_kid` (lying on its side variant as a
  second node set is fine), `prop_kiddie_pool`, `prop_swingset`,
  `prop_trampoline`, `prop_sandbox`, `prop_skateboard`.
- **Porch and yard living**: `prop_lawn_chair`, `prop_porch_swing`,
  `prop_grill`, `prop_firepit`, `prop_picnic_table`, `prop_planter_box`,
  `prop_flowerbed_a`, `prop_flowerbed_b`, `prop_birdbath`, `prop_hose_reel`,
  `prop_wheelbarrow`, `prop_clothesline` (with laundry; paint slot A),
  `prop_flag_pole` (node `flag`), `prop_woodpile`.
- **House attachments**: `prop_ac_unit`, `prop_satdish`, `prop_meter_box`,
  `prop_window_box`.
- **Boundaries** (2 m modules like `prop_fence_picket_2m`):
  `prop_fence_chainlink_2m`, `prop_fence_board_2m` (tall privacy),
  `prop_fence_iron_2m`, `prop_wall_brick_2m`, `prop_wall_stone_2m` (low
  retaining), `prop_gate_picket`, plus `prop_mailbox_b` (brick pillar box) and
  `prop_mailbox_c` (wall-mounted slot box on a post, different silhouette).
- **Upkeep range**: `prop_weeds_a`, `prop_leaf_pile`, `prop_moving_boxes`,
  `prop_ladder`, `prop_paint_cans`, `prop_sawhorse` (a house being worked on).

Each must read from 20 m in the chase camera and from above in iso; give
paintable props a paint slot so one model gives several colours.

## Yours

`assets/**/prop_<name>.*` for the names above only, helpers
`assets/blender/assets/*/_b6b_*.py`. Another package (B6d) owns street
furniture, trees and vehicles — do not build those.
