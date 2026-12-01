import { CFG, ROAD_HALF_WIDTH } from '../core/config';

/** Cross-section of the street (metres from the centre line, one side). */
export const LAYOUT = {
  /** Edge of the three driving lanes. */
  lanes: ROAD_HALF_WIDTH,
  /** Edge of the paved road incl. the parking strip. */
  road: 7.6,
  curbOut: 7.95,
  sidewalkOut: 11.2,
  /** Where building facades start. */
  facade: 11.4,
  chunk: CFG.track.chunkLength,
  /** Light travels towards this direction on the ground (sun in front-right): shadow offset per metre of height. */
  shadowDx: -0.833,
  shadowDz: 0.757,
} as const;
