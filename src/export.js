// Imagen de la tabla para compartir con los jugadores (PNG, 1080 px de ancho).

const C = {
  ground: '#0c1b3a',
  panel: '#13264d',
  panelAlt: '#102143',
  rule: '#2bd67b',
  gold: '#f5c542',
  red: '#ff6b70',
  ink: '#ffffff',
  muted: '#a9b8d6',
};

const W = 1080;
const PAD = 64;

function arrow(ctx, x, y, up, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  if (up) { ctx.moveTo(x, y - 9); ctx.lineTo(x + 10, y + 6); ctx.lineTo(x - 10, y + 6); }
  else { ctx.moveTo(x, y + 9); ctx.lineTo(x + 10, y - 6); ctx.lineTo(x - 10, y - 6); }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

/**
 * @param {{title:string, subtitle:string, rows:Array, moves:Object, demo?:boolean}} data
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function renderStandingsImage({ title, subtitle, rows, moves, demo }) {
  await Promise.all([
    document.fonts.load('700 64px "Barlow Condensed"'),
    document.fonts.load('400 30px "Barlow"'),
    document.fonts.load('700 30px "Barlow"'),
  ]);

  const headH = 260;
  const colH = 56;
  const footH = 120;
  const FRAME = 1350;
  // Llena el formato 1080x1350; con muchas filas, la imagen crece hacia abajo.
  const rowH = Math.max(56, Math.min(96, Math.floor((FRAME - headH - colH - footH - 8) / Math.max(rows.length, 1))));
  const H = Math.max(FRAME, headH + 8 + colH + rows.length * rowH + footH);

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = C.ground;
  ctx.fillRect(0, 0, W, H);

  // Banda superior
  ctx.fillStyle = C.panel;
  ctx.fillRect(0, 0, W, headH - 40);
  ctx.fillStyle = C.rule;
  ctx.fillRect(0, headH - 40, W, 8);

  ctx.fillStyle = C.ink;
  ctx.font = '700 96px "Barlow Condensed"';
  ctx.fillText(fit(ctx, title.toUpperCase(), W - PAD * 2), PAD, 136);
  ctx.fillStyle = C.muted;
  ctx.font = '400 32px "Barlow"';
  ctx.fillText(fit(ctx, `Liga Commander · ${subtitle}`, W - PAD * 2), PAD, 188);

  // Encabezados de columna
  const y0 = headH + 8;
  const col = { pos: PAD + 28, mv: PAD + 92, name: PAD + 128, pj: W - PAD - 340, g: W - PAD - 170, pts: W - PAD };
  ctx.fillStyle = C.muted;
  ctx.font = '700 24px "Barlow Condensed"';
  ctx.letterSpacing = '3px';
  ctx.textAlign = 'center';
  ctx.fillText('#', col.pos, y0 + 34);
  ctx.textAlign = 'left';
  ctx.fillText('JUGADOR', col.name, y0 + 34);
  ctx.textAlign = 'right';
  ctx.fillText('MESAS', col.pj, y0 + 34);
  ctx.fillText('GANADAS', col.g, y0 + 34);
  ctx.fillText('PTS', col.pts, y0 + 34);
  ctx.letterSpacing = '0px';

  rows.forEach((r, i) => {
    const y = y0 + colH + i * rowH;
    const mid = y + rowH / 2;
    ctx.fillStyle = i % 2 ? C.panelAlt : C.panel;
    ctx.fillRect(PAD, y, W - PAD * 2, rowH - 4);
    if (r.rank === 1) {
      const chip = Math.min(56, rowH - 20);
      ctx.fillStyle = C.gold;
      ctx.beginPath();
      ctx.roundRect(col.pos - chip / 2, mid - 2 - chip / 2, chip, chip, 8);
      ctx.fill();
    }
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = r.rank === 1 ? C.ground : C.ink;
    ctx.font = `700 ${rowH > 60 ? 40 : 32}px "Barlow Condensed"`;
    ctx.fillText(String(r.rank), col.pos, mid);
    const mv = moves[r.id] ?? 0;
    if (mv > 0) arrow(ctx, col.mv, mid, true, C.rule);
    else if (mv < 0) arrow(ctx, col.mv, mid, false, C.red);
    ctx.textAlign = 'left';
    ctx.fillStyle = C.ink;
    ctx.font = `${r.rank === 1 ? 700 : 400} ${rowH > 60 ? 32 : 28}px "Barlow"`;
    ctx.fillText(fit(ctx, r.name, col.pj - col.name - 120), col.name, mid);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.muted;
    ctx.font = `700 ${rowH > 60 ? 32 : 28}px "Barlow Condensed"`;
    ctx.fillText(String(r.played), col.pj, mid);
    ctx.fillText(String(r.wins), col.g, mid);
    ctx.fillStyle = r.rank === 1 ? C.gold : C.ink;
    ctx.font = `700 ${rowH > 60 ? 44 : 36}px "Barlow Condensed"`;
    ctx.fillText(String(r.points), col.pts - 16, mid);
    ctx.textBaseline = 'alphabetic';
  });

  ctx.textAlign = 'left';
  ctx.fillStyle = C.muted;
  ctx.font = '400 26px "Barlow"';
  ctx.fillText('1.º 4 pts · 2.º 3 · 3.º 2 · 4.º 1', PAD, H - 56);
  if (demo) {
    ctx.textAlign = 'right';
    ctx.fillStyle = C.gold;
    ctx.fillText('Datos de ejemplo', W - PAD, H - 56);
  }
  return cv;
}

export async function shareCanvas(canvas, filename) {
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  const file = new File([blob], filename, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Tabla de la liga' });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
