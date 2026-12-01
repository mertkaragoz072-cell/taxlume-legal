// Walk-cycle sprite sheets (one horizontal strip per character, all frames face right, feet on the bottom edge).
// Sheets live in assets/characters/ and are registered in assets.js as 'char-<id>'.
import { getImage } from '../assets.js';
import { shadow } from '../util.js';

// cat: true = the cat sheets: frames 0-7 walk from the front, 8-15 walk from behind, 16-19 standing (breathing); played at ~12 frames per second
export const SHEETS = {
  boy_backpack: { frames: 80, cols: 10, w: 121, h: 132, cat: true, side: 20, eat: 50 },
  girl_basket: { frames: 80, cols: 10, w: 112, h: 137, cat: true, side: 20, eat: 50 },
  oldman: { frames: 80, cols: 10, w: 116, h: 145, cat: true, side: 20, eat: 50 },
  boy_cap: { frames: 80, cols: 10, w: 117, h: 131, cat: true, side: 20, eat: 50 },
  boy_redcap: { frames: 50, cols: 10, w: 113, h: 139, cat: true, side: 20 },
  girl_glasses: { frames: 80, cols: 10, w: 117, h: 137, cat: true, side: 20, eat: 50 },
  girl_red: { frames: 80, cols: 10, w: 115, h: 131, cat: true, side: 20, eat: 50 },   // 20-49 side walk; 50-79 sitting and eating (50 is the plain sitting pose)   // 0-7 front walk, 8-15 back walk, 16-19 idle, 20-49 side walk (30 frames, faces right)
  grandma: { frames: 80, cols: 10, w: 119, h: 136, cat: true, side: 20, eat: 50 },
  // staff: true = chef and waiter sheet: 0 stand, 1 stand carrying, 2-3 walk carrying (front), 4 back, 5 side (carrying)
  // crew: true = cat staff sheets. chef: 0-8 walk holding the basket (0 is also the stand), 9-14 joy hop. waiter: 0-7 tray walk (front), 8-15 tray walk (back), 16-23 empty-handed walk
  chef: { frames: 54, cols: 10, w: 132, h: 167, crew: 'chef', side: 15, knead: 37 },   // 0-8 front walk with the basket (0 also stands), 9-14 joy hop, 15-36 side walk with the basket (22-frame loop), 37-53 kneading dough (17-frame loop, front view)   // 0-8 front walk with the basket (0 also stands), 9-14 joy hop, 15-36 side walk with the basket (22-frame loop, faces right)
  waiter: { frames: 56, cols: 10, w: 137, h: 164, crew: 'waiter', side: 24, sideEmpty: 34 },   // 0-7 tray walk (front), 8-15 tray walk (back), 16-23 empty-handed walk (front), 24-33 tray walk sideways (10-frame loop), 34-55 empty-handed walk sideways (22-frame loop); side frames face right
  chef_oven: { frames: 30, cols: 6, w: 384, h: 179, once: true, play: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 24, 25, 26, 27, 28, 29] },   // play: the frames with open eyes (13 and 21-23 wink, they are skipped)   // the chef puts the bread in the oven: one pass through 30 frames (progress = `hand`, 0..1), faces right, head on the centre line
  chef_coffee: { frames: 24, cols: 6, w: 179, h: 168, once: true, play: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },   // play: reach, take the cup, hold it (12-23 sip with closed eyes: skipped)   // the chef makes a coffee: reaches for the lever, takes the cup, sips (one pass, progress = `hand`), faces right, head on the centre line
  waiter_hand: { frames: 21, cols: 6, w: 186, h: 154, once: true },   // serving: lowers the tray to the table, puts it down, stands with empty hands (one pass through 21 frames, progress = `hand`), faces right
};

const SCALE = 0.9; // native sprite px -> design px (a street character ends up ~150 px tall; the cafe scales people up further, see PERSON_SCALE)

