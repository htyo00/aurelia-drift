// AURELIA DRIFT — the game state: one object holding the whole mission, and
// the step that moves it forward. The state is plain data; main.js owns the
// loop and the screens, render.js owns the drawing.

import { CONFIG } from './config.js';
import { buildSector, siteInScanRange } from './sector.js';
import { makeShip, stepShip, shipSpeed, bounceOffAsteroid } from './ship.js';
import { stepScan, applyDiscovery } from './scan.js';
import { makeLog, addLog } from './log.js';
import { playDiscovery, playScanTick, playWarning, playDock, playReveal, setThrustHum } from './audio.js';

export function makeState(seed) {
  const sector = buildSector(seed);
  // The Kestrel starts near Depot Halcyon, in the middle of the Reach.
  const ship = makeShip(3150, 2350);
  return {
    seed,
    sector,
    ship,
    phase: 'title', // title | playing | paused | won | lost
    clock: CONFIG.missionSeconds,
    score: 0,
    chartedCount: 0,
    time: 0,
    log: makeLog(),
    particles: [],
    banner: null,
    bannerAge: 0,
    nearSite: null,
    inFlare: false,
    endReason: '',
    warnedFuel: false,
    warnedHull: false,
    tickAccum: 0,
    audio: null,
  };
}

// Start a fresh mission from the title screen.
export function startMission(state) {
  const fresh = makeState(state.seed);
  fresh.audio = state.audio;
  Object.assign(state, fresh);
  state.phase = 'playing';
  addLog(state.log, state.clock, CONFIG.missionSeconds, 'Kestrel away from Halcyon. Chart 8 sites before the clock runs out.', 'info');
}

