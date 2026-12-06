// Imagen de la tabla para compartir con los jugadores (PNG, 1080 px de ancho).
// Estilo "tabla de liga": marco de piedra oscura con brillo rojo, título
// grabado, podio del top 3 con el arte de su comandante y la tabla debajo.

const W = 1080;
const FRAME = 40;          // margen exterior del marco
const INNER = 92;          // margen del contenido
const MIN_H = 1350;

const C = {
  ground: '#0b090c',
  stoneA: '#57504f',
  stoneB: '#2b2729',
  stoneC: '#6b6362',
  ember: '#ff4a2e',
  emberSoft: 'rgba(255, 74, 46, 0.55)',
  ink: '#f6e9da',
  inkSoft: '#d9c6b4',
  muted: '#9d8f86',
  rule: 'rgba(150, 120, 110, 0.55)',
  ruleSoft: 'rgba(120, 95, 88, 0.45)',
  row: 'rgba(14, 11, 13, 0.92)',
  rowAlt: 'rgba(24, 19, 21, 0.92)',
};

const TIERS = {
  1: { label: 'Oro', a: '#fff1b8', b: '#f5c542', c: '#9c6a0c', glow: 'rgba(245, 197, 66, 0.65)', ink: '#2a1c04' },
  2: { label: 'Plata', a: '#ffffff', b: '#cfd6df', c: '#6f7682', glow: 'rgba(214, 224, 238, 0.5)', ink: '#1b1f25' },
  3: { label: 'Bronce', a: '#ffd9b5', b: '#d38c4f', c: '#6f4220', glow: 'rgba(211, 140, 79, 0.55)', ink: '#2a1606' },
};

const display = (weight, size) => `${weight} ${size}px "Cinzel", Georgia, serif`;

// ——— Arte del comandante (Scryfall) ———
const artCache = new Map();

/**
 * Busca la carta por nombre (búsqueda aproximada de Scryfall) y carga su arte
 * recortado. Devuelve { name, artist, img } o lanza un error legible.
 */
