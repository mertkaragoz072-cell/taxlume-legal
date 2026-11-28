// What the player has bought, shown in the café: decoration standing in its slots, equipment tiers on the stations, themes, the waiting-area
// posts, VIP marks, and the little reveal / first-use animations. It only READS the shop state every frame (src/game/shop.js), so a bought
// piece can never be missing from the scene: when a picture is not available a simple vector stand-in is drawn instead.
import { AREAS, DECOR_SLOTS, QUEUE_SPOTS, perspScale, CAM } from './interior-layout.js';
import { EQUIPMENT_ART } from '../data/economy.js';
import { getImage } from '../assets.js';
import { clamp, shadow, glowAt, label } from '../util.js';
import { PAL } from '../palette.js';
const TIER_SCALE = 0.92;                                         // a station's tier picture is drawn this much smaller than its frame (it fills it more)

const AREA_OF_LINE = { oven: 'oven', coffee: 'coffee', counter: 'counter', showcase: 'showcase', storage: 'storage' };
const LINE_OF_AREA = Object.fromEntries(Object.entries(AREA_OF_LINE).map(([l, a]) => [a, l]));
const easeOutBack = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

export class DecorLayer {
  /** @param {import('./interior-scene.js').InteriorScene} scene */
  constructor(scene) {
    this.scene = scene;
    this.game = scene.game;
    this.born = {};             // item id -> seconds since it was bought (a pop-in)
    this.reveals = [];          // { x, y, t, text } rings and labels for something just bought
    this.intros = [];           // { areaId, t, text } first use of new equipment
    this.petals = Array.from({ length: 30 }, (_, i) => ({ x: (i * 137) % 900, y: (i * 211) % 1700, v: 28 + (i % 7) * 7, s: 3 + (i % 4), p: i * 1.3 }));
    const g = this.game;
    g.on('shop', ({ item }) => this.onBought(item));
    g.on('shopIntro', ({ item, line }) => this.onIntro(item, line));
    g.on('stage', () => { this.born.stage = 0; this.reveals.push({ x: CAM.w / 2, y: 330, t: 0, text: this.game.shop?.stage().name ?? '', big: true }); scene.burst(CAM.w / 2, 330, 26, 520); });
  }

  get shop() { return this.game.shop; }
  /** The picture of a piece at its level: that level's own picture, else the best lower one that exists, else its plain picture. */
  imgOf(d) {
    for (let n = this.shop?.itemLevel?.(d.id) ?? 1; n >= 2; n--) { const img = getImage(`lvl-${d.id}-${n}`); if (img) return img; }
    return d.art?.image ? getImage(`int-${d.art.image}`) : null;
  }

  // ---- events ---------------------------------------------------------------------------------
  /** Where on the world an item is (for its reveal ring). */
  pointOf(d) {
    const s = this.scene;
    const area = (id) => AREAS.find((a) => a.id === id);
    const mid = (a) => (a ? { x: a.x + a.w / 2, y: a.y + a.h * 0.5 } : { x: CAM.w / 2, y: 700 });
    const slot = this.shop?.slotOf(d.id), sl = slot ? DECOR_SLOTS[slot] : null;
    if (sl) return { x: sl.x, y: sl.y - (sl.h ?? 40) * perspScale(sl.y) * 0.5 };
    if (d.type === 'tabletop') return mid(area('table1'));
    if (d.type === 'theme') return { x: CAM.w / 2, y: 420 };
    if (d.kind === 'upgrade') return d.upgrade === 'cafeTables' ? mid(area(`table${d.level + 2}`)) : d.upgrade === 'waiterTraining' ? mid(area('showcase')) : mid(area('oven'));   // the chef and the kitchen helper at the oven
    if (d.line === 'waiting') return { x: QUEUE_SPOTS[0].x, y: QUEUE_SPOTS[0].y - 90 };
    if (d.line === 'vip') return { x: CAM.w / 2, y: 1200 };
    if (d.effect?.area === 'aisle') return { x: 450, y: 1150 };
    if (d.effect?.area === 'wall') return { x: 806, y: 350 };
    if (d.kind === 'recipe') return mid(area(this.game.productsDef[d.recipe]?.station === 'coffee' ? 'coffee' : 'oven'));
    if (d.line && AREA_OF_LINE[d.line]) return mid(area(AREA_OF_LINE[d.line]));
    return { x: CAM.w / 2, y: 700 };
  }

