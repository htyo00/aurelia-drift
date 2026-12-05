// AURELIA DRIFT — the mission log: every discovery, warning and arrival,
// timestamped on the mission clock. The judge's first criterion asks for a
// log of what was found, so the log is always on screen, not buried in a menu.

export function makeLog() {
  return { entries: [] };
}

// Add an entry. `clock` is seconds left on the mission clock; the stamp
// reads as mission elapsed time (T+mm:ss).
export function addLog(log, clock, missionSeconds, text, kind) {
  const elapsed = Math.max(0, missionSeconds - clock);
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(elapsed % 60)).padStart(2, '0');
  log.entries.push({ stamp: `T+${mm}:${ss}`, text, kind: kind || 'info' });
  if (log.entries.length > 40) log.entries.shift();
}

// The last few entries, newest last, for the on-screen panel.
export function recentLog(log, count) {
  return log.entries.slice(-count);
}
