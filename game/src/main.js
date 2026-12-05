// AURELIA DRIFT — the entry point: the loop, the screens, the screenshot
// presets, and the debug hook the playtest drives. The game runs on one
// requestAnimationFrame loop with a fixed-step update.

import { CONFIG } from './config.js';
import { makeState, startMission, stepGame } from './state.js';
import { makeInput, attachInput, consumePress, clearPresses } from './input.js';
import { makeAudio, ensureAudio, setMuted } from './audio.js';
import { addLog } from './log.js';
import { drawFrame, drawTitle, drawPaused, drawEnd } from './render.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') || '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : Math.floor(Math.random() * 100000);
const shot = params.get('shot') || '';

const canvas = document.getElementById('game');
canvas.width = CONFIG.viewWidth;
canvas.height = CONFIG.viewHeight;
const ctx = canvas.getContext('2d');

const state = makeState(seed);
const audio = makeAudio();
state.audio = audio;
const input = makeInput();
attachInput(input, canvas, () => ensureAudio(audio));

// ---- screenshot presets ---------------------------------------------------
// ?shot=start|play|discovery|end poses the real game for a screenshot: the
// same state, the same renderer, no special-case drawing. The starter kit
// does the same with ?shot= in its shots.json.
function applyShotPreset() {
  if (shot === 'start') {
    state.phase = 'title';
    return;
  }
  if (shot === 'play') {
    startMission(state);
    poseMidGame(state, 'tessell');
    return;
  }
  if (shot === 'discovery') {
    startMission(state);
    poseDiscovery(state);
    return;
  }
  if (shot === 'end') {
    startMission(state);
    poseVictory(state);
  }
}

// Mid-game: four sites charted, the log full, the ship closing on Tessell
// with the scanner already locking on.
function poseMidGame(state, siteId) {
  const sector = state.sector;
  const order = ['vermilion', 'ember', 'halcyon', 'kargath'];
  for (const id of order) {
    const site = sector.sites.find((s) => s.id === id);
    if (!site) continue;
    site.charted = true;
    state.chartedCount += 1;
    state.score += site.points;
    addLog(state.log, state.clock, CONFIG.missionSeconds, `Charted ${site.name} — ${site.discovery}`, 'discovery');
  }
  state.clock = 402;
  state.ship.fuel = 58;
  state.ship.hull = 88;
  const target = sector.sites.find((s) => s.id === siteId);
  state.ship.x = target.x - target.radius - 120;
  state.ship.y = target.y + 60;
  state.ship.angle = Math.atan2(target.y - state.ship.y, target.x - state.ship.x);
  state.ship.vx = 12;
  state.ship.vy = -6;
  state.nearSite = target;
  target.scanProgress = 0.62;
  state.time = 198;
}

// The moment a discovery lands: the banner up, the log just written, the
// ship hanging over Mirelle's blue seas.
function poseDiscovery(state) {
  const sector = state.sector;
  const order = ['vermilion', 'tessell', 'ember'];
  for (const id of order) {
    const site = sector.sites.find((s) => s.id === id);
    if (!site) continue;
    site.charted = true;
    state.chartedCount += 1;
    state.score += site.points;
    addLog(state.log, state.clock, CONFIG.missionSeconds, `Charted ${site.name} — ${site.discovery}`, 'discovery');
  }
  state.clock = 318;
  state.ship.fuel = 71;
  state.ship.hull = 94;
  const target = sector.sites.find((s) => s.id === 'mirelle');
  target.charted = true;
  state.chartedCount += 1;
  state.score += target.points;
  addLog(state.log, state.clock, CONFIG.missionSeconds, `Charted ${target.name} — ${target.discovery}`, 'discovery');
  state.banner = { title: `DISCOVERY — ${target.name.toUpperCase()}`, text: target.discovery };
  state.bannerAge = 0.4;
  state.ship.x = target.x - target.radius - 180;
  state.ship.y = target.y - 40;
  state.ship.angle = Math.atan2(target.y - state.ship.y, target.x - state.ship.x);
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.nearSite = target;
  state.time = 282;
}

// The end of a good run: all eight charted, the final tally on screen.
function poseVictory(state) {
  for (const site of state.sector.sites) {
    if (site.hidden) site.hidden = false;
    if (!site.charted) {
      site.charted = true;
      state.chartedCount += 1;
      state.score += site.points;
      addLog(state.log, state.clock, CONFIG.missionSeconds, `Charted ${site.name} — ${site.discovery}`, 'discovery');
    }
  }
  state.clock = 214;
  state.ship.fuel = 44;
  state.ship.hull = 91;
  state.score += Math.round(state.clock * CONFIG.scoreTimeBonusPerSecond)
    + Math.round(state.ship.fuel * CONFIG.scoreFuelBonusPerUnit);
  addLog(state.log, state.clock, CONFIG.missionSeconds, 'All 8 sites charted. Time bonus +428, fuel bonus +132.', 'discovery');
  state.ship.x = 3400;
  state.ship.y = 2350;
  state.phase = 'won';
  state.endReason = '';
  state.time = 386;
}

applyShotPreset();

// A small debug hook for the automated playtest: read the state, poke the
// ship, and nothing else. It changes no gameplay.
window.AURELIA_DEBUG = {
  state,
  input,
  startMission: () => startMission(state),
  teleport: (x, y) => { state.ship.x = x; state.ship.y = y; state.ship.vx = 0; state.ship.vy = 0; },
};

// ---- the loop ---------------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (consumePress(input, 'KeyM')) {
    setMuted(audio, !audio.muted);
  }
  if (state.phase === 'title') {
    state.time += dt;
    if (consumePress(input, 'Enter') || consumePress(input, 'Space') || input.click) {
      input.click = null;
      ensureAudio(audio);
      startMission(state);
    }
  } else if (state.phase === 'playing') {
    if (consumePress(input, 'KeyP')) {
      state.phase = 'paused';
    } else {
      stepGame(state, input, dt);
    }
  } else if (state.phase === 'paused') {
    if (consumePress(input, 'KeyP')) state.phase = 'playing';
    if (consumePress(input, 'KeyR')) startMission(state);
  } else if (state.phase === 'won' || state.phase === 'lost') {
    state.time += dt;
    if (consumePress(input, 'KeyR')) startMission(state);
  }
  clearPresses(input);

  if (state.phase === 'title') drawTitle(ctx, state);
  else if (state.phase === 'paused') { drawFrame(ctx, state); drawPaused(ctx, state); }
  else if (state.phase === 'won') drawEnd(ctx, state, true);
  else if (state.phase === 'lost') drawEnd(ctx, state, false);
  else drawFrame(ctx, state);

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
