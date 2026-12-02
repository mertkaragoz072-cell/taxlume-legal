// Entry point of the bundle the edge function imports: the game's own deterministic simulation, re-exported.
export { verifyReplay, runReplay, sanitizeLog, SIM_VERSION } from '../src/core/replay';
export { dailySeed } from '../src/daily';
