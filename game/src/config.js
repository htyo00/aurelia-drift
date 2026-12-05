// AURELIA DRIFT — tuning constants for the whole game.
// One place for every number a designer would want to change: the size of
// the sector, the ship's feel, fuel and clock pressure, scan rules, hazards.

export const CONFIG = {
  // The charted sector, in world units. The camera follows the ship inside it.
  worldWidth: 6400,
  worldHeight: 4200,

  // Canvas the game draws into (screenshots are taken at this size).
  viewWidth: 1280,
  viewHeight: 800,

  // Mission pressure: ten minutes on the clock, one tank of fuel.
  missionSeconds: 600,
  fuelMax: 100,
  hullMax: 100,

  // Ship feel: thrust acceleration, top speed, turn rate, gentle drag so the
  // ship drifts instead of stopping dead.
  thrustAccel: 150,
  maxSpeed: 330,
  turnRate: 3.1,
  drag: 0.14,
  brakeAccel: 190,

  // Fuel: thrust burns, braking sips, autopilot burns like manual thrust.
  fuelBurnThrust: 5.5,
  fuelBurnBrake: 1.0,
  fuelLowWarn: 25,

  // Scanning: how close you must be, how long a scan holds, how fast you may
  // still be moving while the scanner locks on.
  scanRange: 240,
  scanSeconds: 2.5,
  scanMaxSpeed: 70,

  // Refuel: docking at Depot Halcyon, or scooping at the gas giant Tessell.
  dockRange: 170,
  dockRate: 22,
  scoopRange: 300,
  scoopRate: 10,

  // Hazards: the flare zone around Aurelia Prime, and asteroid hits.
  flareRadius: 720,
  flareHullPerSecond: 5,
  asteroidHitHull: 12,
  asteroidBounce: 0.55,

  // Scoring.
  scorePerSite: 100,
  scoreTimeBonusPerSecond: 2,
  scoreFuelBonusPerUnit: 3,

  // How many chartable sites the sector holds (the win condition).
  sitesToChart: 8,
};