  onBought(d) {
    const p = this.pointOf(d), s = this.scene;
    this.born[d.id] = 0;
    this.reveals = this.reveals.filter((r) => r.x !== p.x || r.y !== p.y);      // a quick second upgrade of the same piece replaces its label instead of stacking a copy
    this.reveals.push({ x: p.x, y: p.y, t: 0, text: d.kind === 'recipe' ? `Yeni tarif: ${d.name.replace(' Tarifi', '')}` : d.name });
    const small = this.reveals.filter((r) => !r.big);
    if (small.length > 3) { const drop = new Set(small.slice(0, small.length - 3)); this.reveals = this.reveals.filter((r) => !drop.has(r)); }   // a shopping spree: only the last three labels stay, the screen never fills up
    s.burst(p.x, p.y + s.warpAt(p.y), d.kind === 'equipment' ? 22 : 14, 120);
    const areaId = d.line && AREA_OF_LINE[d.line];
    if (areaId) s.spring[areaId] = 0;
  }

  onIntro(d, line) {
    const areaId = AREA_OF_LINE[line]; if (!areaId) return;
    const a = AREAS.find((x) => x.id === areaId);
    this.intros.push({ areaId, t: 0, text: d.name });
    this.scene.spring[areaId] = 0;
    this.scene.burst(a.x + a.w / 2, a.y + a.h * 0.45, 26, a.w * 0.8);
  }

  update(dt) {
    for (const id of Object.keys(this.born)) { this.born[id] += dt; if (this.born[id] > 1) delete this.born[id]; }
    for (const r of this.reveals) r.t += dt;
    this.reveals = this.reveals.filter((r) => r.t < (r.big ? 3.2 : 2.6));
    for (const i of this.intros) i.t += dt;
    this.intros = this.intros.filter((i) => i.t < 2.2);
  }

  /** Scale of a piece that was just bought (pops in with a little overshoot), else 1. */
  pop(id) { const t = this.born[id]; return t === undefined ? 1 : Math.max(0.01, easeOutBack(clamp(t / 0.55, 0, 1))); }

  // ---- equipment tiers --------------------------------------------------------------------------
  /** The picture to draw for a station at its owned tier: that tier's own picture, else the best lower tier that exists, else null (= the plain picture). */
  tierImage(line, tier) {
    for (let t = tier; t >= 2; t--) { const name = EQUIPMENT_ART[line]?.[t]; const img = name ? getImage(`int-${name}`) : null; if (img) return img; }
    return null;
  }

  /**
   * A station in the look of its owned tier. Only real pictures change its look (EQUIPMENT_ART); when the picture of a tier does not exist yet
   * the plain picture is kept as it is, and the level shows on the small badge below it. Nothing is tinted, scaled or invented.
   */
  /** Where a tier picture stands: on the plain picture's ground line and centre, a little smaller (the new pictures fill their frame more). */
  tierRect(art, dx, dy, w, h) {        // by width (a cabinet stays as wide as the plain one; steam or a crest may rise above), never much taller
    const k = Math.min((w * TIER_SCALE) / art.naturalWidth, (h * 1.15) / art.naturalHeight), w2 = art.naturalWidth * k, h2 = art.naturalHeight * k;
    return { x: dx + (w - w2) / 2, y: dy + h - h2, w: w2, h: h2 };
  }
  tierOf(a) { const line = LINE_OF_AREA[a.id]; return line && this.shop ? this.shop.tier(line) : 1; }
  tierArtOf(a) { const t = this.tierOf(a); return t > 1 ? this.tierImage(LINE_OF_AREA[a.id], t) : null; }

