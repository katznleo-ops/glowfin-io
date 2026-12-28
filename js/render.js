/* ============================================================
   RENDER.JS: DRAWING (it never changes the game, only shows it)

   How drawing on an HTML canvas works
     index.html has <canvas id="sea">, which is an empty picture.
     main.js gets a "pen" for it:  g = sea.getContext('2d')
     Every function here is given that pen, always called g:

       g.fillStyle = 'red'            choose a colour to fill with
       g.beginPath()                  start a new shape
       g.moveTo(x, y) / g.lineTo(x, y)   go to a point / add a line to it
       g.arc(x, y, r, 0, TAU)         add a circle (TAU is a full turn)
       g.fill() / g.stroke()          colour it in / draw its outline
       g.drawImage(img, x, y, w, h)   stamp a ready-made picture
       g.globalAlpha = 0.5            how see-through, 0 to 1
       g.save() / g.restore()         remember / go back to pen settings

     On a canvas x goes right and y goes DOWN. The canvas does not remember
     shapes, so scene() paints the whole picture again every frame.

   Start reading at scene() near the bottom: it draws one full frame.
   Colours, orb sizes and glow are in settings.js.
   ============================================================ */
(function () {
  'use strict';
  const { TAU, WORLD_R, clamp, taper, dissolveAt } = Sim;

  const CFG = SETTINGS;
  const SKINS = CFG.look.skins;
  const HUES = CFG.look.foodColours;

  const PEARLS = CFG.look.deathFoodStyle === 'pearl';

  // Make a spare, invisible canvas to prepare a picture on.
  function sheet(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // Soft bloom plus a small organism shape in one of four forms.
  // loot is true for food from dead eels, which looks different (see deathFoodStyle).
  function planktonSprite(col, form, loot) {
    const S = 96;
    const c = sheet(S, S);
    const g = c.getContext('2d');
    const m = S / 2;
    const body = loot ? mix(col, '#ffffff', 0.45) : col;
    g.translate(m, m);

    if (loot && PEARLS) {
      // remains: a big solid pearl with a white rim, unlike any ground orb
      const b = g.createRadialGradient(0, 0, 14, 0, 0, m);
      b.addColorStop(0, col + 'e0');
      b.addColorStop(0.35, col + '58');
      b.addColorStop(1, col + '00');
      g.fillStyle = b;
      g.fillRect(-m, -m, S, S);
      g.fillStyle = col;
      g.beginPath();
      g.arc(0, 0, 17, 0, TAU);
      g.fill();
      g.fillStyle = body;
      g.beginPath();
      g.arc(0, 0, 12, 0, TAU);
      g.fill();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3.5;
      g.beginPath();
      g.arc(0, 0, 18, 0, TAU);
      g.stroke();
      const a = (form * TAU) / 4;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(Math.cos(a) * 6, Math.sin(a) * 6, 4.5, 0, TAU);
      g.fill();
      return c;
    }

    const b = g.createRadialGradient(0, 0, 2, 0, 0, m);
    b.addColorStop(0, col + (loot ? 'ff' : '90'));
    b.addColorStop(0.35, col + (loot ? '70' : '34'));
    b.addColorStop(1, col + '00');
    g.fillStyle = b;
    g.fillRect(-m, -m, S, S);
    g.fillStyle = body;
    g.strokeStyle = body;
    g.lineCap = 'round';
    g.lineWidth = 4;

    if (form === 0) {
      g.beginPath();
      g.arc(0, 0, 11, 0, TAU);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 5, 0, TAU);
      g.fill();
    } else if (form === 1) {
      g.beginPath();
      g.ellipse(0, 0, 15, 8, 0, 0, TAU);
      g.fill();
    } else if (form === 2) {
      for (let i = 0; i < 3; i++) {
        const a = (i * TAU) / 3;
        g.beginPath();
        g.ellipse(Math.cos(a) * 7, Math.sin(a) * 7, 9, 6, a, 0, TAU);
        g.fill();
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
        g.stroke();
      }

      g.beginPath();
      g.arc(0, 0, 7, 0, TAU);
      g.fill();
    }

    g.fillStyle = '#ffffffd0';
    g.beginPath();
    g.arc(0, 0, 3.6, 0, TAU);
    g.fill();
    return c;
  }

  // A bright dot with a soft edge: light spots, lure and sparkles.
  function glowSprite(col) {
    const c = sheet(64, 64);
    const g = c.getContext('2d');
    const b = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    b.addColorStop(0, '#fff');
    b.addColorStop(0.22, col);
    b.addColorStop(0.4, col + '70');
    b.addColorStop(1, col + '00');
    g.fillStyle = b;
    g.fillRect(0, 0, 64, 64);
    return c;
  }

  // The wide soft light around a boosting eel.
  function haloSprite(col) {
    const c = sheet(64, 64);
    const g = c.getContext('2d');
    const b = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    b.addColorStop(0, col + 'c0');
    b.addColorStop(0.4, col + '60');
    b.addColorStop(0.7, col + '1c');
    b.addColorStop(1, col + '00');
    g.fillStyle = b;
    g.fillRect(0, 0, 64, 64);
    return c;
  }

  // Seamless seabed: a chart-like relief with contour lines.
  function seabed() {
    const S = 1024;
    const c = sheet(S, S);
    const g = c.getContext('2d');
    const im = g.createImageData(S, S);
    const d = im.data;
    const k = TAU / S;
    const tint = CFG.look.seabedTint;
    for (let y = 0, p = 0; y < S; y++) {
      for (let x = 0; x < S; x++, p += 4) {
        const X = x * k;
        const Y = y * k;
        const h =
          Math.sin(X + 1.3 * Math.sin(Y)) +
          0.8 * Math.sin(2 * Y + 1.1 * Math.sin(X + 2)) +
          0.5 * Math.sin(3 * X - 2 * Y + 1) +
          0.28 * Math.sin(5 * Y + 4 * X + Math.sin(3 * X));
        const v = h * 2.1;
        const e = Math.abs(v - Math.round(v));
        const line = clamp(1 - e / 0.055, 0, 1) * CFG.look.seabedLines;
        const base = (h + 2.5) / 5;
        d[p] = tint[0] + base * 6 + line * 0.5;
        d[p + 1] = tint[1] + base * 17 + line;
        d[p + 2] = tint[2] + base * 21 + line * 1.1;
        d[p + 3] = 255;
      }
    }

    g.putImageData(im, 0, 0);
    return c;
  }

  // Body colours at LEVELS brightnesses: subdued when cruising, near white-hot when dashing.
  const LEVELS = 10;
  function tones(s) {
    return Array.from({ length: LEVELS }, (_, l) => {
      const q = l / (LEVELS - 1);
      const lit = c =>
        q < 0.35
          ? mix(mix(c, '#0a1d2b', CFG.look.cruiseDimness), c, q / 0.35)
          : mix(c, s.spot, (q - 0.35) * CFG.look.boostWhiteness);
      return s.bands.map(b =>
        [0, 1].map(alt => {
          const c = mix(lit(b), '#06131f', alt * 0.09);
          return [
            mix(c, '#06131f', 0.18 * (1 - q)),
            c,
            mix(c, '#ffffff', 0.09 + q * 0.12),
            mix(c, '#ffffff', 0.17 + q * 0.38)
          ];
        })
      );
    });
  }

  const A = {
    skins: SKINS.map(s => ({
      ...s,
      membrane: mix(s.fin, '#0a2433', 0.66),
      tones: tones(s),
      glow: glowSprite(s.fin),
      halo: haloSprite(s.fin),
      dot: glowSprite(s.spot)
    })),
    food: HUES.map(h => [0, 1, 2, 3].map(f => planktonSprite(h, f))),
    glows: HUES.map(glowSprite),
    bed: seabed()
  };
  // One sheet for all food, so the browser can draw it in a single batch.
  const CELL = 96;
  // Paste all the orb pictures onto one big sheet.
  function foodSheet(rows) {
    const c = sheet(CELL * 4, CELL * rows.length);
    const g = c.getContext('2d');
    rows.forEach((row, y) => row.forEach((im, x) => g.drawImage(im, x * CELL, y * CELL)));
    return c;
  }

  // Food from eels: one row of pictures for each body stripe of each pattern.
  // Dark colours cannot glow, so they are turned up without changing the colour.
  function eelFoodColour(sk, band) {
    const pick = CFG.look.eelFoodColour;
    const c = pick === 'body' ? band : pick === 'fin' ? sk.fin : pick;
    const rgb = [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16));
    const most = Math.max(...rgb);
    // black has no colour to turn up
    if (most === 0) {
      return '#8a93a0';
    }

    const up = Math.max(1, 235 / most);
    return (
      '#' +
      rgb
        .map(v =>
          Math.round(v * up)
            .toString(16)
            .padStart(2, '0')
        )
        .join('')
    );
  }

  const rows = A.food.slice();
  for (const sk of A.skins) {
    sk.foodRow = rows.length;

    for (const band of sk.bands) {
      rows.push([0, 1, 2, 3].map(f => planktonSprite(eelFoodColour(sk, band), f, true)));
    }
  }

  A.foodSheet = foodSheet(rows);

  // Round pieces used when a dead eel breaks up.
  for (const sk of A.skins) {
    sk.beads = sk.bands.map((_, b) => {
      const d = sheet(64, 64);
      const q = d.getContext('2d');
      const tone = sk.tones[4][b][0];
      [0.96, 0.8, 0.52, 0.27].forEach((k, j) => {
        q.fillStyle = tone[j];
        q.beginPath();
        q.arc(32, 32, 32 * k, 0, TAU);
        q.fill();
      });
      return d;
    });
  }

  const RUN = 12;
  const PIECE = 3;
  const N = 4096;
  const X = new Float32Array(N);
  const Y = new Float32Array(N);
  const W = new Float32Array(N);
  const P = { x: 0, y: 0 };

  const NX = new Float32Array(N);
  const NY = new Float32Array(N);
  // Fill samples a..b (tail side to head side) as a strip k body-widths wide.
  function strip(g, a, b, k, wave) {
    const w = i => W[i] * (wave === undefined ? k : k + 0.1 * Math.sin(i * 0.45 - wave));
    g.beginPath();
    g.moveTo(X[a] + NX[a] * w(a), Y[a] + NY[a] * w(a));

    for (let i = a - 1; i >= b; i--) {
      g.lineTo(X[i] + NX[i] * w(i), Y[i] + NY[i] * w(i));
    }

    for (let i = b; i <= a; i++) {
      g.lineTo(X[i] - NX[i] * w(i), Y[i] - NY[i] * w(i));
    }

    g.fill();
  }

  // Blend two colours: t = 0 gives c, t = 1 gives d.
  function mix(c, d, t) {
    const f = i =>
      Math.round(parseInt(c.substr(i, 2), 16) * (1 - t) + parseInt(d.substr(i, 2), 16) * t)
        .toString(16)
        .padStart(2, '0');
    return '#' + f(1) + f(3) + f(5);
  }

  // DRAW ONE EEL: glow, tail fin, body from tail to head, light spots, head.
  // view: {x0,y0,x1,y1} world rectangle, or null to draw everything.
  function eel(g, e, time, view, alpha) {
    if (view) {
      // skip eels that are nowhere near the screen
      const m = e.r * 5 + 80;
      const inside = (x, y) =>
        x > view.x0 - m && x < view.x1 + m && y > view.y0 - m && y < view.y1 + m;
      let any = inside(e.x, e.y);
      for (let i = 0; !any && i < e.px.length; i += 8) {
        any = inside(e.px[i], e.py[i]);
      }

      if (!any) {
        return;
      }
    }

    const sk = A.skins[e.skin];
    const r = e.r;
    const step = Math.max(5, r * 0.36, e.len / 4000);
    const gone = e.dead ? time - e.diedAt : -1;
    const n = Math.min(N - 1, Math.floor(e.len / step));
    for (let i = 0; i <= n; i++) {
      const d = i * step;
      e.at(d, P);
      X[i] = P.x;
      Y[i] = P.y;
      let fat = 1;
      for (const b of e.bulges) {
        const q = (d - b) / (r * 1.5);
        if (q > -2.5 && q < 2.5) {
          fat += 0.13 * Math.exp(-q * q) * Math.min(1, b / (r * 3)) * (1 - b / 900);
        }
      }

      W[i] = r * taper(d, e.len) * fat;
    }

    for (let i = 0; i <= n; i++) {
      const u = Math.max(0, i - 1);
      const v = Math.min(n, i + 1);
      const dx = X[v] - X[u];
      const dy = Y[v] - Y[u];
      const q = Math.hypot(dx, dy) || 1;
      NX[i] = -dy / q;
      NY[i] = dx / q;
    }

    const pad = r * 4;
    const seen = i =>
      !view ||
      (X[i] > view.x0 - pad &&
        X[i] < view.x1 + pad &&
        Y[i] > view.y0 - pad &&
        Y[i] < view.y1 + pad);
    g.globalAlpha = alpha;
    g.lineJoin = 'round';

    if (e.glow > 0.03) {
      g.globalCompositeOperation = 'lighter';
      const every = Math.max(1, Math.round((r * 2) / step));
      const fade = e.dead ? Math.max(0, 1 - gone * 5) : 1;
      for (let i = 0; i <= n; i += every) {
        if (seen(i)) {
          const s = Math.max(W[i], r * 0.5) * CFG.look.boostGlowSize;
          g.globalAlpha =
            alpha *
            e.glow *
            fade *
            CFG.look.boostGlow *
            (0.36 + 0.2 * Math.sin(time * CFG.look.boostPulse - i * 0.22));
          g.drawImage(sk.halo, X[i] - s, Y[i] - s, s * 2, s * 2);
        }
      }

      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = alpha;
    }

    // Tail fin
    if (n > 4 && seen(n) && gone < dissolveAt(1)) {
      const a = Math.atan2(Y[n] - Y[n - 3], X[n] - X[n - 3]) + Math.sin(time * 5 + e.id) * 0.25;
      g.save();
      g.translate(X[n], Y[n]);
      g.rotate(a);
      g.scale(CFG.look.tailFinSize, CFG.look.tailFinSize);
      g.fillStyle = sk.fin;
      g.globalAlpha = alpha * 0.6;
      g.beginPath();
      g.moveTo(-r * 0.4, 0);
      g.quadraticCurveTo(r * 0.7, -r * 0.9, r * 1.7, -r * 0.55);
      g.quadraticCurveTo(r * 1.1, 0, r * 1.7, r * 0.55);
      g.quadraticCurveTo(r * 0.7, r * 0.9, -r * 0.4, 0);
      g.fill();
      g.restore();
      g.globalAlpha = alpha;
    }

    // Tail to head, so coils overlap with a visible edge.
    // Edges go in runs of RUN samples (too short to loop over themselves),
    // colours in pieces of PIECE, to keep the number of shapes per frame low.
    const nb = sk.bands.length;
    const wing = !view || (r * 1750) / (view.x1 - view.x0) > 7;
    const WIDTHS = [0.96, 0.7, 0.36];
    for (let lo = Math.floor((n - 1) / RUN) * RUN; lo >= 0; lo -= RUN) {
      const hi = Math.min(n, lo + RUN);
      if (!seen(lo) && !seen(hi)) {
        continue;
      }

      const whole = !e.dead || gone < dissolveAt(lo / n);
      if (whole) {
        const back = Math.min(n, hi + 1);
        if (wing) {
          g.fillStyle = sk.membrane;
          strip(g, back, lo, CFG.look.finEdge, time * 7);
        }

        g.fillStyle = CFG.look.outlineColour;
        strip(g, back, lo, CFG.look.outline);
      }

      for (let i = lo + Math.floor((hi - lo - 1) / PIECE) * PIECE; i >= lo; i -= PIECE) {
        const k = i / PIECE;
        const band = (k >> 1) % nb;
        if (!whole) {
          // come loose: a soft bead that drifts, shrinks and glows out
          const q = clamp((gone - dissolveAt(i / n)) / CFG.death.pieceFade, 0, 1);
          if (q >= 1) {
            continue;
          }

          const h = Math.abs(Math.sin(i * 12.9 + e.id) * 43758.5) % 1;
          const m = q * q * (3 - 2 * q);
          const far = r * CFG.death.pieceDrift * m;
          const w = W[i] * (1 - m * CFG.death.pieceShrink);
          const x = X[i] + Math.cos(h * TAU) * far;
          const y = Y[i] + Math.sin(h * TAU) * far;
          g.globalAlpha = alpha * (1 - m);
          g.drawImage(sk.beads[band], x - w, y - w, w * 2, w * 2);
          g.globalAlpha = alpha * Math.sin(Math.PI * q) * 0.6;
          g.drawImage(sk.glow, x - w * 2, y - w * 2, w * 4, w * 4);
          g.globalAlpha = alpha;
          continue;
        }

        const hot = e.glow * (0.72 + 0.28 * Math.sin(time * CFG.look.boostPulse - i * 0.22));
        const lv = Math.round(clamp(hot, 0, 1) * (LEVELS - 1));
        const tone = sk.tones[lv][band][k & 1];
        const over = Math.min(n, i + PIECE + 1);
        for (let j = 0; j < 3; j++) {
          g.fillStyle = tone[j + 1];
          strip(g, over, i, WIDTHS[j]);
        }
      }
    }

    // Light organs along the spine; a pulse runs down them while dashing.
    for (let i = Math.floor((n - 1) / 6) * 6; i >= 6; i -= 6) {
      if (!seen(i) || (e.dead && gone > dissolveAt(i / n))) {
        continue;
      }

      const puls =
        0.3 +
        0.1 * Math.sin(time * 1.8 - i * 0.16) +
        e.glow * (0.35 + 0.6 * Math.max(0, Math.sin(time * 13 - i * 0.22)));
      const s = CFG.look.spotSize * W[i] * (0.95 + 1.1 * puls * (0.3 + e.glow * 0.7));
      g.globalAlpha = alpha * Math.min(1, puls);
      g.drawImage(sk.dot, X[i] - s / 2, Y[i] - s / 2, s, s);
    }

    g.globalAlpha = alpha;
    const left = e.dead ? 1 - clamp(gone / 0.22, 0, 1) : 1;
    if (seen(0) && left > 0) {
      head(g, e, sk, r * (0.4 + 0.6 * left), time, alpha * left);
    }

    g.globalAlpha = 1;
  }

  // Draw the head: side fins, lure, snout, eyes. All sizes are multiples of r,
  // so it grows with the eel.
  function head(g, e, sk, r, time, alpha) {
    const face =
      sk.tones[
        Math.round(clamp(e.glow * (0.8 + 0.2 * Math.sin(time * 13)), 0, 1) * (LEVELS - 1))
      ][0][0][1];
    const look = clamp(Sim.angDiff(e.ang, e.want), -1, 1);
    const flap = Math.sin(time * (5 + e.glow * 12) + e.id) * 0.18 + e.glow * 0.5;
    g.save();
    g.translate(e.x, e.y);
    g.rotate(e.ang);
    g.scale(CFG.look.headSize, CFG.look.headSize);
    // Pectoral fins
    g.fillStyle = sk.fin;

    for (const s of [-1, 1]) {
      g.save();
      g.translate(-r * 1.1, s * r * 0.7);
      g.scale(1, s);
      g.rotate(flap);
      g.scale(CFG.look.sideFinSize, CFG.look.sideFinSize);
      g.globalAlpha = alpha * 0.75;
      g.beginPath();
      g.moveTo(r * 0.45, 0);
      g.quadraticCurveTo(r * 0.1, r * 1.35, -r * 1.25, r * 1.3);
      g.quadraticCurveTo(-r * 0.75, r * 0.5, -r * 0.55, -r * 0.1);
      g.fill();
      g.restore();
    }

    g.globalAlpha = alpha;
    // Lure
    const lx = r * CFG.look.lureLength;
    const ly = r * (look * 0.75 + Math.sin(time * 3 + e.id) * 0.18);
    g.strokeStyle = face;
    g.lineWidth = Math.max(1.5, r * 0.13);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(r * 0.4, 0);
    g.quadraticCurveTo(r * 1.7, -ly * 0.4, lx, ly);
    g.stroke();
    const ls = r * (1.5 + 0.2 * Math.sin(time * 4 + e.id) + e.glow * 0.5);
    g.drawImage(sk.dot, lx - ls / 2, ly - ls / 2, ls, ls);
    // Long wedge of a snout
    const q = r * (1 + 0.08 * e.gulp);
    const skull = k => {
      g.beginPath();
      g.moveTo(-q * 0.95, -q * 0.93 * k);
      g.bezierCurveTo(-q * 0.1, -q * 1.22 * k, q * 1.0, -q * 0.85 * k, q * 1.32 * k, -q * 0.2 * k);
      g.quadraticCurveTo(q * 1.42 * k, 0, q * 1.32 * k, q * 0.2 * k);
      g.bezierCurveTo(q * 1.0, q * 0.85 * k, -q * 0.1, q * 1.22 * k, -q * 0.95, q * 0.93 * k);
      g.closePath();
    };

    g.fillStyle = '#03101acc';
    skull(1.07);
    g.fill();
    g.fillStyle = face;
    skull(0.97);
    g.fill();
    g.fillStyle = '#ffffff24';
    g.beginPath();
    g.ellipse(q * 0.1, 0, q * 0.95, q * 0.42, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#03101a88';

    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(q * 1.12, s * q * 0.16, q * 0.06, 0, TAU);
      g.fill();
    }

    // Dark glossy eyes with a glowing iris, set on the sides
    const blink = (time * 0.31 + e.id * 0.37) % 1 < 0.035 ? 0.15 : 1;
    for (const s of [-1, 1]) {
      g.save();
      g.translate(q * 0.42, s * q * 0.7);
      g.rotate(s * 0.3);
      g.scale(CFG.look.eyeSize, CFG.look.eyeSize * blink);
      g.fillStyle = sk.spot;
      g.beginPath();
      g.ellipse(0, 0, q * 0.36, q * 0.29, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#07131f';
      g.beginPath();
      g.ellipse(q * 0.05, look * q * 0.07, q * 0.25, q * 0.22, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(q * 0.13, -s * q * 0.05, q * 0.075, 0, TAU);
      g.fill();
      g.restore();
    }

    g.restore();
  }

  // How big an orb is drawn: ground food, food from the dead, or a boost trail.
  function foodSize(f) {
    const o = f.loot ? CFG.look.deathFood : f.hue < 0 ? CFG.look.boostFood : CFG.look.groundFood;
    return (o.smallest + Math.min(o.most, Math.sqrt(f.v) * o.growth)) * o.scale;
  }

  // DRAW ONE FULL FRAME, back to front: seabed, rim, food, eels, sparkles, names.
  // Later things cover earlier ones. g is the pen, w and h the canvas size.
  function scene(g, w, h, cam, world, parts) {
    const z = cam.zoom;
    const t = world.time;
    const hw = w / 2 / z;
    const hh = h / 2 / z;
    const view = { x0: cam.x - hw, y0: cam.y - hh, x1: cam.x + hw, y1: cam.y + hh };
    // The camera. After this line we draw using sea positions, and the canvas
    // moves and zooms them to the right place on the screen.
    const cam2 = () => g.setTransform(z, 0, 0, z, w / 2 - cam.x * z, h / 2 - cam.y * z);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    cam2();

    if (!A.pattern) {
      A.pattern = g.createPattern(A.bed, 'repeat');
    }

    // Paint the seabed over everything, which also wipes the previous frame
    g.fillStyle = A.pattern;
    g.fillRect(view.x0, view.y0, hw * 2, hh * 2);

    // The scalding rim
    const far = Math.hypot(cam.x, cam.y) + Math.hypot(hw, hh);
    if (far > WORLD_R - 260) {
      g.fillStyle = CFG.look.outsideColour;
      g.beginPath();
      g.rect(view.x0, view.y0, hw * 2, hh * 2);
      g.arc(0, 0, WORLD_R, 0, TAU, true);
      g.fill();

      for (const [lw, c] of [
        [150, '#ff4a3014'],
        [70, '#ff5a3a28'],
        [22, '#ff7a4a66'],
        [CFG.look.rimThickness, CFG.look.rimColour]
      ]) {
        g.strokeStyle = c;
        g.lineWidth = lw;
        g.beginPath();
        g.arc(0, 0, WORLD_R, 0, TAU);
        g.stroke();
      }
    }

    g.globalCompositeOperation = 'lighter';
    const ease = q => 1 - Math.pow(1 - q, 3);
    const drawFood = (f, x, y, k) => {
      const age = clamp((t - f.born) / CFG.death.foodGrowTime, 0, 1);
      if (age <= 0) {
        return;
      }

      const grow = ease(age);
      if (f.sx !== undefined) {
        const m = ease(clamp((t - f.born) / CFG.death.foodDriftTime, 0, 1));
        x = f.sx + (x - f.sx) * m;
        y = f.sy + (y - f.sy) * m;
      }

      const s = foodSize(f) * k * grow * (0.92 + 0.14 * Math.sin(t * 3 + f.seed));
      const row = f.hue < 0 ? A.skins[-1 - f.hue].foodRow + (f.band || 0) : f.hue;
      const a = f.seed + t * CFG.look.orbSpin * (f.seed % 2 < 1 ? 1 : -1);
      const c = Math.cos(a) * z;
      const sn = Math.sin(a) * z;
      g.globalAlpha =
        age *
        (f.loot
          ? CFG.look.remainsBrightness + 0.14 * Math.sin(t * CFG.look.remainsTwinkle + f.seed * 3)
          : CFG.look.orbBrightness + 0.12 * Math.sin(t * CFG.look.orbTwinkle + f.seed * 3));
      g.setTransform(c, sn, -sn, c, w / 2 + (x - cam.x) * z, h / 2 + (y - cam.y) * z);
      g.drawImage(
        A.foodSheet,
        ((f.seed | 0) & 3) * CELL,
        row * CELL,
        CELL,
        CELL,
        -s,
        -s,
        s * 2,
        s * 2
      );
    };
    for (const f of world.food) {
      if (
        f.loot ||
        f.x < view.x0 - 60 ||
        f.x > view.x1 + 60 ||
        f.y < view.y0 - 60 ||
        f.y > view.y1 + 60
      ) {
        continue;
      }

      drawFood(
        f,
        f.x + Math.sin(t * 0.9 + f.seed) * CFG.look.orbDrift,
        f.y + Math.cos(t * 0.7 + f.seed * 2) * CFG.look.orbDrift,
        0.78
      );
    }

    // Remains go on top. Pearls are painted normally so a pile stays countable;
    // plankton adds its light together ('lighter'), so a pile shines.
    g.globalCompositeOperation = PEARLS ? 'source-over' : 'lighter';

    for (const f of world.food) {
      if (
        !f.loot ||
        f.x < view.x0 - 90 ||
        f.x > view.x1 + 90 ||
        f.y < view.y0 - 90 ||
        f.y > view.y1 + 90
      ) {
        continue;
      }

      drawFood(
        f,
        f.x + Math.sin(t * 0.9 + f.seed) * CFG.look.orbDrift,
        f.y + Math.cos(t * 0.7 + f.seed * 2) * CFG.look.orbDrift,
        0.78
      );
    }

    for (const f of world.eating) {
      const e = f.by;
      const k = f.t * f.t * (3 - 2 * f.t);
      if (e.dead) {
        continue;
      }

      drawFood(
        f,
        f.x + (e.x + Math.cos(e.ang) * e.r - f.x) * k,
        f.y + (e.y + Math.sin(e.ang) * e.r - f.y) * k,
        0.78 * (1 - k * 0.75)
      );
    }

    cam2();
    g.globalCompositeOperation = 'lighter';

    for (const q of world.darters) {
      if (q.x < view.x0 - 80 || q.x > view.x1 + 80 || q.y < view.y0 - 80 || q.y > view.y1 + 80) {
        continue;
      }

      g.save();
      g.globalAlpha = 0.8;
      g.translate(q.x, q.y);
      g.scale(CFG.look.lanternfishSize, CFG.look.lanternfishSize);
      g.drawImage(A.glows[q.hue], -46, -46, 92, 92);
      g.rotate(q.ang);
      g.globalAlpha = 1;
      g.fillStyle = HUES[q.hue];
      const wag = Math.sin(t * 22 + q.seed) * 6;
      g.beginPath();
      g.moveTo(17, 0);
      g.quadraticCurveTo(2, -12, -12, 0);
      g.lineTo(-23, wag - 7);
      g.lineTo(-20, wag + 7);
      g.lineTo(-12, 0);
      g.quadraticCurveTo(2, 12, 17, 0);
      g.fill();
      g.restore();
    }

    g.globalCompositeOperation = 'source-over';

    // Dying eels first, then small to large, and you on top
    const list = world.eels.slice().sort((a, b) => a.isPlayer - b.isPlayer || a.mass - b.mass);
    for (const e of world.fading) {
      eel(g, e, t, view, 1);
    }

    for (const e of list) {
      eel(g, e, t, view, clamp(e.age * 2, 0, 1));
    }

    g.globalCompositeOperation = 'lighter';

    for (const p of parts) {
      if (p.x < view.x0 || p.x > view.x1 || p.y < view.y0 || p.y > view.y1) {
        continue;
      }

      const s = p.s * (0.5 + p.life);
      g.globalAlpha = clamp(p.life, 0, 1) * 0.8;
      g.drawImage(p.img, p.x - s, p.y - s, s * 2, s * 2);
    }

    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;

    const fs = Math.max(CFG.look.nameSize, h / 62) / z;
    g.font = `600 ${fs}px "Trebuchet MS", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.fillStyle = '#d5efef';

    for (const e of list) {
      if (
        !e.isPlayer &&
        e.name &&
        e.x > view.x0 - 80 &&
        e.x < view.x1 + 80 &&
        e.y > view.y0 - 80 &&
        e.y < view.y1 + 80
      ) {
        g.globalAlpha = 0.7 * clamp(e.age, 0, 1);
        g.fillText(e.name, e.x, e.y + e.r * 2 + fs * 1.3);
      }
    }

    g.globalAlpha = 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  // Draw the round map in the corner, on its own small canvas.
  function sonar(g, S, world, me) {
    const m = S / 2;
    const k = (m - 6) / WORLD_R;
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#052430b0';
    g.strokeStyle = '#4bb5b066';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(m, m, m - 4, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(m, m, (m - 4) / 2, 0, TAU);
    g.stroke();
    g.fillStyle = CFG.look.mapEelColour;

    for (const e of world.eels) {
      if (!e.isPlayer) {
        g.globalAlpha = 0.6;
        const s = 1.5 + e.r / 18;
        for (let i = 0; i < e.px.length; i += 22) {
          g.fillRect(m + e.px[i] * k - s / 2, m + e.py[i] * k - s / 2, s, s);
        }
      }
    }

    g.globalAlpha = 1;

    if (me) {
      g.strokeStyle = CFG.look.mapYouColour;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(m + me.x * k, m + me.y * k);

      for (let i = 0; i < me.px.length; i += 8) {
        g.lineTo(m + me.px[i] * k, m + me.py[i] * k);
      }

      g.stroke();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(m + me.x * k, m + me.y * k, 5, 0, TAU);
      g.fill();
    }
  }

  window.Draw = { SKINS, A, eel, scene, sonar };
})();