export function loadCommanderArt(query) {
  const q = String(query ?? '').trim();
  if (!q) return Promise.resolve(null);
  const k = q.toLowerCase();
  if (!artCache.has(k)) {
    const job = (async () => {
      const res = await fetch(`https://api.scryfall.com/cards/named?fuzzy=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
      if (res.status === 404) throw new Error(`No encontré la carta "${q}".`);
      if (!res.ok) throw new Error('Scryfall no respondió. Intenta de nuevo.');
      const card = await res.json();
      const face = card.image_uris ? card : card.card_faces?.[0];
      const url = face?.image_uris?.art_crop;
      if (!url) throw new Error(`"${card.name}" no tiene arte disponible.`);
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error(`No se pudo cargar el arte de "${card.name}".`));
        im.src = url;
      });
      return { name: card.name, artist: face.artist ?? card.artist ?? '', img };
    })();
    job.catch(() => artCache.delete(k));
    artCache.set(k, job);
  }
  return artCache.get(k);
}

/** Sugerencias de nombres de carta para el campo del comandante. */
export async function suggestCards(prefix) {
  const q = String(prefix ?? '').trim();
  if (q.length < 3) return [];
  try {
    const res = await fetch(`https://api.scryfall.com/cards/autocomplete?q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return [];
    return (await res.json()).data?.slice(0, 8) ?? [];
  } catch {
    return [];
  }
}

// ——— Utilidades de dibujo ———
function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

function fitSize(ctx, text, weight, size, max, min = 18) {
  let s = size;
  ctx.font = display(weight, s);
  while (s > min && ctx.measureText(text).width > max) { s -= 2; ctx.font = display(weight, s); }
  return s;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Placa con esquinas achaflanadas (título y pie). */
function plate(ctx, cx, y, w, h, cut = 26) {
  const x = cx - w / 2;
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + h / 2);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h / 2);
  ctx.closePath();
}

function stoneGradient(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, C.stoneC);
  g.addColorStop(0.35, C.stoneB);
  g.addColorStop(0.65, C.stoneA);
  g.addColorStop(1, C.stoneB);
  return g;
}

function glowStroke(ctx, color, blur, width, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

function engraved(ctx, text, x, y, size, { weight = 800, align = 'center', glow = true, max = Infinity } = {}) {
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const s = Number.isFinite(max) ? fitSize(ctx, text, weight, size, max) : size;
  ctx.font = display(weight, s);
  const g = ctx.createLinearGradient(0, y - s / 2, 0, y + s / 2);
  g.addColorStop(0, '#fff6ec');
  g.addColorStop(0.55, '#f6d2c2');
  g.addColorStop(1, '#d99a86');
  if (glow) {
    ctx.shadowColor = C.emberSoft;
    ctx.shadowBlur = 22;
  }
  ctx.fillStyle = g;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(60, 20, 14, 0.6)';
  ctx.strokeText(text, x, y);
  ctx.restore();
}

function diamond(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.fillStyle = color;
  ctx.fillRect(-r / 2, -r / 2, r, r);
  ctx.restore();
}

// Generador determinista para las brasas del fondo (misma imagen cada vez).
function rand(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function background(ctx, H) {
  ctx.fillStyle = C.ground;
  ctx.fillRect(0, 0, W, H);
  // Brillos rojos en los bordes
  for (const [x, y, r, a] of [[0, 0, 520, 0.28], [W, 0, 520, 0.22], [0, H, 560, 0.26], [W, H, 560, 0.3], [W / 2, H * 0.45, 700, 0.08]]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255, 70, 40, ${a})`);
    g.addColorStop(1, 'rgba(255, 70, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  // Brasas
  const r = rand(7);
  ctx.save();
  for (let i = 0; i < 140; i++) {
    const x = r() * W;
    const edge = r() < 0.75;
    const y = edge ? (r() < 0.5 ? r() * 260 : H - r() * 320) : r() * H;
    const s = 0.6 + r() * 2.2;
    ctx.globalAlpha = 0.25 + r() * 0.6;
    ctx.shadowColor = C.ember;
    ctx.shadowBlur = 8;
    ctx.fillStyle = r() < 0.5 ? '#ff7a45' : '#ffb36b';
    ctx.beginPath();
    ctx.arc(x, y, s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Viñeta
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

function frame(ctx, H) {
  const x = FRAME;
  const y = FRAME;
  const w = W - FRAME * 2;
  const h = H - FRAME * 2;
  rr(ctx, x, y, w, h, 18);
  ctx.save();
  ctx.lineWidth = 16;
  ctx.strokeStyle = stoneGradient(ctx, x, y, x + w, y + h);
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 20;
  ctx.stroke();
  ctx.restore();
  rr(ctx, x + 14, y + 14, w - 28, h - 28, 12);
  glowStroke(ctx, C.ember, 18, 2, 0.8);
  rr(ctx, x - 6, y - 6, w + 12, h + 12, 22);
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 120, 90, 0.35)';
  ctx.stroke();
  ctx.restore();
  for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) diamond(ctx, cx, cy, 16, '#ff5a3c');
  for (const cy of [y + h * 0.33, y + h * 0.66]) { diamond(ctx, x, cy, 10, '#ff7a55'); diamond(ctx, x + w, cy, 10, '#ff7a55'); }
}

// ——— Podio ———
function coverImage(ctx, img, x, y, w, h, focusY = 0.35) {
  const s = Math.max(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) * focusY, dw, dh);
}

function podiumCard(ctx, { x, y, w, h, place, row, art }) {
  const t = TIERS[place];
  const r = 20;
  // Halo del color del puesto
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.shadowColor = t.glow;
  ctx.shadowBlur = 42;
  ctx.fillStyle = '#120e10';
  ctx.fill();
  ctx.restore();
  // Arte: ocupa la parte de arriba sin sombras encima; los textos van en una
  // franja oscura abajo, así el comandante se ve completo.
  const textH = art ? 168 : 140;
  const artH = h - textH + 40;
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.fillStyle = '#0f0b0d';
  ctx.fillRect(x, y, w, h);
  if (art?.img) {
    coverImage(ctx, art.img, x, y, w, artH, 0.4);
    // Fundido del arte hacia la franja de texto
    const fade = ctx.createLinearGradient(0, y + artH - 90, 0, y + artH);
    fade.addColorStop(0, 'rgba(15,11,13,0)');
    fade.addColorStop(1, 'rgba(15,11,13,1)');
    ctx.fillStyle = fade;
    ctx.fillRect(x, y + artH - 90, w, 90);
  } else {
    const g = ctx.createRadialGradient(x + w / 2, y + h * 0.35, 10, x + w / 2, y + h * 0.35, h * 0.8);
    g.addColorStop(0, t.c);
    g.addColorStop(1, '#120e10');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  }
  // Leve sombra arriba para que la medalla resalte
  const top = ctx.createLinearGradient(0, y, 0, y + 70);
  top.addColorStop(0, 'rgba(8,6,8,0.45)');
  top.addColorStop(1, 'rgba(8,6,8,0)');
  ctx.fillStyle = top;
  ctx.fillRect(x, y, w, 70);
  ctx.restore();
  // Marco metálico
  const metal = ctx.createLinearGradient(x, y, x + w, y + h);
  metal.addColorStop(0, t.a);
  metal.addColorStop(0.45, t.b);
  metal.addColorStop(0.7, t.c);
  metal.addColorStop(1, t.b);
  rr(ctx, x, y, w, h, r);
  ctx.save();
  ctx.lineWidth = 7;
  ctx.strokeStyle = metal;
  ctx.stroke();
  ctx.restore();
  rr(ctx, x + 9, y + 9, w - 18, h - 18, r - 8);
  ctx.save();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = t.a;
  ctx.globalAlpha = 0.45;
  ctx.stroke();
  ctx.restore();
  // Medalla con el puesto
  const br = place === 1 ? 38 : 33;
  const bx = x + w / 2;
  const by = y;
  ctx.save();
  ctx.beginPath();
  ctx.arc(bx, by, br, 0, Math.PI * 2);
  ctx.shadowColor = t.glow;
  ctx.shadowBlur = 24;
  ctx.fillStyle = metal;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#120e10';
  ctx.stroke();
  ctx.fillStyle = t.ink;
  ctx.font = display(900, place === 1 ? 42 : 36);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(row.rank), bx, by + 2);
  ctx.restore();
  // Textos
  const pad = 20;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const credit = art ? `${art.name}${art.artist ? ` · Arte: ${art.artist}` : ''}` : '';
  let yy = y + h - 22;
  if (credit) {
    ctx.font = 'italic 400 15px "Barlow", sans-serif';
    ctx.fillStyle = 'rgba(246, 233, 218, 0.62)';
    ctx.fillText(fit(ctx, credit, w - pad * 2), x + w / 2, yy);
    yy -= 30;
  }
  ctx.font = '400 21px "Barlow", sans-serif';
  ctx.fillStyle = C.inkSoft;
  ctx.fillText(`${row.wins} ${row.wins === 1 ? 'partida ganada' : 'partidas ganadas'}`, x + w / 2, yy);
  yy -= 34;
  const ptsSize = place === 1 ? 60 : 52;
  ctx.font = display(900, ptsSize);
  const ptsW = ctx.measureText(String(row.points)).width;
  ctx.font = display(700, 24);
  const unitW = ctx.measureText(' PTS').width;
  const startX = x + w / 2 - (ptsW + unitW) / 2;
  ctx.textAlign = 'left';
  ctx.font = display(900, ptsSize);
  ctx.shadowColor = t.glow;
  ctx.shadowBlur = 18;
  ctx.fillStyle = t.b;
  ctx.fillText(String(row.points), startX, yy);
  ctx.shadowBlur = 0;
  ctx.font = display(700, 24);
  ctx.fillStyle = t.a;
  ctx.fillText(' PTS', startX + ptsW, yy);
  yy -= ptsSize - 4;
  ctx.textAlign = 'center';
  const nameSize = fitSize(ctx, row.name.toUpperCase(), 800, place === 1 ? 38 : 33, w - pad * 2, 20);
  ctx.font = display(800, nameSize);
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = C.ink;
  ctx.fillText(fit(ctx, row.name.toUpperCase(), w - pad * 2), x + w / 2, yy);
  ctx.restore();
}

// ——— Tabla ———
const COLS = [
  { key: 'rank', label: ['PUESTO'], w: 0.17, align: 'center' },
  { key: 'name', label: ['JUGADOR'], w: 0.41, align: 'left' },
  { key: 'points', label: ['PUNTOS'], w: 0.2, align: 'center' },
  { key: 'wins', label: ['PARTIDAS', 'GANADAS'], w: 0.22, align: 'center' },
];

function table(ctx, rows, x, y, w, rowH, headH) {
  const h = headH + rows.length * rowH;
  // Marco de piedra
  rr(ctx, x - 14, y - 14, w + 28, h + 28, 14);
  ctx.save();
  ctx.lineWidth = 14;
  ctx.strokeStyle = stoneGradient(ctx, x, y, x + w, y + h);
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 16;
  ctx.stroke();
  ctx.restore();
  rr(ctx, x - 14, y - 14, w + 28, h + 28, 14);
  glowStroke(ctx, C.ember, 14, 1.5, 0.55);
  // Fondo y filas
  ctx.fillStyle = 'rgba(12, 9, 11, 0.94)';
  ctx.fillRect(x, y, w, h);
  rows.forEach((_, i) => {
    ctx.fillStyle = i % 2 ? C.rowAlt : C.row;
    ctx.fillRect(x, y + headH + i * rowH, w, rowH);
  });
  // Líneas
  ctx.save();
  ctx.strokeStyle = C.rule;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y + headH);
  ctx.lineTo(x + w, y + headH);
  ctx.stroke();
  ctx.strokeStyle = C.ruleSoft;
  ctx.lineWidth = 1;
  for (let i = 1; i < rows.length; i++) {
    ctx.beginPath();
    ctx.moveTo(x, y + headH + i * rowH);
    ctx.lineTo(x + w, y + headH + i * rowH);
    ctx.stroke();
  }
  let cx = x;
  ctx.strokeStyle = C.rule;
  for (const col of COLS.slice(0, -1)) {
    cx += col.w * w;
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(cx, y + h);
    ctx.stroke();
  }
  ctx.restore();
  // Encabezados
  cx = x;
  for (const col of COLS) {
    const cw = col.w * w;
    const mid = cx + cw / 2;
    const lines = col.label;
    const size = lines.length > 1 ? 26 : 30;
    lines.forEach((t, k) => {
      const ly = y + headH / 2 + (k - (lines.length - 1) / 2) * (size + 2);
      engraved(ctx, t, mid, ly, size, { weight: 700, glow: false, max: cw - 16 });
    });
    cx += cw;
  }
  // Filas
  rows.forEach((r, i) => {
    const my = y + headH + i * rowH + rowH / 2 + 2;
    let colX = x;
    for (const col of COLS) {
      const cw = col.w * w;
      const text = col.key === 'name' ? r.name : String(r[col.key]);
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.fillStyle = C.ink;
      const size = rowH >= 60 ? 36 : rowH >= 50 ? 31 : 26;
      ctx.font = display(700, size);
      if (col.align === 'left') {
        ctx.textAlign = 'left';
        ctx.fillText(fit(ctx, text, cw - 40), colX + 24, my);
      } else {
        ctx.textAlign = 'center';
        ctx.fillText(text, colX + cw / 2, my);
      }
      ctx.restore();
      colX += cw;
    }
  });
  return h;
}

/**
 * @param {{
 *   title: string, edition?: string, info?: string, footer?: string,
 *   rows: Array, podium?: Array<{name:string, artist:string, img:HTMLImageElement}|null>,
 *   demo?: boolean,
 * }} data
 * `rows` es la tabla completa ordenada; los tres primeros van al podio y la
 * tabla muestra desde el 4.º. `podium[i]` es el arte del comandante del puesto i+1.
 */
export async function renderStandingsImage({ title, edition, info, footer, rows, podium = [], demo }) {
  await Promise.all([
    document.fonts.load(display(800, 64)),
    document.fonts.load(display(700, 32)),
    document.fonts.load('400 22px "Barlow"'),
    document.fonts.load('italic 400 15px "Barlow"'),
  ]);

  const top = rows.slice(0, Math.min(3, rows.length));
  const rest = rows.slice(top.length);

  // Medidas verticales
  const titleY = FRAME + 40;
  const titleH = edition ? 210 : 150;
  const podiumTop = titleY + titleH + (info ? 118 : 76);
  const podiumH = top.length ? 500 : 0;
  const tableTop = podiumTop + podiumH + (top.length ? 64 : 0);
  const headH = 86;
  let rowH = 62;
  const footH = (footer ? 130 : 30) + 70;
  // Con pocas filas, se estiran un poco para llenar el formato; con muchas, se compactan.
  const room = MIN_H - tableTop - headH - footH - FRAME;
  if (rest.length) rowH = Math.max(46, Math.min(76, Math.floor(room / rest.length)));
  if (rest.length > 18) rowH = 48;
  const tableH = rest.length ? headH + rest.length * rowH : 0;
  const H = Math.max(MIN_H, tableTop + tableH + footH + FRAME);

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');

  background(ctx, H);
  frame(ctx, H);

  // Título
  const plateW = 800;
  plate(ctx, W / 2, titleY, plateW, titleH, 34);
  const pg = ctx.createLinearGradient(0, titleY, 0, titleY + titleH);
  pg.addColorStop(0, 'rgba(40, 18, 18, 0.92)');
  pg.addColorStop(1, 'rgba(14, 9, 11, 0.96)');
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.save();
  ctx.lineWidth = 8;
  ctx.strokeStyle = stoneGradient(ctx, W / 2 - plateW / 2, titleY, W / 2 + plateW / 2, titleY + titleH);
  ctx.stroke();
  ctx.restore();
  plate(ctx, W / 2, titleY + 10, plateW - 26, titleH - 20, 28);
  glowStroke(ctx, C.ember, 16, 1.5, 0.75);
  diamond(ctx, W / 2 - plateW / 2, titleY + titleH / 2, 14, '#ff5a3c');
  diamond(ctx, W / 2 + plateW / 2, titleY + titleH / 2, 14, '#ff5a3c');
  diamond(ctx, W / 2, titleY, 12, '#ff7a55');
  diamond(ctx, W / 2, titleY + titleH, 12, '#ff7a55');
  if (edition) {
    engraved(ctx, title.toUpperCase(), W / 2, titleY + 72, 78, { max: plateW - 120 });
    engraved(ctx, edition.toUpperCase(), W / 2, titleY + 150, 58, { max: plateW - 160 });
  } else {
    engraved(ctx, title.toUpperCase(), W / 2, titleY + titleH / 2 + 4, 84, { max: plateW - 120 });
  }
  if (info) {
    ctx.save();
    ctx.font = '400 22px "Barlow", sans-serif';
    ctx.fillStyle = C.inkSoft;
    ctx.textAlign = 'center';
    ctx.fillText(fit(ctx, info, W - INNER * 2), W / 2, titleY + titleH + 42);
    ctx.restore();
  }

  // Podio: 2.º izquierda, 1.º al centro (más alto), 3.º derecha.
  if (top.length) {
    const cw1 = 300;
    const cw = 266;
    const gap = 26;
    const base = podiumTop + podiumH;
    const cx1 = W / 2 - cw1 / 2;
    const slots = [
      { place: 1, x: cx1, y: podiumTop, w: cw1, h: podiumH },
      { place: 2, x: cx1 - gap - cw, y: podiumTop + 52, w: cw, h: podiumH - 52 },
      { place: 3, x: cx1 + cw1 + gap, y: podiumTop + 52, w: cw, h: podiumH - 52 },
    ];
    for (const s of slots) {
      const row = top[s.place - 1];
      if (!row) continue;
      // El color del marco sigue el puesto real (un empate en 1.º da dos oros).
      const tier = Math.min(3, row.rank);
      podiumCard(ctx, { ...s, place: tier, row, art: podium[s.place - 1] });
    }
    void base;
  }

  // Tabla desde el 4.º
  if (rest.length) table(ctx, rest, INNER, tableTop, W - INNER * 2, rowH, headH);

  // Pie
  const footY = tableTop + tableH + 56;
  if (footer) {
    const fw = 640;
    plate(ctx, W / 2, footY, fw, 104, 28);
    ctx.fillStyle = 'rgba(20, 10, 12, 0.94)';
    ctx.fill();
    ctx.save();
    ctx.lineWidth = 7;
    ctx.strokeStyle = stoneGradient(ctx, W / 2 - fw / 2, footY, W / 2 + fw / 2, footY + 104);
    ctx.stroke();
    ctx.restore();
    plate(ctx, W / 2, footY + 9, fw - 22, 86, 24);
    glowStroke(ctx, C.ember, 14, 1.5, 0.7);
    engraved(ctx, footer.toUpperCase(), W / 2, footY + 54, 46, { max: fw - 110 });
  }
  if (demo) {
    ctx.save();
    ctx.font = '400 20px "Barlow", sans-serif';
    ctx.fillStyle = '#f5c542';
    ctx.textAlign = 'right';
    ctx.fillText('Datos de ejemplo', W - INNER, H - FRAME - 26);
    ctx.restore();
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
