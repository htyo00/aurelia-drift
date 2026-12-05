// AURELIA DRIFT — builds the sector: the star, the chartable sites, the
// comet, the asteroid belt, the starfield and the nebulae. Every position
// comes from the seeded generator, so one seed always builds one Reach.

import { CONFIG } from './config.js';
import { makeRng, pickInt } from './random.js';

// A chartable site: a place worth flying to, with a scan that pays out a
// discovery, points, and sometimes a change to the map itself.
function makeSite(id, kind, name, x, y, radius, colors, discovery, points, effect) {
  return {
    id, kind, name, x, y, radius,
    colors, discovery, points, effect: effect || null,
    charted: false, hidden: false, scanProgress: 0,
    // Surface detail, seeded per body so it never shifts between frames.
    seed: id * 7919 + 13,
  };
}

export function buildSector(seed) {
  const rng = makeRng(seed);
  const W = CONFIG.worldWidth;
  const H = CONFIG.worldHeight;

  // Aurelia Prime, the sector's star: light, warmth, and a flare zone that
  // eats hull. It sits off-centre so the map has a dangerous corner.
  const star = { x: 1050, y: 950, radius: 190 };

  const sites = [
    makeSite('vermilion', 'planet', 'Vermilion', 2350, 1250, 120,
      { base: '#c65a2e', dark: '#7e3016', light: '#f09a5e', accent: '#ffd9a0' },
      'Ancient riverbeds — water ran here, long before any chart.', 150),
    makeSite('tessell', 'gas-giant', 'Tessell', 4300, 1100, 165,
      { base: '#2e8f8a', dark: '#155e5c', light: '#7fd4c8', accent: '#d8f5e8', ring: '#c9b18a' },
      'Scoopable hydrogen bands — fly slow and close to refuel.', 150, 'scoop'),
    makeSite('mirelle', 'planet', 'Mirelle', 4900, 2900, 135,
      { base: '#2e6fc6', dark: '#173f7e', light: '#7fb8f0', accent: '#bfe3ff' },
      'Microbial seas — the first living ocean ever charted out here.', 200),
    makeSite('kargath', 'planet', 'Kargath', 1500, 3050, 105,
      { base: '#8a8d94', dark: '#4c4f55', light: '#c9ccd2', accent: '#e8e9ec' },
      'Iridium veins under a cratered crust — a miner’s fortune.', 150),
    makeSite('ember', 'moon', 'Little Ember', 2650, 1520, 52,
      { base: '#b03a2a', dark: '#5f1a10', light: '#ff7a52', accent: '#ffc46b' },
      'Volcanic vents still glowing on a dead little moon.', 120),
    makeSite('halcyon', 'station', 'Depot Halcyon', 3400, 2350, 70,
      { base: '#d8d3c0', dark: '#6f6a58', light: '#fffbe8', accent: '#ffd94d' },
      'A crewed depot — dock slow and close to refuel the Kestrel.', 100, 'dock'),
    makeSite('callisto', 'derelict', 'ISV Callisto', 5600, 1750, 60,
      { base: '#5a5f6e', dark: '#2c2f3a', light: '#9aa2b8', accent: '#ff5d5d' },
      'Survivor log recovered — it speaks of a signal no chart lists.', 250, 'reveal'),
    // The Quiet Signal starts hidden: nothing on the map until the Callisto
    // wreck is scanned, then it appears and changes the next move.
    makeSite('signal', 'anomaly', 'The Quiet Signal', 5900, 3400, 55,
      { base: '#8a5cf0', dark: '#3d1e7a', light: '#c9a8ff', accent: '#f0e6ff' },
      'A beacon older than the Reach — first contact, of a kind.', 400),
  ];
  sites.find((s) => s.id === 'signal').hidden = true;

  // Longtail, the comet: not one of the eight chartable sites, but a roving
  // bonus — scan it for ice and a fuel top-up.
  const comet = {
    id: 'comet', kind: 'comet', name: 'Comet Longtail',
    x: 800, y: 3600, radius: 46, vx: 26, vy: -14,
    colors: { base: '#bfe3ff', dark: '#5a7ea6', light: '#ffffff', accent: '#d8f5e8' },
    discovery: 'Comet ice — pure water, cracked off and stowed as fuel.',
    points: 80, charted: false, scanProgress: 0,
  };

  // The asteroid belt: a drifting band between the inner worlds and the
  // outer dark. Each rock drifts slowly and bounces the ship on contact.
  const asteroids = [];
  for (let i = 0; i < 30; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 1500 + rng() * 500;
    const cx = 3300 + Math.cos(angle) * dist * 1.15;
    const cy = 2150 + Math.sin(angle) * dist * 0.62;
    asteroids.push({
      x: cx, y: cy, radius: 14 + rng() * 26,
      vx: (rng() - 0.5) * 12, vy: (rng() - 0.5) * 12,
      rot: rng() * Math.PI * 2, rotSpeed: (rng() - 0.5) * 0.4,
      seed: pickInt(rng, 1, 99999),
    });
  }

  // Starfield: three parallax layers, seeded once, drawn relative to the
  // camera so the sky feels deep.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    const count = 260 - layer * 60;
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng() * W, y: rng() * H,
        layer, size: 0.6 + rng() * (1.6 - layer * 0.4),
        twinkle: rng() * Math.PI * 2,
      });
    }
  }

  // Nebulae: a few huge soft colour washes so the dark reads as places.
  const nebulae = [
    { x: 900, y: 3300, radius: 1100, color: '58, 44, 120' },
    { x: 5400, y: 700, radius: 950, color: '16, 74, 86' },
    { x: 3300, y: 3900, radius: 800, color: '120, 52, 44' },
  ];

  return { seed, star, sites, comet, asteroids, stars, nebulae };
}

// The site the ship is close enough to scan, or null. Hidden sites never
// answer until they are revealed.
export function siteInScanRange(sector, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const site of sector.sites) {
    if (site.hidden) continue;
    const d = Math.hypot(site.x - x, site.y - y) - site.radius;
    if (d < CONFIG.scanRange && d < bestDist) {
      best = site;
      bestDist = d;
    }
  }
  if (!best) {
    const d = Math.hypot(sector.comet.x - x, sector.comet.y - y) - sector.comet.radius;
    if (d < CONFIG.scanRange) return sector.comet;
  }
  return best;
}

// Reveal the hidden site: the Callisto wreck's payoff.
export function revealHiddenSite(sector) {
  const signal = sector.sites.find((s) => s.id === 'signal');
  if (signal) signal.hidden = false;
  return signal;
}
