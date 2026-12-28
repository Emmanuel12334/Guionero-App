/* Guionero · pinceles artísticos de Paint (2026-12-27).
 *
 * Diez pinceles con textura propia: carboncillo, grafito, tinta, caligrafía, acuarela, óleo, pincel seco,
 * aerosol, crayón y salpicadura. Pintan sobre la capa activa como los pinceles de siempre, así que deshacer,
 * capas, exportar y mandar a Node funcionan igual.
 *
 * Uso: begin(ctx, { tool, color, size }, punto) → move(ctx, punto)… → end(ctx).
 * Un punto es { x, y, pressure, time }. El trazo se suaviza con curvas entre los puntos medios.
 */
(() => {
  'use strict';
  const LIST = [
    { tool: 'charcoal', label: 'Carboncillo', size: 26, tip: 'stick' },
    { tool: 'graphite', label: 'Grafito', size: 9, tip: 'pencil' },
    { tool: 'ink', label: 'Tinta', size: 16, tip: 'brush' },
    { tool: 'calligraphy', label: 'Caligrafía', size: 24, tip: 'nib' },
    { tool: 'watercolor', label: 'Acuarela', size: 46, tip: 'mop' },
    { tool: 'oil', label: 'Óleo', size: 36, tip: 'flat' },
    { tool: 'drybrush', label: 'Pincel seco', size: 40, tip: 'fan' },
    { tool: 'spray', label: 'Aerosol', size: 34, tip: 'can' },
    { tool: 'crayon', label: 'Crayón', size: 22, tip: 'crayon' },
    { tool: 'splatter', label: 'Salpicadura', size: 18, tip: 'drops' }
  ];
  const TOOLS = new Set(LIST.map(b => b.tool));

  /* ---------- utilidades ---------- */
  function random(seed) { // mulberry32
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function rgb(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex)) || [0, '20', '21', '24'];
    return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  }
  // t > 0 aclara y t < 0 oscurece.
  const shade = ([r, g, b], t) => { const to = t > 0 ? 255 : 0, k = Math.abs(t); return `rgb(${Math.round(lerp(r, to, k))},${Math.round(lerp(g, to, k))},${Math.round(lerp(b, to, k))})`; };
  const gauss = rnd => (rnd() + rnd() + rnd() - 1.5) / 1.5;

  /* ---------- grano del papel: siempre en el mismo sitio del lienzo ---------- */
  const TILE = 256, grains = {};
  function height(radius, count, rnd) { // miles de granitos redondos repartidos al azar, sin costura
    const out = new Float32Array(TILE * TILE), R = Math.ceil(radius * 1.5);
    for (let k = 0; k < count; k++) {
      const cx = rnd() * TILE, cy = rnd() * TILE, r = radius * (.55 + rnd() * .95), sign = rnd() < .5 ? -1 : 1, x0 = Math.floor(cx), y0 = Math.floor(cy);
      for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
        const d = Math.hypot(x0 + x - cx, y0 + y - cy) / r;
        if (d < 1) out[((y0 + y) & (TILE - 1)) * TILE + ((x0 + x) & (TILE - 1))] += sign * (1 - d * d);
      }
    }
    let sum = 0; for (const v of out) sum += v * v;
    const sd = Math.sqrt(sum / out.length) || 1;
    for (let i = 0; i < out.length; i++) out[i] /= sd;
    return out;
  }
  function grain(name) {
    if (grains[name]) return grains[name];
    // [tamaño del grano, cuántos, peso]…, nivel (más alto, más papel cubierto), contraste
    const spec = { charcoal: [[[1.7, 30000, .62], [3.4, 7000, .45], [15, 420, .3]], .52, .6], graphite: [[[1.5, 34000, .8], [3, 8000, .35]], .62, .6], crayon: [[[2.1, 20000, .5], [4.4, 4600, .72], [13, 460, .2]], 1.12, 1.45] }[name];
    const rnd = random(name.length * 7919 + 17), acc = new Float32Array(TILE * TILE);
    for (const [radius, count, weight] of spec[0]) { const n = height(radius, count, rnd); for (let i = 0; i < acc.length; i++) acc[i] += n[i] * weight; }
    const c = canvas(TILE, TILE), g = c.getContext('2d'), img = g.createImageData(TILE, TILE);
    for (let i = 0; i < acc.length; i++) img.data[i * 4 + 3] = clamp(acc[i] * spec[2] + spec[1], 0, 1) * 255;
    g.putImageData(img, 0, 0);
    return (grains[name] = c);
  }
  const tips = new Map();
  function tip(kind, color) { // punta redonda de borde irregular, ya con su color
    const key = kind + color;
    if (tips.has(key)) return tips.get(key);
    if (tips.size > 24) tips.clear();
    const S = 128, c = canvas(S, S), g = c.getContext('2d'), rnd = random(91);
    g.translate(S / 2, S / 2); g.fillStyle = color;
    const layers = kind === 'soft' ? 9 : 4;
    for (let k = 0; k < layers; k++) {
      const r = kind === 'soft' ? S * (.17 + .3 * k / layers) : S * (.41 + .02 * k);
      g.globalAlpha = kind === 'soft' ? .2 : .55; g.beginPath();
      for (let i = 0; i <= 26; i++) { const a = i / 26 * TAU, rr = r * (.9 + rnd() * .16); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath(); g.fill();
    }
    tips.set(key, c);
    return c;
  }
  let scratch = null;
  function grainStamp(ctx, S, x, y, r, alpha, kind, grainName) {
    const d = Math.ceil(r * 2) + 2, ox = Math.floor(x - d / 2), oy = Math.floor(y - d / 2);
    if (!scratch || scratch.width < d) scratch = canvas(Math.max(160, d), Math.max(160, d));
    const g = scratch.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, d, d);
    g.translate(d / 2, d / 2); g.rotate(S.rnd() * TAU); g.drawImage(tip(kind, S.color), -r, -r, r * 2, r * 2);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in';
    g.translate(-ox, -oy); g.fillStyle = S.pattern || (S.pattern = g.createPattern(grain(grainName), 'repeat')); g.fillRect(ox, oy, d, d);
    ctx.globalAlpha = alpha; ctx.drawImage(scratch, 0, 0, d, d, ox, oy, d, d);
  }
  function blob(ctx, x, y, r, rnd, rough = .22, sides = 14) {
    ctx.beginPath();
    const pts = Array.from({ length: sides }, (_, i) => { const a = i / sides * TAU, rr = r * (1 - rough / 2 + rnd() * rough); return [x + Math.cos(a) * rr, y + Math.sin(a) * rr]; });
    for (let i = 0; i < sides; i++) { const p = pts[i], q = pts[(i + 1) % sides], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (!i) { const z = pts[sides - 1]; ctx.moveTo((z[0] + p[0]) / 2, (z[1] + p[1]) / 2); } ctx.quadraticCurveTo(p[0], p[1], mx, my); }
    ctx.closePath();
  }

  /* ---------- cada pincel ----------
     every: cada cuánta distancia pinta (en veces su ancho). stamp: pinta en un punto. line: pinta un tramo. */
  function makeBristles(S, count, spread) {
    S.bristles = Array.from({ length: count }, (_, i) => ({
      off: count > 1 ? (i / (count - 1) - .5) * spread + gauss(S.rnd) * .02 : 0, w: .5 + S.rnd() * .9, tone: gauss(S.rnd), ink: S.rnd(), gate: S.rnd() * 40, last: null
    }));
  }
  function bristleLines(ctx, S, a, b, w, draw) {
    // El pincel gira poco a poco hacia donde va el trazo, como uno de verdad.
    const nx = Math.cos(S.turn + Math.PI / 2), ny = Math.sin(S.turn + Math.PI / 2);
    for (const h of S.bristles) {
      const q = { x: b.x + nx * h.off * w, y: b.y + ny * h.off * w };
      const p = h.last || { x: a.x + nx * h.off * w, y: a.y + ny * h.off * w };
      draw(h, p, q); h.last = q;
    }
  }
  const segment = (ctx, p, q) => { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x + .01, q.y + .01); ctx.stroke(); };
  const BRUSHES = {
    charcoal: { every: .13, stamp(ctx, S, p, w) {
      const r = w * (.62 + S.rnd() * .16);
      grainStamp(ctx, S, p.x + gauss(S.rnd) * w * .1, p.y + gauss(S.rnd) * w * .1, r, .42, 'soft', 'charcoal');
      if (S.rnd() < .22) { ctx.globalAlpha = .25 + S.rnd() * .3; ctx.fillStyle = S.color; const a = S.rnd() * TAU, d = w * (.5 + S.rnd() * .35), s = .6 + S.rnd() * 1.4; ctx.fillRect(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, s, s); } // polvillo
    } },
    graphite: { every: .28, stamp(ctx, S, p, w) { grainStamp(ctx, S, p.x + gauss(S.rnd) * w * .06, p.y + gauss(S.rnd) * w * .06, Math.max(1.2, w * .5), .55, 'hard', 'graphite'); } },
    crayon: { every: .16, stamp(ctx, S, p, w) { grainStamp(ctx, S, p.x + gauss(S.rnd) * w * .05, p.y + gauss(S.rnd) * w * .05, w * (.54 + S.rnd() * .06), .5, 'hard', 'crayon'); } },
    ink: { step: .12, line(ctx, S, a, b, w) {
      // Despacio deja más tinta; rápido, menos. Empieza en punta.
      const target = S.stylus ? 1.25 : clamp(1.3 - S.speed / 3.2, .22, 1.3), start = Math.sin(clamp((S.dist + w * .12) / (w * 2.6), .05, 1) * Math.PI / 2);
      S.flow = lerp(S.flow ?? target, target, .09);
      ctx.globalAlpha = 1; ctx.strokeStyle = S.color; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(.7, w * S.flow * start); segment(ctx, a, b);
    } },
    calligraphy: { step: .1, line(ctx, S, a, b, w) {
      const ang = -Math.PI / 4, hx = Math.cos(ang) * w / 2, hy = Math.sin(ang) * w / 2;
      ctx.globalAlpha = 1; ctx.fillStyle = ctx.strokeStyle = S.color; ctx.lineWidth = Math.max(.8, w * .09); ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(a.x - hx, a.y - hy); ctx.lineTo(a.x + hx, a.y + hy); ctx.lineTo(b.x + hx, b.y + hy); ctx.lineTo(b.x - hx, b.y - hy); ctx.closePath(); ctx.fill(); ctx.stroke();
    } },
    watercolor: { every: .05, stamp(ctx, S, p, w) {
      // Manchas casi transparentes y muy juntas: donde coinciden sus orillas, el pigmento se junta y oscurece el borde.
      const t = S.dist / w, r = w * (.47 + .035 * Math.sin(t * 2.3 + S.phase) + .025 * Math.sin(t * 5.1)), wet = .5 + .5 * Math.sin(t * .8 + S.phase * 2);
      if (!S.shape) S.shape = Array.from({ length: 16 }, () => .96 + S.rnd() * .08);
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) { const a = i / 32 * TAU, k = i / 2, rr = r * lerp(S.shape[Math.floor(k) % 16], S.shape[Math.ceil(k) % 16], k % 1); ctx[i ? 'lineTo' : 'moveTo'](p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr); }
      ctx.closePath();
      ctx.fillStyle = S.color; ctx.globalAlpha = .024 + wet * .014; ctx.fill();
      ctx.strokeStyle = S.edge || (S.edge = shade(S.rgb, -.12)); ctx.globalAlpha = .032; ctx.lineWidth = Math.max(1, w * .05); ctx.stroke();
      if (S.rnd() < .05) { const a = S.rnd() * TAU, d = w * .3 * S.rnd(); ctx.fillStyle = shade(S.rgb, -.08); ctx.globalAlpha = .07; blob(ctx, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, w * (.1 + S.rnd() * .16), S.rnd, .6); ctx.fill(); }
    } },
    oil: { step: .07, begin(S) { makeBristles(S, 26, .9); }, line(ctx, S, a, b, w) {
      ctx.lineCap = 'round'; ctx.globalAlpha = .95;
      bristleLines(ctx, S, a, b, w, (h, p, q) => { ctx.strokeStyle = h.color || (h.color = shade(S.rgb, h.tone * .3 + (S.dark ? .1 : 0))); ctx.lineWidth = Math.max(1, w * .07 * h.w); segment(ctx, p, q); });
    } },
    drybrush: { step: .07, begin(S) { makeBristles(S, 34, 1); }, line(ctx, S, a, b, w) {
      // Cada cerda se va quedando sin pintura y salta sobre el papel.
      ctx.lineCap = 'butt'; ctx.strokeStyle = S.color;
      const dry = clamp(S.dist / (w * 16), 0, 1);
      bristleLines(ctx, S, a, b, w, (h, p, q) => {
        const skip = .5 + .5 * Math.sin(S.dist / (w * (.18 + h.w * .35)) + h.gate);
        if (h.ink < .16 + dry * .42 || skip < .12 + dry * .4 * (1 - h.ink)) return;
        ctx.globalAlpha = .5 + h.ink * .45; ctx.lineWidth = Math.max(.7, w * .026 * h.w); segment(ctx, p, q);
      });
    } },
    spray: { every: .14, stamp(ctx, S, p, w) {
      ctx.fillStyle = S.color;
      const n = Math.round(clamp(w * 1.15, 12, 70));
      for (let i = 0; i < n; i++) {
        const a = S.rnd() * TAU, d = w * 1.25 * Math.pow(S.rnd(), 1.15) * (.35 + .65 * S.rnd()), s = .5 + S.rnd() * S.rnd() * Math.max(1.6, w * .05);
        ctx.globalAlpha = .25 + S.rnd() * .5; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, s, 0, TAU); ctx.fill();
      }
    } },
    splatter: { every: .1, stamp(ctx, S, p, w) {
      ctx.fillStyle = ctx.strokeStyle = S.color; ctx.globalAlpha = 1;
      const body = .34 + .16 * Math.sin(S.dist / w * .8 + S.phase) + .07 * Math.sin(S.dist / w * 2.7);
      blob(ctx, p.x, p.y, Math.max(.8, w * body), S.rnd, .14); ctx.fill();
      if (S.rnd() < .3) {
        const a = S.rnd() * TAU, d = w * (.7 + 2.3 * S.rnd() * S.rnd()), r = Math.max(.6, w * (.03 + .2 * Math.pow(S.rnd(), 3))), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
        const far = clamp(d / (w * 2), 0, 1); // cuanto más lejos cae, más alargada
        ctx.beginPath(); ctx.ellipse(x, y, r * (1 + far * .9), r * (1 - far * .3), a, 0, TAU); ctx.fill();
      }
    } }
  };

  /* ---------- trazo ---------- */
  let S = null;
  const point = p => ({ x: p.x, y: p.y, pressure: p.pressure > 0 ? p.pressure : 1, time: Number(p.time) || 0 });
  const width = p => S.size * (S.stylus ? clamp(p.pressure * 1.25, .15, 1.25) : 1);

  function advance(ctx, to) {
    const brush = BRUSHES[S.tool], from = S.last, d = Math.hypot(to.x - from.x, to.y - from.y);
    if (!d) return;
    if (d > .4) { const ang = Math.atan2(to.y - from.y, to.x - from.x); let diff = ang - S.turn; diff = Math.atan2(Math.sin(diff), Math.cos(diff)); S.turn = S.turned ? S.turn + diff * clamp(d / (S.size * .35), 0, 1) : ang; S.turned = true; }
    if (brush.line) { S.dist += d; brush.line(ctx, S, from, to, width(to)); S.last = to; return; }
    const gap = Math.max(.9, S.size * brush.every);
    let at = S.carry;
    for (; at <= d; at += gap) { const t = at / d, p = { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t), pressure: lerp(from.pressure, to.pressure, t) }; S.dist += gap; brush.stamp(ctx, S, p, width(p)); }
    S.carry = at - d; S.last = to;
  }
  function curve(ctx, a, c, b) {
    const len = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y), n = clamp(Math.ceil(len / Math.max(1.5, S.size * (BRUSHES[S.tool].step || .1))), 1, 400);
    for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; advance(ctx, { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y, pressure: u * u * a.pressure + 2 * u * t * c.pressure + t * t * b.pressure, time: 0 }); }
  }
  function begin(ctx, options, at) {
    if (!TOOLS.has(options?.tool)) return false;
    const p = point(at), color = rgb(options.color);
    S = { tool: options.tool, color: shade(color, 0), rgb: color, dark: color[0] + color[1] + color[2] < 180, size: clamp(Number(options.size) || 5, 1, 200), stylus: !!options.stylus,
      rnd: random(options.seed ?? Math.floor(Math.random() * 4294967296)), last: p, prev: p, mid: p, first: p, dist: 0, carry: 0, turn: 0, turned: false, speed: .8, moved: false };
    S.phase = S.rnd() * TAU;
    BRUSHES[S.tool].begin?.(S);
    return true;
  }
  function move(ctx, at) {
    if (!S) return;
    const p = point(at), d = Math.hypot(p.x - S.prev.x, p.y - S.prev.y);
    if (d < .6) return;
    // Velocidad en anchos de pincel cada 16 ms: igual con la hoja cerca o lejos.
    const dt = p.time && S.prev.time ? clamp(p.time - S.prev.time, 1, 80) : 16;
    S.speed = lerp(S.speed, d / S.size / dt * 16, .35);
    const mid = { x: (S.prev.x + p.x) / 2, y: (S.prev.y + p.y) / 2, pressure: (S.prev.pressure + p.pressure) / 2, time: 0 };
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.setLineDash([]);
    curve(ctx, S.mid, S.prev, mid);
    ctx.restore();
    S.mid = mid; S.prev = p; S.moved = true;
  }
  function end(ctx) {
    if (!S) return;
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.setLineDash([]);
    if (S.moved) {
      curve(ctx, S.mid, S.prev, S.prev);
      if (S.tool === 'ink' && S.speed > .25) { // al soltar rápido, la tinta termina en punta
        const p = S.prev, w = width(p) * (S.flow || 1), len = w * 2.4 * clamp(S.speed, .4, 1.2), n = 14;
        ctx.strokeStyle = S.color; ctx.lineCap = 'round'; ctx.globalAlpha = 1;
        for (let i = 0; i < n; i++) { ctx.lineWidth = Math.max(.6, w * Math.cos((i + 1) / n * Math.PI / 2)); segment(ctx, { x: p.x + Math.cos(S.turn) * len * i / n, y: p.y + Math.sin(S.turn) * len * i / n }, { x: p.x + Math.cos(S.turn) * len * (i + 1) / n, y: p.y + Math.sin(S.turn) * len * (i + 1) / n }); }
      }
    }
    else { // un toque sin mover deja un punto
      const brush = BRUSHES[S.tool], p = S.first, w = width(p);
      if (brush.line) { S.dist = w * 2; brush.line(ctx, S, { ...p, x: p.x - w * .22 }, { ...p, x: p.x + w * .22 }, w); } else for (let i = 0; i < (S.tool === 'watercolor' ? 10 : 4); i++) brush.stamp(ctx, S, p, w);
    }
    ctx.restore(); S = null;
  }
  // La hoja creció hacia arriba o a la izquierda en medio del trazo: los puntos guardados se corren con ella.
  function shift(dx, dy) {
    if (!S) return;
    for (const key of ['last', 'prev', 'mid', 'first']) if (S[key]) S[key] = { ...S[key], x: S[key].x + dx, y: S[key].y + dy };
  }
  // Muestra pequeña para el menú de pinceles.
  function sample(ctx, tool, color, x, y, w, h, size) {
    begin(ctx, { tool, color, size, seed: 7 }, { x, y: y + h * .5, time: 1 });
    for (let i = 1; i <= 26; i++) { const t = i / 26; move(ctx, { x: x + w * t, y: y + h * (.5 - Math.sin(t * TAU) * .32), time: 1 + i * 16 }); }
    end(ctx);
  }

  // El grano se calcula una sola vez; prepararlo al elegir el pincel evita un tirón en el primer trazo.
  const warm = tool => { if (tool === 'charcoal' || tool === 'graphite' || tool === 'crayon') grain(tool); };

  window.GuioneroBrushes = Object.freeze({ list: LIST.map(b => Object.freeze({ ...b })), has: tool => TOOLS.has(tool), begin, move, end, sample, warm, cancel: () => { S = null; }, active: () => !!S, shift });
})();