  drawTiered(ctx, a, img, dx, dy, w, h) {
    const line = LINE_OF_AREA[a.id], tier = line && this.shop ? this.shop.tier(line) : 1;
    const art = tier > 1 ? this.tierImage(line, tier) : null;
    const born = tier > 1 ? this.pop(this.shop.tierItem(line)?.id) : 1;
    ctx.save();
    if (born !== 1) { ctx.translate(dx + w / 2, dy + h); ctx.scale(born, born); ctx.translate(-(dx + w / 2), -(dy + h)); }     // pops in when just bought
    if (art) {                                                    // the tier's own picture: same ground line and centre as the plain one, its own proportions
      const r = this.tierRect(art, dx, dy, w, h);
      ctx.drawImage(art, r.x, r.y, r.w, r.h);
    } else ctx.drawImage(img, dx, dy, w, h);
    ctx.restore();
    if (tier > 1 && !art) this.plaque(ctx, dx + w / 2, dy + h - 6, tier);      // the stars only while the tier has no picture of its own
  }

  /** Tier pictures that exist (loaded) and the ones still missing, for the dev tools and tests: [{ line, tier, name, ok }]. */
  equipmentArtStatus() {
    const out = [];
    for (const [line, tiers] of Object.entries(EQUIPMENT_ART)) for (const [tier, name] of Object.entries(tiers)) out.push({ line, tier: +tier, name, ok: !!getImage(`int-${name}`) });
    return out;
  }

