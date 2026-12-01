// The pointer of Fındık Nine's walk-through, shared by the café and the town square: a golden ring that breathes around a thing and a
// bobbing arrow above it. Scene units; drawn after the scene, before the full-screen tints.
export function drawGuideMark(ctx, x, y, rx, ry, top, t) {
  const k = 1 + Math.sin(t * 3.2) * 0.05, a = 0.75 + Math.sin(t * 3.2) * 0.2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = `rgba(255,214,120,${0.35 * a})`; ctx.lineWidth = 26;
  ctx.beginPath(); ctx.ellipse(x, y, rx * k, ry * k, 0, 0, 7); ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = `rgba(255,236,170,${a})`; ctx.lineWidth = 7; ctx.setLineDash?.([22, 14]); ctx.lineDashOffset = -t * 40;
  ctx.beginPath(); ctx.ellipse(x, y, rx * k, ry * k, 0, 0, 7); ctx.stroke();
  ctx.setLineDash?.([]);
  const ay = top - 46 - Math.abs(Math.sin(t * 3)) * 22;
  ctx.translate(x, ay);
  ctx.beginPath(); ctx.moveTo(-18, -46); ctx.lineTo(18, -46); ctx.lineTo(18, -16); ctx.lineTo(34, -16); ctx.lineTo(0, 20); ctx.lineTo(-34, -16); ctx.lineTo(-18, -16); ctx.closePath();
  ctx.fillStyle = '#FFD45E'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#B85F3B'; ctx.stroke();
  ctx.restore();
}