// One update step while playing. `input` is the shared input object; the
// function consumes clicks and keys through it.
export function stepGame(state, input, dt) {
  state.time += dt;
  state.bannerAge += dt;
  if (state.banner && state.bannerAge > 4.5) state.banner = null;

  // The clock only runs while the mission is live.
  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    return endMission(state, false, 'The clock ran out with the chart unfinished.');
  }

  // Mouse click: autopilot to the clicked point, or target a clicked site.
  if (input.click) {
    const cam = cameraForState(state);
    const worldX = input.click.x + cam.x;
    const worldY = input.click.y + cam.y;
    let targetSite = null;
    let bestDist = 90;
    for (const site of state.sector.sites) {
      if (site.hidden) continue;
      const d = Math.hypot(site.x - worldX, site.y - worldY);
      if (d < site.radius + bestDist) { targetSite = site; bestDist = d; }
    }
    if (!targetSite) {
      const d = Math.hypot(state.sector.comet.x - worldX, state.sector.comet.y - worldY);
      if (d < state.sector.comet.radius + 90) targetSite = state.sector.comet;
    }
    if (targetSite) {
      state.ship.waypoint = { x: targetSite.x, y: targetSite.y };
      state.ship.waypointSite = targetSite.name;
    } else {
      state.ship.waypoint = { x: worldX, y: worldY };
      state.ship.waypointSite = null;
    }
    input.click = null;
  }

  stepShip(state.ship, input, dt);
  if (state.audio) setThrustHum(state.audio, state.ship.thrusting);

  // Thrust particles: a short trail behind the engines.
  if (state.ship.thrusting && Math.random() < 0.7) {
    const back = state.ship.angle + Math.PI;
    state.particles.push({
      x: state.ship.x + Math.cos(back) * 18 + (Math.random() - 0.5) * 8,
      y: state.ship.y + Math.sin(back) * 18 + (Math.random() - 0.5) * 8,
      vx: Math.cos(back) * 30, vy: Math.sin(back) * 30,
      life: 0.5, maxLife: 0.5,
      color: Math.random() > 0.5 ? '#ffb347' : '#ff7a3d',
    });
  }
  updateParticles(state, dt);

  // The comet drifts across the sector, bouncing off the edges.
  const comet = state.sector.comet;
  comet.x += comet.vx * dt;
  comet.y += comet.vy * dt;
  if (comet.x < 200 || comet.x > CONFIG.worldWidth - 200) comet.vx *= -1;
  if (comet.y < 200 || comet.y > CONFIG.worldHeight - 200) comet.vy *= -1;

  // Asteroids drift and spin.
  for (const rock of state.sector.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.rotSpeed * dt;
    if (rock.x < 100 || rock.x > CONFIG.worldWidth - 100) rock.vx *= -1;
    if (rock.y < 100 || rock.y > CONFIG.worldHeight - 100) rock.vy *= -1;
    const d = Math.hypot(state.ship.x - rock.x, state.ship.y - rock.y);
    if (d < rock.radius + 24) {
      bounceOffAsteroid(state.ship, rock);
      addLog(state.log, state.clock, CONFIG.missionSeconds, `Asteroid strike — hull ${Math.ceil(state.ship.hull)}.`, 'warning');
      spawnImpact(state, rock);
      if (state.audio) playWarning(state.audio);
    }
  }

  // Flare zone around Aurelia Prime.
  const starDist = Math.hypot(state.ship.x - state.sector.star.x, state.ship.y - state.sector.star.y);
  state.inFlare = starDist < CONFIG.flareRadius;
  if (state.inFlare) {
    state.ship.hull = Math.max(0, state.ship.hull - CONFIG.flareHullPerSecond * dt);
  }

  // Refuel: docked slow at Halcyon, or scooping slow at Tessell.
  const halcyon = state.sector.sites.find((s) => s.id === 'halcyon');
  const tessell = state.sector.sites.find((s) => s.id === 'tessell');
  const speed = shipSpeed(state.ship);
  if (halcyon && !halcyon.hidden) {
    const d = Math.hypot(state.ship.x - halcyon.x, state.ship.y - halcyon.y) - halcyon.radius;
    if (d < CONFIG.dockRange && speed < 90 && state.ship.fuel < CONFIG.fuelMax) {
      const before = state.ship.fuel;
      state.ship.fuel = Math.min(CONFIG.fuelMax, state.ship.fuel + CONFIG.dockRate * dt);
      if (before < CONFIG.fuelMax && state.ship.fuel >= CONFIG.fuelMax) {
        addLog(state.log, state.clock, CONFIG.missionSeconds, 'Tanks full at Depot Halcyon. Fly safe out there.', 'info');
        if (state.audio) playDock(state.audio);
      }
    }
  }
  if (tessell) {
    const d = Math.hypot(state.ship.x - tessell.x, state.ship.y - tessell.y) - tessell.radius;
    if (d < CONFIG.scoopRange && speed < 90 && state.ship.fuel < CONFIG.fuelMax) {
      state.ship.fuel = Math.min(CONFIG.fuelMax, state.ship.fuel + CONFIG.scoopRate * dt);
    }
  }

  // Warnings, once each, so the log is not spammed.
  if (state.ship.fuel < CONFIG.fuelLowWarn && !state.warnedFuel) {
    state.warnedFuel = true;
    addLog(state.log, state.clock, CONFIG.missionSeconds, 'Fuel low. Halcyon or Tessell — pick one and go.', 'warning');
    if (state.audio) playWarning(state.audio);
  }
  if (state.ship.fuel <= 0 && !state.warnedFuel) {
    state.warnedFuel = true;
  }
  if (state.ship.hull < 30 && !state.warnedHull) {
    state.warnedHull = true;
    addLog(state.log, state.clock, CONFIG.missionSeconds, 'Hull critical. Avoid the belt and the flare zone.', 'warning');
    if (state.audio) playWarning(state.audio);
  }

  // Scanning: hold E near an uncharted site, slow and steady.
  state.nearSite = siteInScanRange(state.sector, state.ship.x, state.ship.y);
  const target = state.nearSite;
  if (target && !target.charted && input.scanHeld) {
    const result = stepScan(target, speed, dt);
    state.tickAccum += dt;
    if (state.tickAccum > 0.5) {
      state.tickAccum = 0;
      if (state.audio) playScanTick(state.audio);
    }
    if (result === 'done') {
      const events = applyDiscovery(state, target);
      for (const event of events) {
        addLog(state.log, state.clock, CONFIG.missionSeconds, event.text, event.points > 0 ? 'discovery' : 'info');
      }
      state.banner = { title: `DISCOVERY — ${target.name.toUpperCase()}`, text: target.discovery };
      state.bannerAge = 0;
      if (state.audio) {
        playDiscovery(state.audio);
        if (target.effect === 'reveal') playReveal(state.audio);
      }
      if (state.chartedCount >= CONFIG.sitesToChart) {
        const timeBonus = Math.round(state.clock * CONFIG.scoreTimeBonusPerSecond);
        const fuelBonus = Math.round(state.ship.fuel * CONFIG.scoreFuelBonusPerUnit);
        state.score += timeBonus + fuelBonus;
        addLog(state.log, state.clock, CONFIG.missionSeconds, `All 8 sites charted. Time bonus +${timeBonus}, fuel bonus +${fuelBonus}.`, 'discovery');
        return endMission(state, true, '');
      }
    }
  } else if (target && !target.charted && !input.scanHeld && target.scanProgress > 0) {
    // Letting go of the scanner keeps the partial lock; drifting too fast
    // or flying away is what breaks it (handled in stepScan / range check).
    if (Math.hypot(state.ship.x - target.x, state.ship.y - target.y) - target.radius > CONFIG.scanRange) {
      target.scanProgress = 0;
    }
  }

  // Losing conditions.
  if (state.ship.hull <= 0) {
    return endMission(state, false, 'The Kestrel broke apart — hull gone.');
  }
  if (state.ship.fuel <= 0 && speed < 5) {
    return endMission(state, false, 'Out of fuel, adrift in the dark — the mission ends here.');
  }
  return null;
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.particles.length > 200) state.particles.splice(0, state.particles.length - 200);
}

function spawnImpact(state, rock) {
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    state.particles.push({
      x: state.ship.x, y: state.ship.y,
      vx: Math.cos(a) * (40 + Math.random() * 80),
      vy: Math.sin(a) * (40 + Math.random() * 80),
      life: 0.6, maxLife: 0.6,
      color: '#ff8a5d',
    });
  }
}

function cameraForState(state) {
  const x = Math.max(CONFIG.viewWidth / 2, Math.min(CONFIG.worldWidth - CONFIG.viewWidth / 2, state.ship.x));
  const y = Math.max(CONFIG.viewHeight / 2, Math.min(CONFIG.worldHeight - CONFIG.viewHeight / 2, state.ship.y));
  return { x: x - CONFIG.viewWidth / 2, y: y - CONFIG.viewHeight / 2 };
}

function endMission(state, won, reason) {
  state.phase = won ? 'won' : 'lost';
  state.endReason = reason;
  if (state.audio) setThrustHum(state.audio, false);
  return state.phase;
}
