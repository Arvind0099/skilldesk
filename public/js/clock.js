// Pausable stopwatch for typing sessions. `now` is injectable for tests.
export function createClock(now = () => performance.now()) {
  let startedAt = 0;
  let pausedAt = 0;
  let pausedTotal = 0;
  return {
    get started() { return startedAt > 0; },
    get paused() { return pausedAt > 0; },
    start() { if (!startedAt) startedAt = now(); },
    pause() { if (startedAt && !pausedAt) pausedAt = now(); },
    resume() {
      if (!pausedAt) return;
      pausedTotal += now() - pausedAt;
      pausedAt = 0;
    },
    /** Milliseconds of running time, excluding pauses. */
    elapsed() {
      if (!startedAt) return 0;
      return (pausedAt || now()) - startedAt - pausedTotal;
    },
  };
}
