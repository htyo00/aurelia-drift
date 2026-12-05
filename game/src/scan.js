// AURELIA DRIFT — scanning: hold still near a site, hold the scanner, and
// the discovery lands. Moving too fast or drifting out of range breaks the
// lock, so a scan is a small piloting puzzle of its own.

import { CONFIG } from './config.js';
import { revealHiddenSite } from './sector.js';

// Advance a scan by dt seconds. Returns 'done' when the discovery lands,
// 'broken' when the lock is lost, or 'scanning' while it holds.
export function stepScan(site, shipSpeed, dt) {
  if (shipSpeed > CONFIG.scanMaxSpeed) {
    site.scanProgress = 0;
    return 'broken';
  }
  site.scanProgress += dt / CONFIG.scanSeconds;
  if (site.scanProgress >= 1) {
    site.scanProgress = 0;
    return 'done';
  }
  return 'scanning';
}

// Apply a finished scan: mark the site charted, pay out its points, and run
// its effect. Returns a description of what happened for the log.
export function applyDiscovery(state, site) {
  site.charted = true;
  state.score += site.points;
  state.chartedCount += 1;
  const events = [{ text: `Charted ${site.name} — ${site.discovery}`, points: site.points }];

  if (site.effect === 'reveal') {
    const signal = revealHiddenSite(state.sector);
    events.push({
      text: `New contact on the long-range scope: ${signal.name}, far spinward. Something is out there.`,
      points: 0,
    });
  }
  if (site.effect === 'scoop') {
    events.push({
      text: 'Tessell’s bands are scoopable — fly slow and close to drink fuel.',
      points: 0,
    });
  }
  if (site.effect === 'dock') {
    events.push({
      text: 'Halcyon’s dockmaster waves you in — refuel here, on the house.',
      points: 0,
    });
  }
  if (site.id === 'comet') {
    const gained = Math.min(30, CONFIG.fuelMax - state.ship.fuel);
    state.ship.fuel += gained;
    events.push({ text: `Comet ice stowed: +${Math.round(gained)} fuel.`, points: 0 });
  }
  return events;
}
