Product Requirements Document (PRD)
1. Executive Summary

Gig-Boy: The Delivery Dash is an isometric arcade action game that reimagines the 1980s classic for the modern era. Players take on the role of a Gen Z / Millennial gig economy worker navigating the perilous, hazard-filled suburbs of Boomer and Gen-X homeowners. Instead of tossing newspapers, players are throwing high-speed fast food, groceries, and packages onto porches while dodging modern suburban threats.
2. Core Gameplay Loop

The player continuously moves forward along an isometric neighborhood street on a micromobility vehicle (e-bike, scooter, or electric unicycle).

    Action: Swiping or tapping to toss deliveries at target zones (porches, open windows, waiting customers) while steering to avoid obstacles.

    Success: Perfect deliveries increase the tip multiplier and maintain the "5-Star Rating."

    Failure: Missing deliveries, breaking windows, or taking damage from hazards drops the rating. Dropping below 1 Star results in immediate "Deactivation" (Game Over).

3. Characters and Factions

The game thrives on generational satire and modern suburban tropes.
The Protagonists (The Drivers)

    The Hustler: Balanced speed and throw distance. Rides a standard e-bike.

    The Zoomer: High speed, low durability. Rides an electric unicycle.

    The Multi-Apper: Carries more inventory but moves slower. Rides a customized moped with thermal bags.

The Antagonists & Hazards (The Neighborhood)

    The Cybertruck: Silently and rapidly backs out of driveways without warning.

    The Karen: Stands on the lawn demanding to speak to the manager; creates an area-of-effect "slowdown" zone.

    Rogue Roombas: Erratic, ankle-biting ground hazards that wander onto the sidewalk.

    Ring Doorbells: Emits a scanning laser; if crossed, the homeowner comes out to complain, penalizing the player's rating.

    Rival Delivery Drones: Swoop down from above to drop competing packages in the player's path.

4. Technical Architecture & Engineering Standards

To support the fast-paced, reflex-heavy nature of the game, the architecture must prioritize absolute determinism and performance.

    Engine: Custom or high-performance lightweight engine (e.g., Bevy/Rust) utilizing an Entity Component System (ECS) to manage hundreds of simultaneous on-screen hazards without frame drops.

    Methodology: The development lifecycle will employ a "boil the ocean" approach to collision testing and state management. Every edge case?such as a thrown burger colliding mid-air with a drone while a Cybertruck backs up?must have a deterministic, heavily QA'd outcome to ensure fair competitive leaderboards.

5. Monetization & Progression

    Currency: Players earn "Tips" (soft currency) to upgrade their vehicle's battery (stamina), thermal bags (ammo capacity), and throwing arm.

    Cosmetics: Unlockable skins for the driver and vehicle (e.g., RGB lighting for the scooter, retro 80s arcade outfits).