  /** A small brass plaque with one star per tier above the first, on the front of the station. */
  plaque(ctx, cx, y, tier) {
    const n = tier - 1, w = 18 + n * 22, h = 22;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - w / 2, y - h / 2, w, h, 8) : ctx.rect(cx - w / 2, y - h / 2, w, h);
    ctx.fillStyle = PAL.honeyDark; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = PAL.brownDark; ctx.stroke();
    for (let i = 0; i < n; i++) this.star(ctx, cx + (i - (n - 1) / 2) * 20, y, 8, '#FFE08A');
  }
  star(ctx, x, y, r, fill) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r, px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }

  // ---- decoration --------------------------------------------------------------------------------
  placed(kind) { return (this.shop?.placements() ?? []).filter((p) => DECOR_SLOTS[p.slot]?.kind === kind); }

  /** Rugs and mats lying on the floor (drawn under the furniture and the people). */
  drawFlat(ctx) {
    if (this.shop?.has('areaAisle')) this.drawAisle(ctx);
    for (const { d, slot } of this.placed('flat')) {
      const sl = DECOR_SLOTS[slot], img = this.imgOf(d), k = perspScale(sl.y), w = sl.w * k * this.pop(d.id), wy = this.scene.warpAt(sl.y);
      if (img) { const h = w * img.naturalHeight / img.naturalWidth; ctx.drawImage(img, sl.x - w / 2, sl.y - h / 2 + wy, w, h); }
      else {                                                       // stand-in: a plain woven mat
        const h = w * 0.4;
        ctx.fillStyle = 'rgba(184,95,59,.9)'; ctx.beginPath(); ctx.ellipse(sl.x, sl.y + wy, w / 2, h / 2, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = PAL.cream; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(sl.x, sl.y + wy, w * 0.4, h * 0.36, 0, 0, 7); ctx.stroke();
      }
    }
  }

  /** The aisle as its own section once its area is bought: a polished strip with a thin border and brass studs in the corners. */
  drawAisle(ctx) {
    const y0 = 905, y1 = 1405, x0 = 340, x1 = 560, wy0 = this.scene.warpAt(y0), wy1 = this.scene.warpAt(y1), pop = this.pop('areaAisle');
    ctx.save();
    ctx.globalAlpha = Math.min(1, pop);
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0 + wy0, x1 - x0, y1 + wy1 - y0 - wy0, 26) : ctx.rect(x0, y0 + wy0, x1 - x0, y1 + wy1 - y0 - wy0);
    ctx.fillStyle = 'rgba(255,238,196,.13)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,246,222,.42)'; ctx.stroke();
    for (const [x, y, w] of [[x0 + 14, y0 + 14, wy0], [x1 - 14, y0 + 14, wy0], [x0 + 14, y1 - 14, wy1], [x1 - 14, y1 - 14, wy1]]) { ctx.beginPath(); ctx.arc(x, y + w, 5, 0, 7); ctx.fillStyle = '#E3B64E'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = PAL.brownDark; ctx.stroke(); }
    ctx.restore();
  }

  /** Things standing on the floor and the waiting-area posts: depth-sorted with the people by the scene ({ y, draw }). */
  items() {
    const out = [];
    for (const { d, slot } of this.placed('stand')) {
      const sl = DECOR_SLOTS[slot];
      out.push({ y: sl.y, draw: (ctx) => this.drawStanding(ctx, d, sl) });
    }
    const q = this.shop?.queueBonus() ?? 0;
    if (q > 0) out.push({ y: 805, draw: (ctx) => this.drawPosts(ctx, q) });
    return out;
  }

  drawStanding(ctx, d, sl) {
    const img = this.imgOf(d), k = perspScale(sl.y), h = sl.h * k, pop = this.pop(d.id);
    ctx.save();
    ctx.translate(sl.x, sl.y); ctx.scale(pop, pop); ctx.translate(-sl.x, -sl.y);
    if (img) {
      const w = h * img.naturalWidth / img.naturalHeight, dx = sl.x - w / 2, dy = sl.y - h;
      this.scene.castShadow(ctx, `decor-${d.id}-${this.shop?.itemLevel?.(d.id) ?? 1}`, img, dx, dy, w, h);     // (one shadow per level picture)
      this.scene.grounding(ctx, sl.x, sl.y, w * 0.7);
      if (d.type === 'plant') {                                     // a plant stirs a little, as if in a breath of air: its top leans, its pot stays put
        const lean = Math.sin(this.scene.t * 0.8 + sl.x * 0.013) * 0.025;
        ctx.save(); ctx.translate(sl.x, sl.y); ctx.transform(1, 0, lean, 1, 0, 0); ctx.translate(-sl.x, -sl.y);
        ctx.drawImage(img, dx, dy, w, h); ctx.restore();
      } else ctx.drawImage(img, dx, dy, w, h);
    } else {                                                       // stand-in: a clay pot with leaves
      const w = h * 0.7;
      this.scene.grounding(ctx, sl.x, sl.y, w * 0.8);
      ctx.fillStyle = '#B85F3B'; ctx.beginPath(); ctx.moveTo(sl.x - w * 0.3, sl.y - h * 0.35); ctx.lineTo(sl.x + w * 0.3, sl.y - h * 0.35); ctx.lineTo(sl.x + w * 0.2, sl.y); ctx.lineTo(sl.x - w * 0.2, sl.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = PAL.green; for (const [dx, dy, r] of [[-0.25, -0.55, 0.22], [0.2, -0.65, 0.25], [0, -0.85, 0.24]]) { ctx.beginPath(); ctx.ellipse(sl.x + dx * w, sl.y + dy * h, r * w, r * h * 0.8, 0, 0, 7); ctx.fill(); }
    }
    ctx.restore();
  }

  /** Brass posts and a rope along the places where guests wait (the waiting-area expansion). */
  drawPosts(ctx, q) {
    const y = 806, xs = q >= 2 ? [196, 422, 648] : [236, 608], sc = perspScale(y);
    const post = (x) => {
      shadow(ctx, x + 4, y + 2, 18 * sc, 5, 0.25);
      ctx.fillStyle = '#E3B64E'; ctx.fillRect(x - 3 * sc, y - 62 * sc, 6 * sc, 62 * sc);
      ctx.beginPath(); ctx.arc(x, y - 64 * sc, 8 * sc, 0, 7); ctx.fillStyle = '#F4CF73'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = PAL.brownDark; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y, 13 * sc, 5 * sc, 0, 0, 7); ctx.fillStyle = '#C79A2E'; ctx.fill();
    };
    for (let i = 0; i < xs.length - 1; i++) {                       // a sagging rope between the posts
      const x0 = xs[i], x1 = xs[i + 1];
      ctx.strokeStyle = PAL.terracotta; ctx.lineWidth = 6 * sc; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y - 56 * sc); ctx.quadraticCurveTo((x0 + x1) / 2, y - 36 * sc, x1, y - 56 * sc); ctx.stroke();
    }
    for (const x of xs) post(x);
  }

  /**
   * What the café looks like at its stage (drawn on the back wall): stage 2 a hanging wooden name sign, stage 3 the sign in warmer colours and a
   * garland of pennants either side of it, stage 4 a gold-framed sign with stars and twinkles. Vector drawing, it follows the stage in the save.
   */
  drawStage(ctx) {
    const stage = this.shop?.stageId ?? 1;
    if (stage < 2) return;
    const name = this.scene.game.profile?.name || this.shop.stage().name, t = this.scene.t, pop = Math.min(1, this.pop('stage')), cx = 548, y = 138, w = stage >= 4 ? 248 : 206, h = stage >= 4 ? 50 : 42;     // right of centre: the goal chip sits under the top bar on the left
    ctx.save();
    ctx.translate(cx, y); ctx.scale(pop, pop); ctx.translate(-cx, -y);
    if (stage >= 3) {                                               // pennant garland, sagging between hooks on the wall
      const flags = ['#F5E6C8', '#B85F3B', '#7D9855', '#C99A61'];
      for (const [x0, x1] of [[26, cx - w / 2 - 14], [cx + w / 2 + 14, 874]]) {
        const n = 7, sag = 26, yb = y + 12;
        ctx.strokeStyle = PAL.brownDark; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x0, yb); ctx.quadraticCurveTo((x0 + x1) / 2, yb + sag * 2, x1, yb); ctx.stroke();
        for (let i = 0; i < n; i++) {
          const k = (i + 0.5) / n, px = x0 + (x1 - x0) * k, py = yb + sag * 4 * k * (1 - k) + 1;
          ctx.beginPath(); ctx.moveTo(px - 11, py); ctx.lineTo(px + 11, py); ctx.lineTo(px, py + 26); ctx.closePath();
          ctx.fillStyle = flags[i % 4]; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = PAL.brownDark; ctx.stroke();
        }
      }
    }
    for (const dx of [-w * 0.32, w * 0.32]) { ctx.strokeStyle = PAL.brownDark; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + dx, y - h / 2 - 24); ctx.lineTo(cx + dx, y - h / 2 + 2); ctx.stroke(); }
    shadow(ctx, cx + 4, y + h / 2 + 6, w * 0.42, 5, 0.2);
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12, 14) : ctx.rect(cx - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12);
    ctx.fillStyle = stage >= 4 ? '#E3B64E' : PAL.brown; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = PAL.brownDark; ctx.stroke();
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - w / 2, y - h / 2, w, h, 10) : ctx.rect(cx - w / 2, y - h / 2, w, h);
    ctx.fillStyle = stage >= 3 ? '#F6E6BC' : '#D9B982'; ctx.fill();
    const fontPx = stage >= 4 ? 25 : 22;
    ctx.font = `800 ${fontPx}px "Trebuchet MS", sans-serif`;
    const fit = Math.min(1, (w - 24) / Math.max(1, ctx.measureText(name).width));                  // a long name shrinks to fit the sign
    label(ctx, name, cx, y + 1, { font: `800 ${Math.round(fontPx * fit)}px "Trebuchet MS", sans-serif`, fill: stage >= 3 ? PAL.terracottaDark : PAL.brownDark, lw: 0 });
    if (stage >= 4) {
      for (const dx of [-w / 2 - 22, w / 2 + 22]) this.star(ctx, cx + dx, y, 12, '#FFE08A');
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) { const p = (t * 0.5 + i * 0.2) % 1, px = cx - w / 2 + w * ((i * 0.23 + 0.08) % 1), py = y - h / 2 + h * ((i * 0.41) % 1); ctx.fillStyle = `rgba(255,240,170,${0.8 * Math.sin(p * Math.PI)})`; ctx.beginPath(); ctx.arc(px, py, 2 + 3 * Math.sin(p * Math.PI), 0, 7); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  /** Shelves on the back wall. */
  drawWall(ctx) {
    this.drawStage(ctx);
    if (this.shop?.has('areaWall')) {                              // the wooden display panel the shelves hang on
      const x = 732, y = 244, w = 148, h = 214, pop = Math.min(1, this.pop('areaWall'));
      ctx.save(); ctx.globalAlpha = pop;
      shadow(ctx, x + w / 2 + 3, y + h + 4, w * 0.5, 6, 0.2);
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 10) : ctx.rect(x, y, w, h);
      ctx.fillStyle = '#B07C48'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = PAL.brown; ctx.stroke();
      ctx.strokeStyle = 'rgba(70,48,32,.35)'; ctx.lineWidth = 2;
      for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x + (w / 5) * i, y + 4); ctx.lineTo(x + (w / 5) * i, y + h - 4); ctx.stroke(); }
      ctx.restore();
    }
    for (const { d, slot } of this.placed('wall')) {
      const sl = DECOR_SLOTS[slot], img = this.imgOf(d), pop = this.pop(d.id);
      ctx.save(); ctx.translate(sl.x, sl.y); ctx.scale(pop, pop); ctx.translate(-sl.x, -sl.y);
      if (img) {
        const w = sl.w, h = w * img.naturalHeight / img.naturalWidth;
        shadow(ctx, sl.x + 4, sl.y + 3, w * 0.4, 5, 0.18);
        ctx.drawImage(img, sl.x - w / 2, sl.y - h, w, h);
      } else { ctx.fillStyle = PAL.brown; ctx.fillRect(sl.x - sl.w / 2, sl.y - 10, sl.w, 8); }
      ctx.restore();
    }
  }

  /** Pendant lamps hanging in the aisle (front layer): the picture on a cord that fades into the air, plus a warm pool of light on the floor. */
  drawHang(ctx) {
    const t = this.scene.t;
    for (const { d, slot } of this.placed('hang')) {
      const sl = DECOR_SLOTS[slot], img = this.imgOf(d), base = d.art?.image ? getImage(`int-${d.art.image}`) : null, k = perspScale(sl.y), wy = this.scene.warpAt(sl.y), pop = this.pop(d.id);
      const h0 = sl.h * k, w = base ? h0 * base.naturalWidth / base.naturalHeight : img ? h0 * img.naturalWidth / img.naturalHeight : h0 * 0.9;      // as wide as the plain lamp: a raised lamp's crystals hang lower, the shade keeps its size
      const h = img ? w * img.naturalHeight / img.naturalWidth : h0;
      const top = sl.y - h0 + wy, sway = Math.sin(t * 0.9 + sl.y) * 2;
      ctx.save();
      ctx.translate(sl.x, sl.y + wy); ctx.scale(pop, pop); ctx.translate(-sl.x, -(sl.y + wy));
      const g = ctx.createLinearGradient(0, top - 70, 0, top + 6);
      g.addColorStop(0, 'rgba(70,48,32,0)'); g.addColorStop(1, 'rgba(70,48,32,.9)');
      ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sl.x, top - 70); ctx.lineTo(sl.x + sway * 0.3, top + 8); ctx.stroke();   // a short cord that fades out: it does not cross the rug above
      if (img) ctx.drawImage(img, sl.x - w / 2 + sway, top, w, h);
      else { ctx.fillStyle = '#C97A3A'; ctx.beginPath(); ctx.moveTo(sl.x - w * 0.4, top + h * 0.7); ctx.quadraticCurveTo(sl.x, top - h * 0.1, sl.x + w * 0.4, top + h * 0.7); ctx.closePath(); ctx.fill(); }
      ctx.globalCompositeOperation = 'lighter';
      glowAt(ctx, sl.x + sway, top + h * 0.8, 90 * k, '255,196,110', 0.2 + 0.04 * Math.sin(t * 2 + sl.y));
      glowAt(ctx, sl.x, sl.y + wy + 150, 140 * k, '255,190,100', 0.07);     // the pool on the floor below
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
    }
  }

  /** Theme particles over the whole room: spring petals or cosy snow with a warm glow. */
  drawTheme(ctx) {
    const theme = this.shop?.theme(), t = this.scene.t;
    if (!theme) return;
    const c = this.scene.cam, W = c.wr - c.wl, H = c.wb;
    ctx.save();
    for (const p of this.petals) {
      const x = c.wl + ((p.x + t * (theme === 'spring' ? p.v * 0.6 : p.v * 0.15) + Math.sin(t * 0.8 + p.p) * 25) % W + W) % W;
      const y = ((p.y + t * p.v * (theme === 'spring' ? 1 : 0.8)) % (H + 60)) - 30;
      if (theme === 'spring') { ctx.fillStyle = 'rgba(255,170,190,.85)'; ctx.beginPath(); ctx.ellipse(x, y, p.s * 1.6, p.s * 0.9, Math.sin(t + p.p) * 2, 0, 7); ctx.fill(); }
      else { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(x, y, p.s * 0.7, 0, 7); ctx.fill(); }
    }
    if (theme === 'cozy') { ctx.globalCompositeOperation = 'lighter'; glowAt(ctx, 450, 700, 700, '255,170,80', 0.07); ctx.globalCompositeOperation = 'source-over'; }
    ctx.restore();
  }

  /** Rings, labels and spotlights for things just bought or used for the first time (drawn on top of everything). */
  drawFx(ctx) {
    const s = this.scene;
    for (const r of this.reveals) {
      const k = clamp(r.t / 1.1, 0, 1), y = r.y + s.warpAt(r.y), a = (1 - k) * (r.t < 0.2 ? r.t / 0.2 : 1);
      ctx.save();
      ctx.globalAlpha = clamp(a * 1.4, 0, 1);
      ctx.strokeStyle = r.big ? '#FFE08A' : PAL.paper; ctx.lineWidth = 8 * (1 - k) + 2;
      ctx.beginPath(); ctx.arc(r.x, y, (r.big ? 80 : 40) + k * (r.big ? 260 : 130), 0, 7); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter'; glowAt(ctx, r.x, y, 110 + k * 60, '255,226,140', 0.35 * (1 - k)); ctx.globalCompositeOperation = 'source-over';
      const lt = clamp(r.t / (r.big ? 3.2 : 2.6), 0, 1);
      ctx.globalAlpha = clamp(Math.min(1, r.t * 4) * (1 - Math.max(0, lt - 0.7) / 0.3), 0, 1);
      ctx.font = `700 ${r.big ? 44 : 32}px sans-serif`;
      const half = ctx.measureText(r.text).width / 2 + 14, lx = clamp(r.x, s.cam.wl + half, s.cam.wr - half);   // the label stays on screen
      label(ctx, r.text, lx, y - 70 - lt * 40, { font: `700 ${r.big ? 44 : 32}px sans-serif`, fill: PAL.cream, lw: 6 });
      ctx.restore();
    }
    for (const i of this.intros) {                                  // a light cone and the name over the equipment on its first use
      const a = AREAS.find((x) => x.id === i.areaId), k = clamp(i.t / 2.2, 0, 1), cx = a.x + a.w / 2, y = a.y + s.warpAt(a.y);
      ctx.save();
      ctx.globalAlpha = Math.sin(k * Math.PI);
      ctx.globalCompositeOperation = 'lighter';
      glowAt(ctx, cx, y + a.h * 0.5, a.w * 0.9, '255,230,150', 0.32);
      ctx.globalCompositeOperation = 'source-over';
      label(ctx, i.text, cx, y - 26 - k * 20, { font: '700 30px sans-serif', fill: PAL.cream, lw: 6 });
      ctx.restore();
    }
  }
}
