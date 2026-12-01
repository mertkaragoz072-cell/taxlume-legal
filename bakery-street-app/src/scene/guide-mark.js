// The spotlight of Fındık Nine's walk-through, shared by the café and the town square: everything goes dark except the thing she is talking
// about (a soft-edged rounded hole around it), and an arrow bobs above it. Scene units; drawn after the scene, before the full-screen tints.
// The dark layer is a huge rectangle with a hole cut by the even-odd rule, so it works the same on the web canvas and in the Skia adapter.
export function drawGuideMark(ctx, x, y, rx, ry, top, t) {
  const w = rx * 2, h = ry * 2, x0 = x - rx, y0 = y - ry, r = Math.min(rx, ry) * 0.5;
  const hole = (pad) => { ctx.roundRect(x0 - pad, y0 - pad, w + pad * 2, h + pad * 2, r + pad); };
  ctx.save();
  for (const [pad, a] of [[0, 0.15], [10, 0.15], [20, 0.15], [30, 0.42]]) {   // the edge fades in over 30 units, then the room is dark
    ctx.beginPath(); ctx.rect(-6000, -6000, 12000, 12000); hole(pad);
    ctx.fillStyle = `rgba(20,12,6,${a})`; ctx.fill('evenodd');
  }
  const ay = top - 40 - Math.abs(Math.sin(t * 3)) * 20;          // the arrow, bobbing above the lit thing
  ctx.translate(x, ay);
  ctx.beginPath(); ctx.moveTo(-18, -46); ctx.lineTo(18, -46); ctx.lineTo(18, -16); ctx.lineTo(34, -16); ctx.lineTo(0, 20); ctx.lineTo(-34, -16); ctx.lineTo(-18, -16); ctx.closePath();
  ctx.fillStyle = '#FFD45E'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#B85F3B'; ctx.stroke();
  ctx.restore();
}