/** True when the character sits behind its table, centred, instead of standing beside it: every cat does. */
export const hasSitFrames = (id) => !!SHEETS[id]?.cat;
/** True when the cat has its own sitting / eating frames; a cat without them sits as its standing picture, cut off by the table (stand-in until its sheet arrives). */
export const hasEatFrames = (id) => SHEETS[id]?.eat !== undefined;
/** True when the waiter has the hand-over frames (the tray with cup and cake is then in the picture, so no icon flies to the table). */
export const hasOvenFrames = () => !!SHEETS.chef_oven && !!getImage('char-chef_oven');
export const hasCoffeeFrames = () => !!SHEETS.chef_coffee && !!getImage('char-chef_coffee');
export const hasHandFrames = () => !!SHEETS.waiter_hand && !!getImage('char-waiter_hand');
export const hasSprite = (id) => !!getImage(`char-${id}`);

/**
 * Simple walking (the game's design: calm, the walk only needs to be readable, not realistic). Walking characters hold ONE pose for the way
 * they face (front, back or side) and move with a soft bob and a slight rock; the step-by-step walk cycles are not played. Set to false to
 * bring the full walk cycles back.
 */
export const SIMPLE_WALK = true;
/** The real walk cycles (the sheets have 8-30 frames, feet and body measured steady from frame to frame): characters step as they walk.
 *  SIMPLE_WALK still keeps the kneading and the joy hop as one calm pose. False goes back to the one-pose glide. */
export const WALK_CYCLES = true;

