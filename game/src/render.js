// AURELIA DRIFT — everything the eye sees: the sector, the ship, the HUD,
// the mission log, the minimap, and the title and ending screens. All of it
// is drawn on one canvas, so a screenshot always shows the game itself.

import { CONFIG } from './config.js';
import { makeRng } from './random.js';

const VIEW_W = CONFIG.viewWidth;
const VIEW_H = CONFIG.viewHeight;

// The camera follows the ship, clamped so the view never leaves the sector
// further than it has to.
export function cameraFor(ship) {
  const x = Math.max(VIEW_W / 2, Math.min(CONFIG.worldWidth - VIEW_W / 2, ship.x));
  const y = Math.max(VIEW_H / 2, Math.min(CONFIG.worldHeight - VIEW_H / 2, ship.y));
  return { x: x - VIEW_W / 2, y: y - VIEW_H / 2 };
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// ---- the sector -----------------------------------------------------------

function drawStarfield(ctx, sector, cam, time) {
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const neb of sector.nebulae) {
    const nx = neb.x - cam.x;
    const ny = neb.y - cam.y;
    if (nx < -neb.radius || nx > VIEW_W + neb.radius || ny < -neb.radius || ny > VIEW_H + neb.radius) continue;
    const grad = ctx.createRadialGradient(nx, ny, 0, nx, ny, neb.radius);
    grad.addColorStop(0, `rgba(${neb.color}, 0.20)`);
    grad.addColorStop(1, `rgba(${neb.color}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(nx - neb.radius, ny - neb.radius, neb.radius * 2, neb.radius * 2);
  }
  for (const star of sector.stars) {
    // Parallax: nearer layers move with the camera more than far ones.
    const parallax = 0.25 + star.layer * 0.25;
    let sx = (star.x * parallax - cam.x * parallax) % VIEW_W;
    let sy = (star.y * parallax - cam.y * parallax) % VIEW_H;
    if (sx < 0) sx += VIEW_W;
    if (sy < 0) sy += VIEW_H;
    const alpha = 0.45 + 0.35 * Math.sin(time * 1.4 + star.twinkle);
    ctx.fillStyle = `rgba(230, 238, 255, ${alpha.toFixed(3)})`;
    ctx.fillRect(sx, sy, star.size, star.size);
  }
}

function drawFlareZone(ctx, sector, cam, time) {
  const sx = sector.star.x - cam.x;
  const sy = sector.star.y - cam.y;
  const pulse = 0.05 + 0.02 * Math.sin(time * 2);
  const grad = ctx.createRadialGradient(sx, sy, sector.star.radius, sx, sy, CONFIG.flareRadius);
  grad.addColorStop(0, `rgba(255, 120, 40, ${pulse + 0.06})`);
  grad.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = grad;
  circle(ctx, sx, sy, CONFIG.flareRadius);
  ctx.fill();
  ctx.strokeStyle = `rgba(255, 150, 60, ${0.25 + 0.1 * Math.sin(time * 2)})`;
  ctx.setLineDash([10, 14]);
  ctx.lineWidth = 1.5;
  circle(ctx, sx, sy, CONFIG.flareRadius);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255, 170, 90, 0.85)';
  ctx.font = '11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('FLARE ZONE', sx, sy - CONFIG.flareRadius - 8);
}

function drawStar(ctx, sector, cam, time) {
  const sx = sector.star.x - cam.x;
  const sy = sector.star.y - cam.y;
  const r = sector.star.radius;
  const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 2.4);
  grad.addColorStop(0, 'rgba(255, 240, 200, 0.95)');
  grad.addColorStop(0.25, 'rgba(255, 190, 90, 0.55)');
  grad.addColorStop(0.6, 'rgba(255, 120, 40, 0.16)');
  grad.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = grad;
  circle(ctx, sx, sy, r * 2.4);
  ctx.fill();
  const body = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, r * 0.1, sx, sy, r);
  body.addColorStop(0, '#fff6d8');
  body.addColorStop(0.7, '#ffb347');
  body.addColorStop(1, '#e86a1c');
  ctx.fillStyle = body;
  circle(ctx, sx, sy, r);
  ctx.fill();
  ctx.fillStyle = '#fff2c0';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('AURELIA PRIME', sx, sy + r + 24);
}

function drawPlanet(ctx, site, cam, time) {
  const sx = site.x - cam.x;
  const sy = site.y - cam.y;
  if (sx < -site.radius * 2 || sx > VIEW_W + site.radius * 2 || sy < -site.radius * 2 || sy > VIEW_H + site.radius * 2) return;
  // Atmosphere glow.
  const glow = ctx.createRadialGradient(sx, sy, site.radius * 0.8, sx, sy, site.radius * 1.35);
  glow.addColorStop(0, site.colors.light + '44');
  glow.addColorStop(1, site.colors.light + '00');
  ctx.fillStyle = glow;
  circle(ctx, sx, sy, site.radius * 1.35);
  ctx.fill();
  // Body.
  const body = ctx.createRadialGradient(
    sx - site.radius * 0.35, sy - site.radius * 0.35, site.radius * 0.1, sx, sy, site.radius);
  body.addColorStop(0, site.colors.light);
  body.addColorStop(0.55, site.colors.base);
  body.addColorStop(1, site.colors.dark);
  ctx.fillStyle = body;
  circle(ctx, sx, sy, site.radius);
  ctx.fill();
  // Seeded surface marks: craters, seas, bands — the same every frame.
  const rng = makeRng(site.seed);
  ctx.save();
  circle(ctx, sx, sy, site.radius);
  ctx.clip();
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * site.radius * 0.8;
    const px = sx + Math.cos(a) * d;
    const py = sy + Math.sin(a) * d;
    const pr = 3 + rng() * site.radius * 0.12;
    ctx.fillStyle = rng() > 0.5 ? site.colors.dark + '88' : site.colors.accent + '55';
    circle(ctx, px, py, pr);
    ctx.fill();
  }
  if (site.kind === 'gas-giant') {
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = i % 2 ? site.colors.light + '55' : site.colors.dark + '55';
      ctx.lineWidth = 4 + i * 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + (i - 2) * site.radius * 0.22, site.radius * 0.98, site.radius * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
  // Rings for the gas giant.
  if (site.kind === 'gas-giant') {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.32);
    ctx.strokeStyle = site.colors.ring + 'cc';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, site.radius * 1.7, site.radius * 0.34, 0, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();
    ctx.strokeStyle = site.colors.ring + '66';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, site.radius * 1.9, site.radius * 0.42, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.restore();
  }
  // Name and charted mark.
  ctx.fillStyle = site.charted ? '#ffd94d' : '#e8eefc';
  ctx.font = (site.charted ? 'bold ' : '') + '14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(site.charted ? `✓ ${site.name}` : site.name, sx, sy + site.radius + 22);
  // Scan ring while a scan holds.
  if (site.scanProgress > 0) {
    ctx.strokeStyle = '#7fd4c8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, site.radius + 16, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7fd4c8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`SCANNING ${Math.round(site.scanProgress * 100)}%`, sx, sy - site.radius - 14);
  }
}

function drawStation(ctx, site, cam, time) {
  const sx = site.x - cam.x;
  const sy = site.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(time * 0.25);
  ctx.strokeStyle = site.colors.light;
  ctx.lineWidth = 7;
  circle(ctx, 0, 0, 52);
  ctx.stroke();
  ctx.strokeStyle = site.colors.dark;
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos((i * Math.PI) / 2) * 52, Math.sin((i * Math.PI) / 2) * 52);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = site.colors.base;
  circle(ctx, sx, sy, 16);
  ctx.fill();
  ctx.fillStyle = site.colors.accent;
  circle(ctx, sx, sy, 5);
  ctx.fill();
  // Blinking dock light.
  if (Math.sin(time * 4) > 0) {
    ctx.fillStyle = '#4dff88';
    circle(ctx, sx + 52, sy, 3.5);
    ctx.fill();
  }
  ctx.fillStyle = site.charted ? '#ffd94d' : '#e8eefc';
  ctx.font = (site.charted ? 'bold ' : '') + '14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(site.charted ? `✓ ${site.name}` : site.name, sx, sy + 74);
  if (site.scanProgress > 0) {
    ctx.strokeStyle = '#7fd4c8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, 66, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * Math.PI * 2);
    ctx.stroke();
  }
}

function drawDerelict(ctx, site, cam, time) {
  const sx = site.x - cam.x;
  const sy = site.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(0.5);
  ctx.fillStyle = site.colors.dark;
  ctx.fillRect(-34, -8, 68, 16);
  ctx.fillStyle = site.colors.base;
  ctx.fillRect(-22, -14, 30, 10);
  ctx.fillStyle = '#1a1c24';
  ctx.beginPath();
  ctx.moveTo(34, -8);
  ctx.lineTo(52, 0);
  ctx.lineTo(34, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Distress blink.
  if (Math.sin(time * 3) > 0.2) {
    ctx.fillStyle = '#ff5d5d';
    circle(ctx, sx - 10, sy - 12, 4);
    ctx.fill();
  }
  ctx.fillStyle = site.charted ? '#ffd94d' : '#e8eefc';
  ctx.font = (site.charted ? 'bold ' : '') + '14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(site.charted ? `✓ ${site.name}` : site.name, sx, sy + 42);
  if (site.scanProgress > 0) {
    ctx.strokeStyle = '#7fd4c8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, 44, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * Math.PI * 2);
    ctx.stroke();
  }
}

function drawAnomaly(ctx, site, cam, time) {
  const sx = site.x - cam.x;
  const sy = site.y - cam.y;
  const pulse = 1 + 0.12 * Math.sin(time * 2.2);
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, site.radius * 2.2 * pulse);
  glow.addColorStop(0, 'rgba(150, 90, 255, 0.5)');
  glow.addColorStop(1, 'rgba(150, 90, 255, 0)');
  ctx.fillStyle = glow;
  circle(ctx, sx, sy, site.radius * 2.2 * pulse);
  ctx.fill();
  ctx.strokeStyle = site.colors.light;
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const r = site.radius * (0.5 + i * 0.35) * pulse;
    ctx.globalAlpha = 0.9 - i * 0.25;
    circle(ctx, sx, sy, r);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = site.colors.accent;
  circle(ctx, sx, sy, 7);
  ctx.fill();
  ctx.fillStyle = site.charted ? '#ffd94d' : '#e8eefc';
  ctx.font = (site.charted ? 'bold ' : '') + '14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(site.charted ? `✓ ${site.name}` : site.name, sx, sy + site.radius + 22);
  if (site.scanProgress > 0) {
    ctx.strokeStyle = '#c9a8ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, site.radius + 16, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * Math.PI * 2);
    ctx.stroke();
  }
}

function drawComet(ctx, comet, cam) {
  const sx = comet.x - cam.x;
  const sy = comet.y - cam.y;
  const tailLen = 130;
  const angle = Math.atan2(comet.vy, comet.vx);
  const grad = ctx.createLinearGradient(sx, sy, sx - Math.cos(angle) * tailLen, sy - Math.sin(angle) * tailLen);
  grad.addColorStop(0, 'rgba(190, 227, 255, 0.7)');
  grad.addColorStop(1, 'rgba(190, 227, 255, 0)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx - Math.cos(angle) * tailLen, sy - Math.sin(angle) * tailLen);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  circle(ctx, sx, sy, comet.radius * 0.45);
  ctx.fill();
  ctx.fillStyle = '#bfe3ff';
  circle(ctx, sx, sy, comet.radius * 0.7);
  ctx.fill();
  ctx.fillStyle = comet.charted ? '#ffd94d' : '#e8eefc';
  ctx.font = (comet.charted ? 'bold ' : '') + '13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(comet.charted ? `✓ ${comet.name}` : comet.name, sx, sy + comet.radius + 20);
  if (comet.scanProgress > 0) {
    ctx.strokeStyle = '#7fd4c8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, comet.radius + 14, -Math.PI / 2, -Math.PI / 2 + comet.scanProgress * Math.PI * 2);
    ctx.stroke();
  }
}

function drawAsteroids(ctx, sector, cam) {
  for (const rock of sector.asteroids) {
    const sx = rock.x - cam.x;
    const sy = rock.y - cam.y;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rock.rot);
    ctx.fillStyle = '#6f6a63';
    ctx.beginPath();
    const rng = makeRng(rock.seed);
    const points = 8;
    for (let i = 0; i <= points; i++) {
      const a = (i / points) * Math.PI * 2;
      const r = rock.radius * (0.75 + rng() * 0.4);
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8d8880';
    circle(ctx, -rock.radius * 0.25, -rock.radius * 0.2, rock.radius * 0.22);
    ctx.fill();
    ctx.restore();
  }
}

function drawShip(ctx, ship, cam, time) {
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  // Engine flame: two flickering tongues when thrusting.
  if (ship.thrusting) {
    const flick = 14 + Math.sin(time * 40) * 5 + Math.random() * 4;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    const grad = ctx.createLinearGradient(-16, 0, -16 - flick - 14, 0);
    grad.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
    grad.addColorStop(0.5, 'rgba(255, 110, 40, 0.7)');
    grad.addColorStop(1, 'rgba(255, 110, 40, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-14, -5);
    ctx.lineTo(-16 - flick - 12, 0);
    ctx.lineTo(-14, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  // Hull: a long survey dart with swept panels.
  ctx.fillStyle = '#dfe6f2';
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(-10, -8);
  ctx.lineTo(-18, -16);
  ctx.lineTo(-14, 0);
  ctx.lineTo(-18, 16);
  ctx.lineTo(-10, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8fa3c0';
  ctx.fillRect(-18, -16, 8, 4);
  ctx.fillRect(-18, 12, 8, 4);
  // Cockpit glass.
  ctx.fillStyle = '#7fd4c8';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(8, -4);
  ctx.lineTo(8, 4);
  ctx.closePath();
  ctx.fill();
  // Survey dish on the spine.
  ctx.strokeStyle = '#c9d4e8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-2, -10, 5, Math.PI, 0);
  ctx.stroke();
  ctx.restore();
  // Soft engine glow on the hull while thrusting.
  if (ship.thrusting) {
    ctx.fillStyle = 'rgba(255, 170, 80, 0.25)';
    circle(ctx, sx, sy, 26);
    ctx.fill();
  }
}

function drawParticles(ctx, particles, cam) {
  for (const p of particles) {
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
}

function drawWaypoint(ctx, ship, cam) {
  if (!ship.waypoint) return;
  const sx = ship.waypoint.x - cam.x;
  const sy = ship.waypoint.y - cam.y;
  if (sx < 0 || sx > VIEW_W || sy < 0 || sy > VIEW_H) return;
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx - 10, sy);
  ctx.lineTo(sx + 10, sy);
  ctx.moveTo(sx, sy - 10);
  ctx.lineTo(sx, sy + 10);
  ctx.stroke();
  circle(ctx, sx, sy, 14);
  ctx.stroke();
  if (ship.waypointSite) {
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`→ ${ship.waypointSite}`, sx, sy - 22);
  }
}

// ---- the HUD --------------------------------------------------------------

function drawBar(ctx, x, y, w, h, fraction, fill, label, valueText) {
  ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = '#1a2436';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.max(0, w * Math.min(1, fraction)), h);
  ctx.fillStyle = '#e8eefc';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w, y - 5);
}

export function drawHud(ctx, state) {
  const ship = state.ship;
  // Top strip.
  ctx.fillStyle = 'rgba(4, 8, 18, 0.66)';
  ctx.fillRect(0, 0, VIEW_W, 64);
  ctx.fillStyle = '#e8eefc';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SVS KESTREL', 16, 22);
  ctx.font = '11px monospace';
  ctx.fillStyle = '#9fb2d8';
  ctx.fillText('AURELIA REACH · SURVEY', 16, 40);

  const fuelColor = ship.fuel < CONFIG.fuelLowWarn ? '#ff5d5d' : '#ffb347';
  drawBar(ctx, 250, 34, 220, 12, ship.fuel / CONFIG.fuelMax, fuelColor, 'FUEL', `${Math.ceil(ship.fuel)}`);
  const hullColor = ship.hull < 30 ? '#ff5d5d' : '#4dff88';
  drawBar(ctx, 500, 34, 180, 12, ship.hull / CONFIG.hullMax, hullColor, 'HULL', `${Math.ceil(ship.hull)}`);

  const clock = Math.max(0, state.clock);
  const mm = String(Math.floor(clock / 60)).padStart(2, '0');
  const ss = String(Math.floor(clock % 60)).padStart(2, '0');
  ctx.fillStyle = clock < 60 ? '#ff5d5d' : '#e8eefc';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${mm}:${ss}`, 780, 38);
  ctx.fillStyle = '#9fb2d8';
  ctx.font = '11px monospace';
  ctx.fillText('MISSION CLOCK', 780, 54);

  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${state.score}`, 1010, 38);
  ctx.fillStyle = '#9fb2d8';
  ctx.font = '11px monospace';
  ctx.fillText('SCORE', 1010, 54);

  ctx.fillStyle = '#7fd4c8';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`${state.chartedCount}/${CONFIG.sitesToChart}`, 1150, 38);
  ctx.fillStyle = '#9fb2d8';
  ctx.font = '11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SITES CHARTED', 1150, 54);

  drawLogPanel(ctx, state);
  drawMinimap(ctx, state);
  drawBanner(ctx, state);
  drawPrompts(ctx, state);
}

function drawLogPanel(ctx, state) {
  const x = VIEW_W - 316;
  const y = 76;
  const w = 300;
  const h = 252;
  ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(140, 170, 220, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('MISSION LOG', x + 12, y + 20);
  const entries = state.log.entries.slice(-8);
  ctx.font = '12px monospace';
  // Wrap every entry first, then keep only the newest entries that fit whole
  // inside the panel — a half-drawn line at the bottom reads as a bug.
  const wrapped = entries.map((entry) => ({ entry, lines: wrapText(ctx, entry.text, w - 90) }));
  const fitted = [];
  let used = 0;
  for (let i = wrapped.length - 1; i >= 0; i--) {
    const need = wrapped[i].lines.length * 15 + 4;
    if (42 + used + need > h - 8) break;
    fitted.unshift(wrapped[i]);
    used += need;
  }
  let lineY = y + 42;
  for (const { entry, lines } of fitted) {
    const color = entry.kind === 'discovery' ? '#ffd94d' : entry.kind === 'warning' ? '#ff8a7a' : '#c9d4e8';
    ctx.fillStyle = '#7f93b8';
    ctx.fillText(entry.stamp, x + 12, lineY);
    ctx.fillStyle = color;
    // The stamp sits on the first line; wrap the rest under it.
    ctx.fillText(lines[0], x + 66, lineY);
    lineY += 15;
    for (let i = 1; i < lines.length; i++) {
      ctx.fillText(lines[i], x + 66, lineY);
      lineY += 15;
    }
    lineY += 4;
  }
  if (fitted.length === 0) {
    ctx.fillStyle = '#7f93b8';
    ctx.fillText('No entries yet — fly to a site and scan it.', x + 12, lineY);
  }
}

function drawMinimap(ctx, state) {
  const x = 16;
  const y = VIEW_H - 166;
  const w = 230;
  const h = 150;
  const scaleX = w / CONFIG.worldWidth;
  const scaleY = h / CONFIG.worldHeight;
  ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(140, 170, 220, 0.35)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SECTOR CHART', x + 8, y + 14);
  const mx = (wx) => x + wx * scaleX;
  const my = (wy) => y + 18 + wy * ((h - 22) / CONFIG.worldHeight);
  // Star.
  ctx.fillStyle = '#ffb347';
  circle(ctx, mx(state.sector.star.x), my(state.sector.star.y), 4);
  ctx.fill();
  // Flare zone outline.
  ctx.strokeStyle = 'rgba(255, 150, 60, 0.4)';
  ctx.beginPath();
  ctx.arc(mx(state.sector.star.x), my(state.sector.star.y), CONFIG.flareRadius * scaleX, 0, Math.PI * 2);
  ctx.stroke();
  for (const site of state.sector.sites) {
    if (site.hidden) continue;
    ctx.fillStyle = site.charted ? '#ffd94d' : '#7fd4c8';
    circle(ctx, mx(site.x), my(site.y), site.charted ? 4 : 3);
    ctx.fill();
    if (!site.charted) {
      ctx.strokeStyle = '#7fd4c8';
      ctx.beginPath();
      ctx.arc(mx(site.x), my(site.y), 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#bfe3ff';
  circle(ctx, mx(state.sector.comet.x), my(state.sector.comet.y), 3);
  ctx.fill();
  // Viewport rectangle.
  const cam = cameraFor(state.ship);
  ctx.strokeStyle = 'rgba(232, 238, 252, 0.5)';
  ctx.strokeRect(mx(cam.x), my(cam.y), VIEW_W * scaleX, VIEW_H * ((h - 22) / CONFIG.worldHeight));
  // The ship.
  ctx.save();
  ctx.translate(mx(state.ship.x), my(state.ship.y));
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -3.5);
  ctx.lineTo(-4, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#9fb2d8';
  ctx.font = '10px monospace';
  ctx.fillText('WASD thrust · E scan · click autopilot', x, y + h + 14);
}

function drawBanner(ctx, state) {
  if (!state.banner || state.bannerAge > 4.5) return;
  const alpha = state.bannerAge > 3.5 ? Math.max(0, 1 - (state.bannerAge - 3.5)) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  const lines = wrapText(ctx, state.banner.text, 560);
  const h = 34 + lines.length * 18;
  const w = 620;
  const x = (VIEW_W - w) / 2;
  const y = 84;
  ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(state.banner.title, VIEW_W / 2, y + 26);
  ctx.fillStyle = '#e8eefc';
  ctx.font = '13px monospace';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, y + 48 + i * 18));
  ctx.restore();
}

function drawPrompts(ctx, state) {
  const cx = VIEW_W / 2;
  if (state.phase !== 'playing') return;
  if (state.nearSite && !state.nearSite.charted) {
    const site = state.nearSite;
    ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
    const label = `HOLD E TO SCAN — ${site.name}`;
    ctx.font = 'bold 14px monospace';
    const w = ctx.measureText(label).width + 28;
    ctx.fillRect(cx - w / 2, VIEW_H - 96, w, 30);
    ctx.strokeStyle = '#7fd4c8';
    ctx.strokeRect(cx - w / 2 + 0.5, VIEW_H - 96 + 0.5, w - 1, 29);
    ctx.fillStyle = '#7fd4c8';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, VIEW_H - 76);
    if (site.scanProgress > 0) {
      ctx.fillStyle = '#1a2436';
      ctx.fillRect(cx - 110, VIEW_H - 58, 220, 8);
      ctx.fillStyle = '#7fd4c8';
      ctx.fillRect(cx - 110, VIEW_H - 58, 220 * site.scanProgress, 8);
    }
  }
  // Low fuel / hull warnings, bottom centre above the prompt.
  if (state.ship.fuel < CONFIG.fuelLowWarn && state.ship.fuel > 0) {
    ctx.fillStyle = Math.sin(state.time * 6) > 0 ? '#ff5d5d' : '#ffb347';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ LOW FUEL — reach Depot Halcyon or scoop at Tessell', cx, VIEW_H - 130);
  }
  if (state.inFlare) {
    ctx.fillStyle = '#ff8a5d';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ SOLAR FLARE — HULL TAKING DAMAGE', cx, VIEW_H - 112);
  }
}

// ---- screens ----------------------------------------------------------------

function drawScreenBackdrop(ctx, state) {
  const cam = cameraFor(state.ship);
  drawStarfield(ctx, state.sector, cam, state.time);
}

export function drawTitle(ctx, state) {
  drawScreenBackdrop(ctx, state);
  ctx.fillStyle = 'rgba(2, 4, 10, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 64px monospace';
  ctx.fillText('AURELIA DRIFT', VIEW_W / 2, 190);
  ctx.fillStyle = '#7fd4c8';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('CHART THE UNMAPPED REACH', VIEW_W / 2, 228);
  ctx.fillStyle = '#e8eefc';
  ctx.font = '16px monospace';
  ctx.fillText('Pilot the survey ship SVS Kestrel across a sector no chart has finished.', VIEW_W / 2, 300);
  ctx.fillText('Chart all 8 sites before the 10-minute clock runs out — and mind your fuel.', VIEW_W / 2, 326);
  ctx.fillText('Scan planets, a derelict and a comet. What the wreck tells you changes the map.', VIEW_W / 2, 352);
  ctx.fillStyle = '#9fb2d8';
  ctx.font = '14px monospace';
  ctx.fillText('W / ↑ thrust    A D / ← → turn    S / ↓ brake    E hold to scan', VIEW_W / 2, 420);
  ctx.fillText('Click space to autopilot · click a site to target it · P pause · M mute', VIEW_W / 2, 446);
  ctx.fillStyle = Math.sin(state.time * 4) > 0 ? '#ffd94d' : '#e8eefc';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('— CLICK OR PRESS ENTER TO LAUNCH —', VIEW_W / 2, 520);
  ctx.fillStyle = '#7f93b8';
  ctx.font = '12px monospace';
  ctx.fillText('Aurelia Prime’s flare zone burns hull. The belt between the worlds is full of rock.', VIEW_W / 2, 580);
  ctx.fillText('Depot Halcyon refuels you. Tessell’s bands can be scooped. Fly far. Chart everything.', VIEW_W / 2, 602);
}

export function drawPaused(ctx, state) {
  ctx.fillStyle = 'rgba(2, 4, 10, 0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8eefc';
  ctx.font = 'bold 44px monospace';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
  ctx.fillStyle = '#9fb2d8';
  ctx.font = '16px monospace';
  ctx.fillText('Press P to resume · R to restart the mission', VIEW_W / 2, VIEW_H / 2 + 30);
}

export function drawEnd(ctx, state, won) {
  drawScreenBackdrop(ctx, state);
  ctx.fillStyle = 'rgba(2, 4, 10, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  if (won) {
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 56px monospace';
    ctx.fillText('SECTOR CHARTED', VIEW_W / 2, 210);
    ctx.fillStyle = '#7fd4c8';
    ctx.font = '20px monospace';
    ctx.fillText('All eight sites on the chart. The Reach is mapped — because you flew it.', VIEW_W / 2, 252);
  } else {
    ctx.fillStyle = '#ff8a7a';
    ctx.font = 'bold 56px monospace';
    ctx.fillText('MISSION FAILED', VIEW_W / 2, 210);
    ctx.fillStyle = '#e8eefc';
    ctx.font = '20px monospace';
    ctx.fillText(state.endReason, VIEW_W / 2, 252);
  }
  const timeLeft = Math.max(0, state.clock);
  const rows = [
    ['FINAL SCORE', `${state.score}`],
    ['SITES CHARTED', `${state.chartedCount} / ${CONFIG.sitesToChart}`],
    ['TIME LEFT', `${String(Math.floor(timeLeft / 60)).padStart(2, '0')}:${String(Math.floor(timeLeft % 60)).padStart(2, '0')}`],
    ['FUEL LEFT', `${Math.ceil(state.ship.fuel)}`],
    ['HULL LEFT', `${Math.ceil(state.ship.hull)}`],
  ];
  ctx.font = '18px monospace';
  let y = 330;
  for (const [label, value] of rows) {
    ctx.fillStyle = '#9fb2d8';
    ctx.textAlign = 'right';
    ctx.fillText(label, VIEW_W / 2 - 20, y);
    ctx.fillStyle = '#ffd94d';
    ctx.textAlign = 'left';
    ctx.fillText(value, VIEW_W / 2 + 20, y);
    y += 34;
  }
  ctx.fillStyle = Math.sin(state.time * 4) > 0 ? '#ffd94d' : '#e8eefc';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('— PRESS R TO FLY AGAIN —', VIEW_W / 2, y + 40);
}

// ---- the frame ---------------------------------------------------------------

export function drawFrame(ctx, state) {
  const cam = cameraFor(state.ship);
  drawStarfield(ctx, state.sector, cam, state.time);
  drawFlareZone(ctx, state.sector, cam, state.time);
  drawStar(ctx, state.sector, cam, state.time);
  for (const site of state.sector.sites) {
    if (site.hidden) continue;
    if (site.kind === 'station') drawStation(ctx, site, cam, state.time);
    else if (site.kind === 'derelict') drawDerelict(ctx, site, cam, state.time);
    else if (site.kind === 'anomaly') drawAnomaly(ctx, site, cam, state.time);
    else drawPlanet(ctx, site, cam, state.time);
  }
  drawComet(ctx, state.sector.comet, cam);
  drawAsteroids(ctx, state.sector, cam);
  drawParticles(ctx, state.particles, cam);
  drawWaypoint(ctx, state.ship, cam);
  drawShip(ctx, state.ship, cam, state.time);
  drawHud(ctx, state);
}
