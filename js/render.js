/* Glowfin drawing: seabed, plankton sprites and eels. */
(function () {
  'use strict';
  const { TAU, WORLD_R, clamp, taper, dissolveAt } = Sim;

  // bands: body colours repeated from the head down; spot: glowing spots; fin: membrane.
  const SKINS = [
    { name: 'Lagoon', bands: ['#19b7a4', '#19b7a4', '#19b7a4', '#0f8f94'], spot: '#d4fff0', fin: '#4ff0d8' },
    { name: 'Ember', bands: ['#f0603a', '#f0603a', '#f08a3a', '#f0603a'], spot: '#ffe9a8', fin: '#ffa55c' },
    { name: 'Orchid', bands: ['#a45be0', '#a45be0', '#c97bea', '#7d45c4'], spot: '#ffd9fb', fin: '#dc9bff' },
    { name: 'Lemon moray', bands: ['#ecc437', '#ecc437', '#54441c'], spot: '#fffbd1', fin: '#ffe574' },
    { name: 'Banded krait', bands: ['#e7eef0', '#e7eef0', '#27354a', '#27354a'], spot: '#8fe3ff', fin: '#b9d6e8' },
    { name: 'Reef', bands: ['#2f7bea', '#2f7bea', '#2f7bea', '#ff9b45'], spot: '#dff1ff', fin: '#6fb0ff' },
    { name: 'Rosefin', bands: ['#ee5d8f', '#ee5d8f', '#f7a0b8'], spot: '#fff0d6', fin: '#ff9fc0' },
    { name: 'Kelp', bands: ['#5fa83a', '#5fa83a', '#7fc24a', '#3d7f3c'], spot: '#f1ffb0', fin: '#a7e86a' },
    { name: 'Midnight', bands: ['#33418c', '#33418c', '#2a3270', '#33418c'], spot: '#ff8fd8', fin: '#7487f0' },
    { name: 'Sunset', bands: ['#f2a03d', '#ef7550', '#dc4f74', '#a5479a', '#dc4f74', '#ef7550'], spot: '#fff3cf', fin: '#ffb27a' }
  ];
  const HUES = ['#5cf2d6', '#ffd36b', '#ff8a6b', '#8fd0ff', '#d9a0ff', '#a8f07a', '#ff9ec7', '#fff1b8', '#7fb2ff', '#ffb35c'];

  function sheet(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // Soft bloom plus a small organism shape in one of four forms.
  function planktonSprite(col, form) {
    const S = 96, c = sheet(S, S), g = c.getContext('2d'), m = S / 2;
    g.translate(m, m);
    const b = g.createRadialGradient(0, 0, 2, 0, 0, m);
    b.addColorStop(0, col + 'b0'); b.addColorStop(0.35, col + '48'); b.addColorStop(1, col + '00');
    g.fillStyle = b; g.fillRect(-m, -m, S, S);
    g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = 4;
    if (form === 0) { g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 5, 0, TAU); g.fill(); }
    else if (form === 1) { g.beginPath(); g.ellipse(0, 0, 15, 8, 0, 0, TAU); g.fill(); }
    else if (form === 2) for (let i = 0; i < 3; i++) { const a = i * TAU / 3; g.beginPath(); g.ellipse(Math.cos(a) * 7, Math.sin(a) * 7, 9, 6, a, 0, TAU); g.fill(); }
    else { for (let i = 0; i < 6; i++) { const a = i * TAU / 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); g.stroke(); } g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill(); }
    g.fillStyle = '#ffffffd0'; g.beginPath(); g.arc(0, 0, 3.6, 0, TAU); g.fill();
    return c;
  }
  function glowSprite(col) {
    const c = sheet(64, 64), g = c.getContext('2d'), b = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    b.addColorStop(0, '#fff'); b.addColorStop(0.22, col); b.addColorStop(0.4, col + '70'); b.addColorStop(1, col + '00');
    g.fillStyle = b; g.fillRect(0, 0, 64, 64); return c;
  }

  // Seamless seabed: a chart-like relief with contour lines.
  function seabed() {
    const S = 1024, c = sheet(S, S), g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data, k = TAU / S;
    for (let y = 0, p = 0; y < S; y++) for (let x = 0; x < S; x++, p += 4) {
      const X = x * k, Y = y * k;
      const h = Math.sin(X + 1.3 * Math.sin(Y)) + 0.8 * Math.sin(2 * Y + 1.1 * Math.sin(X + 2)) + 0.5 * Math.sin(3 * X - 2 * Y + 1) + 0.28 * Math.sin(5 * Y + 4 * X + Math.sin(3 * X));
      const v = h * 2.1, e = Math.abs(v - Math.round(v));
      const line = clamp(1 - e / 0.055, 0, 1) * 15, base = (h + 2.5) / 5;
      d[p] = 5 + base * 6 + line * 0.5; d[p + 1] = 22 + base * 17 + line; d[p + 2] = 34 + base * 21 + line * 1.1; d[p + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }

  // Body colours at LEVELS brightnesses: subdued when cruising, near white-hot when dashing.
  const LEVELS = 10;
  function tones(s) {
    return Array.from({ length: LEVELS }, (_, l) => {
      const q = l / (LEVELS - 1), lit = c => q < 0.35 ? mix(mix(c, '#0a1d2b', 0.36), c, q / 0.35) : mix(c, s.spot, (q - 0.35) * 0.8);
      return s.bands.map(b => [0, 1].map(alt => {
        const c = mix(lit(b), '#06131f', alt * 0.09);
        return [mix(c, '#06131f', 0.18 * (1 - q)), c, mix(c, '#ffffff', 0.09 + q * 0.12), mix(c, '#ffffff', 0.17 + q * 0.38)];
      }));
    });
  }

  const A = {
    skins: SKINS.map(s => ({ ...s, membrane: mix(s.fin, '#0a2433', 0.66), tones: tones(s), food: [0, 1, 2, 3].map(f => planktonSprite(s.fin, f)), glow: glowSprite(s.fin), dot: glowSprite(s.spot) })),
    food: HUES.map(h => [0, 1, 2, 3].map(f => planktonSprite(h, f))),
    glows: HUES.map(glowSprite), bed: seabed()
  };
  const flakes = Array.from({ length: 110 }, () => {
    const q = Math.pow(Math.random(), 2.5);
    return { x: Math.random(), y: Math.random(), z: 0.3 + q * 0.5, s: 2 + q * 24, c: (Math.random() * HUES.length) | 0 };
  });

  const N = 4096, X = new Float32Array(N), Y = new Float32Array(N), W = new Float32Array(N), P = { x: 0, y: 0 };

  const NX = new Float32Array(N), NY = new Float32Array(N);
  // Fill samples a..b (tail side to head side) as a strip k body-widths wide.
  function strip(g, a, b, k, wave) {
    const w = i => W[i] * (wave === undefined ? k : k + 0.1 * Math.sin(i * 0.45 - wave));
    g.beginPath(); g.moveTo(X[a] + NX[a] * w(a), Y[a] + NY[a] * w(a));
    for (let i = a - 1; i >= b; i--) g.lineTo(X[i] + NX[i] * w(i), Y[i] + NY[i] * w(i));
    for (let i = b; i <= a; i++) g.lineTo(X[i] - NX[i] * w(i), Y[i] - NY[i] * w(i));
    g.fill();
  }
  function mix(c, d, t) {
    const f = i => Math.round(parseInt(c.substr(i, 2), 16) * (1 - t) + parseInt(d.substr(i, 2), 16) * t).toString(16).padStart(2, '0');
    return '#' + f(1) + f(3) + f(5);
  }

  // view: {x0,y0,x1,y1} world rectangle, or null to draw everything.
  function eel(g, e, time, view, alpha) {
    const sk = A.skins[e.skin], r = e.r, step = Math.max(5, r * 0.36), gone = e.dead ? time - e.diedAt : -1, n = Math.min(N - 1, Math.floor(e.len / step));
    for (let i = 0; i <= n; i++) {
      const d = i * step; e.at(d, P); X[i] = P.x; Y[i] = P.y;
      let fat = 1;
      for (const b of e.bulges) { const q = (d - b) / (r * 1.5); if (q > -2.5 && q < 2.5) fat += 0.13 * Math.exp(-q * q) * Math.min(1, b / (r * 3)) * (1 - b / 900); }
      W[i] = r * taper(d, e.len) * fat;
    }
    for (let i = 0; i <= n; i++) {
      const u = Math.max(0, i - 1), v = Math.min(n, i + 1), dx = X[v] - X[u], dy = Y[v] - Y[u], q = Math.hypot(dx, dy) || 1;
      NX[i] = -dy / q; NY[i] = dx / q;
    }
    const pad = r * 4;
    const seen = i => !view || (X[i] > view.x0 - pad && X[i] < view.x1 + pad && Y[i] > view.y0 - pad && Y[i] < view.y1 + pad);
    g.globalAlpha = alpha; g.lineJoin = 'round';

    if (e.glow > 0.03) {
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.strokeStyle = sk.fin;
      for (const [w, a] of [[7, 0.03], [6.2, 0.035], [5.4, 0.04], [4.6, 0.05], [3.9, 0.06], [3.2, 0.08], [2.6, 0.1]]) {
        g.globalAlpha = alpha * e.glow * a * (0.7 + 0.3 * Math.sin(time * 11)) * (e.dead ? Math.max(0, 1 - gone * 3) : 1); g.lineWidth = r * w;
        g.beginPath(); let pen = false;
        for (let i = 0; i <= n; i++) { if (!seen(i)) { pen = false; continue; } if (pen) g.lineTo(X[i], Y[i]); else { g.moveTo(X[i], Y[i]); pen = true; } }
        g.stroke();
      }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha;
    }

    // Tail fin
    if (n > 4 && seen(n) && gone < dissolveAt(1)) {
      const a = Math.atan2(Y[n] - Y[n - 3], X[n] - X[n - 3]) + Math.sin(time * 5 + e.id) * 0.25;
      g.save(); g.translate(X[n], Y[n]); g.rotate(a); g.fillStyle = sk.fin; g.globalAlpha = alpha * 0.6;
      g.beginPath(); g.moveTo(-r * 0.4, 0); g.quadraticCurveTo(r * 0.7, -r * 0.9, r * 1.7, -r * 0.55); g.quadraticCurveTo(r * 1.1, 0, r * 1.7, r * 0.55); g.quadraticCurveTo(r * 0.7, r * 0.9, -r * 0.4, 0); g.fill();
      g.restore(); g.globalAlpha = alpha;
    }

    // Tail to head in short chunks, so coils overlap with a visible edge.
    for (let b = Math.ceil(n / 2) * 2 - 2; b >= 0; b -= 2) {
      const a = Math.min(n, b + 2);
      if (!seen(a) && !seen(b)) continue;
      const hot = e.glow * (0.72 + 0.28 * Math.sin(time * 13 - b * 0.22)), lv = Math.round(clamp(hot, 0, 1) * (LEVELS - 1));
      const tone = sk.tones[lv][(b >> 2) % sk.bands.length][(b >> 1) & 1];
      const back = Math.min(n, a + 1), over = Math.min(n, a + 2);
      if (e.dead) {
        const q = clamp((gone - dissolveAt(b / n)) / 0.6, 0, 1);
        if (q >= 1) continue;
        if (q > 0) {      // this piece has come loose: a soft bead that drifts, shrinks and glows out
          const h = Math.abs(Math.sin(b * 12.9 + e.id) * 43758.5) % 1, m = q * q * (3 - 2 * q), far = r * 1.5 * m, w = W[b] * (1 - m * 0.8);
          const x = X[a] + Math.cos(h * TAU) * far, y = Y[a] + Math.sin(h * TAU) * far;
          for (let j = 0; j < 4; j++) { g.globalAlpha = alpha * (1 - m); g.fillStyle = tone[j]; g.beginPath(); g.arc(x, y, w * [0.96, 0.8, 0.52, 0.27][j], 0, TAU); g.fill(); }
          g.globalAlpha = alpha * Math.sin(Math.PI * q) * 0.45; g.drawImage(sk.glow, x - w * 1.8, y - w * 1.8, w * 3.6, w * 3.6);
          g.globalAlpha = alpha; continue;
        }
      }
      // Opaque layers reaching back over the previous piece, so no seams show.
      g.fillStyle = sk.membrane; strip(g, back, b, 1.26, time * 7);
      g.fillStyle = '#04141f'; strip(g, back, b, 1.06);
      for (let j = 0; j < 4; j++) { g.fillStyle = tone[j]; strip(g, over, b, [0.96, 0.8, 0.52, 0.27][j]); }
    }
    // Light organs along the spine; a pulse runs down them while dashing.
    for (let i = Math.floor((n - 1) / 6) * 6; i >= 6; i -= 6) {
      if (!seen(i) || (e.dead && gone > dissolveAt(i / n))) continue;
      const puls = 0.3 + 0.1 * Math.sin(time * 1.8 - i * 0.16) + e.glow * (0.35 + 0.6 * Math.max(0, Math.sin(time * 13 - i * 0.22)));
      const s = W[i] * (0.95 + 1.1 * puls * (0.3 + e.glow * 0.7));
      g.globalAlpha = alpha * Math.min(1, puls); g.drawImage(sk.dot, X[i] - s / 2, Y[i] - s / 2, s, s);
    }
    g.globalAlpha = alpha;
    const left = e.dead ? 1 - clamp(gone / 0.45, 0, 1) : 1;
    if (seen(0) && left > 0) head(g, e, sk, r * (0.4 + 0.6 * left), time, alpha * left);
    g.globalAlpha = 1;
  }

  function head(g, e, sk, r, time, alpha) {
    const face = sk.tones[Math.round(clamp(e.glow * (0.8 + 0.2 * Math.sin(time * 13)), 0, 1) * (LEVELS - 1))][0][0][1];
    const look = clamp(Sim.angDiff(e.ang, e.want), -1, 1), flap = Math.sin(time * (5 + e.glow * 12) + e.id) * 0.18 + e.glow * 0.5;
    g.save(); g.translate(e.x, e.y); g.rotate(e.ang);
    // Pectoral fins
    g.fillStyle = sk.fin;
    for (const s of [-1, 1]) {
      g.save(); g.translate(-r * 1.1, s * r * 0.7); g.scale(1, s); g.rotate(flap); g.globalAlpha = alpha * 0.75;
      g.beginPath(); g.moveTo(r * 0.45, 0); g.quadraticCurveTo(r * 0.1, r * 1.35, -r * 1.25, r * 1.3); g.quadraticCurveTo(-r * 0.75, r * 0.5, -r * 0.55, -r * 0.1); g.fill();
      g.restore();
    }
    g.globalAlpha = alpha;
    // Lure
    const lx = r * 2.35, ly = r * (look * 0.75 + Math.sin(time * 3 + e.id) * 0.18);
    g.strokeStyle = face; g.lineWidth = Math.max(1.5, r * 0.13); g.lineCap = 'round';
    g.beginPath(); g.moveTo(r * 0.4, 0); g.quadraticCurveTo(r * 1.7, -ly * 0.4, lx, ly); g.stroke();
    const ls = r * (1.5 + 0.2 * Math.sin(time * 4 + e.id) + e.glow * 0.5); g.drawImage(sk.dot, lx - ls / 2, ly - ls / 2, ls, ls);
    // Long wedge of a snout
    const q = r * (1 + 0.08 * e.gulp);
    const skull = k => { g.beginPath(); g.moveTo(-q * 0.95, -q * 0.93 * k); g.bezierCurveTo(-q * 0.1, -q * 1.22 * k, q * 1.0, -q * 0.85 * k, q * 1.32 * k, -q * 0.2 * k); g.quadraticCurveTo(q * 1.42 * k, 0, q * 1.32 * k, q * 0.2 * k); g.bezierCurveTo(q * 1.0, q * 0.85 * k, -q * 0.1, q * 1.22 * k, -q * 0.95, q * 0.93 * k); g.closePath(); };
    g.fillStyle = '#03101acc'; skull(1.07); g.fill();
    g.fillStyle = face; skull(0.97); g.fill();
    g.fillStyle = '#ffffff24'; g.beginPath(); g.ellipse(q * 0.1, 0, q * 0.95, q * 0.42, 0, 0, TAU); g.fill();
    g.fillStyle = '#03101a88'; for (const s of [-1, 1]) { g.beginPath(); g.arc(q * 1.12, s * q * 0.16, q * 0.06, 0, TAU); g.fill(); }
    // Dark glossy eyes with a glowing iris, set on the sides
    const blink = (time * 0.31 + e.id * 0.37) % 1 < 0.035 ? 0.15 : 1;
    for (const s of [-1, 1]) {
      g.save(); g.translate(q * 0.42, s * q * 0.7); g.rotate(s * 0.3); g.scale(1, blink);
      g.fillStyle = sk.spot; g.beginPath(); g.ellipse(0, 0, q * 0.36, q * 0.29, 0, 0, TAU); g.fill();
      g.fillStyle = '#07131f'; g.beginPath(); g.ellipse(q * 0.05, look * q * 0.07, q * 0.25, q * 0.22, 0, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(q * 0.13, -s * q * 0.05, q * 0.075, 0, TAU); g.fill();
      g.restore();
    }
    g.restore();
  }

  function scene(g, w, h, cam, world, parts) {
    const z = cam.zoom, t = world.time, hw = w / 2 / z, hh = h / 2 / z;
    const view = { x0: cam.x - hw, y0: cam.y - hh, x1: cam.x + hw, y1: cam.y + hh };
    const cam2 = () => g.setTransform(z, 0, 0, z, w / 2 - cam.x * z, h / 2 - cam.y * z);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    cam2();
    if (!A.pattern) A.pattern = g.createPattern(A.bed, 'repeat');
    g.fillStyle = A.pattern; g.fillRect(view.x0, view.y0, hw * 2, hh * 2);

    // Marine snow drifts slower than the seabed for depth
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter';
    const wrap = (v, m) => ((v % m) + m) % m - 40;
    for (const f of flakes) {
      const s = f.s * Math.max(w / 1600, h / 900), px = wrap(f.x * 9e3 - cam.x * z * f.z + t * 6, w + 80), py = wrap(f.y * 9e3 - cam.y * z * f.z + t * 9, h + 80);
      g.globalAlpha = 0.34 - f.s * 0.0085; g.drawImage(A.glows[f.c], px - s, py - s, s * 2, s * 2);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1; cam2();

    // The scalding rim
    const far = Math.hypot(cam.x, cam.y) + Math.hypot(hw, hh);
    if (far > WORLD_R - 260) {
      g.fillStyle = '#5a1020d0'; g.beginPath(); g.rect(view.x0, view.y0, hw * 2, hh * 2); g.arc(0, 0, WORLD_R, 0, TAU, true); g.fill();
      for (const [lw, c] of [[150, '#ff4a3014'], [70, '#ff5a3a28'], [22, '#ff7a4a66'], [7, '#ffd0a0']]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(0, 0, WORLD_R, 0, TAU); g.stroke(); }
    }

    g.globalCompositeOperation = 'lighter';
    const ease = q => 1 - Math.pow(1 - q, 3);
    const drawFood = (f, x, y, k) => {
      const age = clamp((t - f.born) / 0.6, 0, 1); if (age <= 0) return;
      const grow = ease(age);
      if (f.sx !== undefined) { const m = ease(clamp((t - f.born) / 0.9, 0, 1)); x = f.sx + (x - f.sx) * m; y = f.sy + (y - f.sy) * m; }
      const s = (9 + Math.min(52, Math.sqrt(f.v) * (f.loot ? 13 : 19))) * k * grow * (0.92 + 0.14 * Math.sin(t * 3 + f.seed));
      const set = f.hue < 0 ? A.skins[-1 - f.hue].food : A.food[f.hue], a = f.seed + t * 0.4 * (f.seed % 2 < 1 ? 1 : -1), c = Math.cos(a) * z, sn = Math.sin(a) * z;
      g.globalAlpha = age * (f.loot ? 0.62 : 1) * (0.78 + 0.22 * Math.sin(t * 2.4 + f.seed * 3));
      g.setTransform(c, sn, -sn, c, w / 2 + (x - cam.x) * z, h / 2 + (y - cam.y) * z);
      g.drawImage(set[(f.seed | 0) & 3], -s, -s, s * 2, s * 2);
    };
    for (const f of world.food) {
      if (f.x < view.x0 - 60 || f.x > view.x1 + 60 || f.y < view.y0 - 60 || f.y > view.y1 + 60) continue;
      drawFood(f, f.x + Math.sin(t * 0.9 + f.seed) * 5, f.y + Math.cos(t * 0.7 + f.seed * 2) * 5, 0.78);
    }
    for (const f of world.eating) {
      const e = f.by, k = f.t * f.t * (3 - 2 * f.t); if (e.dead) continue;
      drawFood(f, f.x + (e.x + Math.cos(e.ang) * e.r - f.x) * k, f.y + (e.y + Math.sin(e.ang) * e.r - f.y) * k, 0.78 * (1 - k * 0.75));
    }
    cam2();
    for (const q of world.darters) {
      if (q.x < view.x0 - 80 || q.x > view.x1 + 80 || q.y < view.y0 - 80 || q.y > view.y1 + 80) continue;
      g.save(); g.globalAlpha = 0.8; g.translate(q.x, q.y); g.drawImage(A.glows[q.hue], -46, -46, 92, 92);
      g.rotate(q.ang); g.globalAlpha = 1; g.fillStyle = HUES[q.hue]; const wag = Math.sin(t * 22 + q.seed) * 6;
      g.beginPath(); g.moveTo(17, 0); g.quadraticCurveTo(2, -12, -12, 0); g.lineTo(-23, wag - 7); g.lineTo(-20, wag + 7); g.lineTo(-12, 0); g.quadraticCurveTo(2, 12, 17, 0); g.fill(); g.restore();
    }
    g.globalCompositeOperation = 'source-over';

    const list = world.eels.slice().sort((a, b) => (a.isPlayer - b.isPlayer) || a.mass - b.mass);
    for (const e of world.fading) eel(g, e, t, view, 1);
    for (const e of list) eel(g, e, t, view, clamp(e.age * 2, 0, 1));

    g.globalCompositeOperation = 'lighter';
    for (const p of parts) {
      if (p.x < view.x0 || p.x > view.x1 || p.y < view.y0 || p.y > view.y1) continue;
      const s = p.s * (0.5 + p.life); g.globalAlpha = clamp(p.life, 0, 1) * 0.8; g.drawImage(p.img, p.x - s, p.y - s, s * 2, s * 2);
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;

    const fs = Math.max(13, h / 62) / z;
    g.font = `600 ${fs}px "Trebuchet MS", system-ui, sans-serif`; g.textAlign = 'center'; g.fillStyle = '#d5efef';
    for (const e of list) if (!e.isPlayer && e.name && e.x > view.x0 - 80 && e.x < view.x1 + 80 && e.y > view.y0 - 80 && e.y < view.y1 + 80) {
      g.globalAlpha = 0.7 * clamp(e.age, 0, 1); g.fillText(e.name, e.x, e.y + e.r * 2 + fs * 1.3);
    }
    g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
  }

  function sonar(g, S, world, me) {
    const m = S / 2, k = (m - 6) / WORLD_R; g.clearRect(0, 0, S, S);
    g.fillStyle = '#052430b0'; g.strokeStyle = '#4bb5b066'; g.lineWidth = 2;
    g.beginPath(); g.arc(m, m, m - 4, 0, TAU); g.fill(); g.stroke();
    g.beginPath(); g.arc(m, m, (m - 4) / 2, 0, TAU); g.stroke();
    g.fillStyle = '#8fd9d4';
    for (const e of world.eels) if (!e.isPlayer) { g.globalAlpha = 0.6; const s = 1.5 + e.r / 18; for (let i = 0; i < e.px.length; i += 22) g.fillRect(m + e.px[i] * k - s / 2, m + e.py[i] * k - s / 2, s, s); }
    g.globalAlpha = 1;
    if (me) {
      g.strokeStyle = '#ffd36b'; g.lineWidth = 3; g.beginPath(); g.moveTo(m + me.x * k, m + me.y * k);
      for (let i = 0; i < me.px.length; i += 8) g.lineTo(m + me.px[i] * k, m + me.py[i] * k);
      g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(m + me.x * k, m + me.y * k, 5, 0, TAU); g.fill();
    }
  }

  window.Draw = { SKINS, A, eel, scene, sonar };
})();