/** Draws frame `floor(t*fps+phase)` of the sheet with the feet at (x, y). Returns false when the sheet is not loaded. */
export function drawSprite(ctx, id, x, y, t, { dir = 1, fps = 7, phase = 0, scale = 1, frame = null, bob = 0, sway = 0, shade = true, bounce = false, back = false, view = 'side', carry = true, bobRate = 2.2, joy = false, hand = 0, work = null, side: sideWalk = false, sit = false, idle = false } = {}) {
  const img = getImage(`char-${id}`), m = SHEETS[id];
  if (!img || !m) return false;
  const base = m.views && back ? 3 : 0;   // sheets with views: frames 3-5 show the character from behind
  const seq = m.views ? [1, 0, 2, 0].map((i) => base + i) : m.cycle ?? Array.from({ length: m.frames }, (_, i) => i);
  let crewFrame = null;
  if (m.crew === 'chef' && work === 'knead') crewFrame = SIMPLE_WALK ? m.knead : m.knead + (Math.floor(t * 12 + phase) % 17);   // simple: one kneading pose with open eyes (the loop winks and closes its eyes), it rocks gently
  else if (m.crew === 'chef') crewFrame = joy ? (SIMPLE_WALK ? 14 : 9 + (Math.floor(t * 12) % 6)) : frame === null ? (view === 'side' ? m.side + (Math.floor(t * 22 + phase * 5) % 22) : Math.floor(t * 12 + phase) % 9) : 0;
  else if (m.crew === 'waiter') {
    const n = Math.floor(t * 12 + phase) % 8;
    crewFrame = carry ? (frame === null ? (view === 'side' ? m.side + (Math.floor(t * 12 + phase) % 10) : (view === 'back' ? 8 : 0) + n) : 0) : 16 + (frame === null ? (view === 'side' ? 18 + (Math.floor(t * 22 + phase) % 22) : n) : 0);
  }
  let catFrame = null;
  if (m.cat && m.eat !== undefined && sit) catFrame = sit === 'eat' ? m.eat + (((Math.floor(t * 30 + phase * 5)) % 30 + 30) % 30) : m.eat;     // seated: eating plays the 30-frame loop, waiting holds the sitting pose
  else if (m.cat) {
    const n = Math.floor(t * 12 + phase * 3);
    catFrame = frame === null ? (m.side !== undefined && sideWalk && !back ? m.side + (((Math.floor(t * 30 + phase * 7)) % 30 + 30) % 30) : (back ? 8 : 0) + (((n % 8) + 8) % 8)) : 16 + (((Math.floor(t * 3 + phase) % 4) + 4) % 4);
  }
  let staffMove = false, f0 = null;
  if (m.staff) {   // the staff sheet has a front walk (2-3), a back view (4) and a side view (5); an empty-handed waiter uses the plain standing frame
    const rest = carry ? 1 : 0;
    staffMove = frame === null;
    f0 = !staffMove ? (frame === 3 ? 1 : rest) : view === 'back' ? (carry ? 4 : 0) : view === 'side' ? (carry ? 5 : 0) : carry ? [2, 1, 3, 1][((Math.floor(t * fps + phase) % 4) + 4) % 4] : 0;
  }
  const glide = !WALK_CYCLES && frame === null && !sit && !m.once && !joy && work !== 'knead' && (m.cat || m.crew);
  if (glide) {                                              // one pose per facing instead of the walk cycle
    if (m.cat) catFrame = sideWalk && !back && m.side !== undefined ? m.side : back ? 8 : 0;
    else if (m.crew === 'chef') crewFrame = view === 'side' ? m.side : 0;
    else if (m.crew === 'waiter') crewFrame = carry ? (view === 'side' ? m.side : view === 'back' ? 8 : 0) : (view === 'side' ? m.sideEmpty : 16);
  }
  const f = m.once ? (m.play ? m.play[Math.min(m.play.length - 1, Math.max(0, Math.floor(hand * m.play.length)))] : Math.min(m.frames - 1, Math.max(0, Math.floor(hand * m.frames)))) : m.crew ? crewFrame : m.cat ? catFrame : m.staff ? f0 : m.frames === 1 ? 0 : m.views && frame !== null ? base : frame ?? seq[((Math.floor(t * fps + phase) % seq.length) + seq.length) % seq.length];   // `frame` freezes the pose (standing)
  const walking = (!m.crew && !m.cat && m.frames === 1 && frame === null) || (m.cat && bounce) || bounce || (staffMove && view !== 'front') || (m.views && frame === null);   // views sheets have real steps, so only `bounce` (waiting in place) moves them          // one-picture characters: the walk is made by moving the picture (bounce, lean, squash)
  const s = SCALE * scale, dw = m.w * s, dh = m.h * s;
  ctx.save();
  ctx.translate(x, y);
  if (bob && frame !== null) ctx.scale(1, 1 + Math.sin(t * bobRate + phase * 1.7) * bob);   // standing pose breathes a little (bob = relative height change)
  if (sway) ctx.rotate(Math.sin(t * 3.1 + phase) * sway);     // a working lean: the standing pose rocks gently around the feet
  let lift = 0;
  if (glide) {                                              // the gentle walk: a soft little bob and the faintest rock, nothing more
    const ph = t * 5.2 + phase * 1.3;
    lift = Math.abs(Math.sin(ph)) * 3 * s;
    ctx.rotate(Math.sin(ph) * 0.02);
  } else if (frame !== null && idle) {                      // standing still: a slow weight shift from paw to paw around the feet
    ctx.rotate(Math.sin(t * 0.9 + phase * 2.3) * 0.018);
  } else if (walking) {
    const ph = t * fps * Math.PI + phase * 1.3, step = Math.abs(Math.sin(ph));            // two bounces per cycle, like footfalls
    const amp = m.views ? 0.6 : 1;                         // real step frames need less faking
    lift = step * 4.5 * s * amp;
    ctx.rotate(Math.sin(ph) * 0.045 * amp);                                                    // the body leans with each step
    ctx.scale(1 + (0.5 - step) * 0.035, 1 - (0.5 - step) * 0.05);                         // squash on contact, stretch in the air
  }
  ctx.scale(dir, 1);
  if (shade) {                                              // a contact shadow under the feet: as wide as the body, flatter and lighter while the body is lifted
    ctx.save(); ctx.scale(dir, 1);
    const k = 1 - Math.min(0.25, lift / (dh * 0.08 + 1));
    shadow(ctx, 0, 2, dw * 0.27 * k, dw * 0.065 * k, 0.4 * k);
    ctx.restore();
  }
  const cols = m.cols ?? m.frames, rows = Math.ceil(m.frames / cols), sw = img.naturalWidth / cols, sh = img.naturalHeight / rows;
  ctx.drawImage(img, (f % cols) * sw, Math.floor(f / cols) * sh, sw, sh, -dw / 2, -dh + 2 - lift, dw, dh);
  ctx.restore();
  return true;
}
