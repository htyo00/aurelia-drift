// AURELIA DRIFT — the ship: thrust, drift, turn, brake, and autopilot.
// The Kestrel flies on real inertia: thrust adds velocity, nothing takes it
// away except a little drag, so every burn is a decision about where the
// ship will be in ten seconds.

import { CONFIG } from './config.js';

export function makeShip(x, y) {
  return {
    x, y, angle: -Math.PI / 2, vx: 0, vy: 0,
    fuel: CONFIG.fuelMax,
    hull: CONFIG.hullMax,
    thrusting: false,
    braking: false,
    // Autopilot target, in world coordinates, or null.
    waypoint: null,
    waypointSite: null,
  };
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

// One physics step. `input` carries the held keys; `dt` is seconds.
// Returns the fuel burned this step, so the caller can log a dry tank.
export function stepShip(ship, input, dt) {
  let burned = 0;
  ship.thrusting = false;
  ship.braking = false;

  // Autopilot: turn toward the waypoint and burn when roughly lined up.
  // Clicking again (or steering by hand) cancels it.
  let wantThrust = input.thrust;
  let turn = 0;
  const manualTurn = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  if (manualTurn !== 0) turn = manualTurn;
  if (ship.waypoint) {
    const dx = ship.waypoint.x - ship.x;
    const dy = ship.waypoint.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 60) {
      ship.waypoint = null;
      ship.waypointSite = null;
    } else {
      const targetAngle = Math.atan2(dy, dx);
      let diff = targetAngle - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      // Autopilot steers only when the pilot is not steering by hand.
      if (manualTurn === 0) turn = Math.abs(diff) > 0.06 ? Math.sign(diff) : 0;
      // Burn only when the nose is near the target, and ease off close in.
      wantThrust = Math.abs(diff) < 0.5 && dist > 120;
      if (wantThrust && dist < 300) wantThrust = shipSpeed(ship) < 120;
    }
  }
  if (turn !== 0) {
    ship.angle += turn * CONFIG.turnRate * dt;
    // Steering by hand cancels the autopilot; the autopilot's own turn
    // must not cancel itself.
    if (manualTurn !== 0) {
      ship.waypoint = null;
      ship.waypointSite = null;
    }
  }
  if (input.brake) {
    ship.braking = true;
    const speed = shipSpeed(ship);
    if (speed > 0) {
      const drop = Math.min(speed, CONFIG.brakeAccel * dt);
      ship.vx -= (ship.vx / speed) * drop;
      ship.vy -= (ship.vy / speed) * drop;
      burned += CONFIG.fuelBurnBrake * dt;
    }
  }
  if (wantThrust && ship.fuel > 0) {
    ship.thrusting = true;
    ship.vx += Math.cos(ship.angle) * CONFIG.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * CONFIG.thrustAccel * dt;
    burned += CONFIG.fuelBurnThrust * dt;
  }

  // Gentle drag, then clamp to top speed.
  const dragFactor = Math.max(0, 1 - CONFIG.drag * dt);
  ship.vx *= dragFactor;
  ship.vy *= dragFactor;
  const speed = shipSpeed(ship);
  if (speed > CONFIG.maxSpeed) {
    ship.vx = (ship.vx / speed) * CONFIG.maxSpeed;
    ship.vy = (ship.vy / speed) * CONFIG.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // The sector's edge is a soft wall: the chart ends, the ship bounces back.
  const margin = 60;
  if (ship.x < margin) { ship.x = margin; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > CONFIG.worldWidth - margin) { ship.x = CONFIG.worldWidth - margin; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < margin) { ship.y = margin; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > CONFIG.worldHeight - margin) { ship.y = CONFIG.worldHeight - margin; ship.vy = -Math.abs(ship.vy) * 0.5; }

  ship.fuel = Math.max(0, ship.fuel - burned);
  return burned;
}

// Bounce the ship off an asteroid: lose hull, keep flying.
export function bounceOffAsteroid(ship, rock) {
  const dx = ship.x - rock.x;
  const dy = ship.y - rock.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = rock.radius + 26 - dist;
  ship.x += nx * overlap;
  ship.y += ny * overlap;
  const dot = ship.vx * nx + ship.vy * ny;
  if (dot < 0) {
    ship.vx -= (1 + CONFIG.asteroidBounce) * dot * nx;
    ship.vy -= (1 + CONFIG.asteroidBounce) * dot * ny;
  }
  ship.hull = Math.max(0, ship.hull - CONFIG.asteroidHitHull);
}
