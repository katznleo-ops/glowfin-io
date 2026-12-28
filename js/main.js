/* ============================================================
   MAIN.JS: CONNECTS EVERYTHING

     mouse, keys, touch  ->  this file  ->  sim.js changes the numbers
                                        ->  render.js draws them on the canvas

   Start reading at frame() at the bottom. The browser calls it about 60
   times a second and it does two things: tick() moves the game on, then
   Draw.scene() paints the result.

   $('name') finds the element with id="name" in index.html, so $('sea')
   is <canvas id="sea"> and $('size') is the score number.
   ============================================================ */
(function () {
  'use strict';
  const CFG = SETTINGS; // everything in settings.js
  const { World, Eel, clamp, TAU } = Sim; // from sim.js
  const $ = id => document.getElementById(id);
  // Remembers your name, pattern and best score in the browser.
  const store = {
    get(k) {
      try {
        return localStorage.getItem('glowfin.' + k);
      } catch (e) {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('glowfin.' + k, v);
      } catch (e) {
        /* private mode */
      }
    }
  };

  // THE LINK TO THE HTML CANVAS: find the <canvas> in index.html and ask it for
  // a 2D "pen". Everything you see is drawn with g. sg draws the map, pg the menu eel.
  const sea = $('sea');
  const g = sea.getContext('2d', { alpha: false });
  const sg = $('sonar').getContext('2d');
  const pg = $('preview').getContext('2d');
  const world = new World({ skins: Draw.SKINS.length });
  const cam = { x: 0, y: 0, zoom: 0.5 };
  const parts = []; // sparkles
  // state is 'menu', 'play' or 'dying'. me is your eel, or null in the menu.
  let state = 'menu';
  let me = null;
  let watch = null;
  let diedAt = 0;
  let startedAt = 0;
  let killer = null;
  let skin = clamp(parseInt(store.get('skin'), 10) || 0, 0, Draw.SKINS.length - 1);
  let best = parseInt(store.get('best'), 10) || 0;
  let quality = 1;
  let W = 0;
  let H = 0;
  // Never go below one canvas pixel per screen pixel: that is what looks blurry.
  const density = () => {
    const d = Math.min(window.devicePixelRatio || 1, 2);
    const cap = Math.sqrt(3.7e6 / (innerWidth * innerHeight));
    return Math.max(Math.min(1, d), Math.min(d, cap) * quality);
  };

  // Make the canvas as big as the window. W and H are its size in pixels.
  function resize() {
    const d = density();
    W = sea.width = Math.max(1, Math.round(innerWidth * d));
    H = sea.height = Math.max(1, Math.round(innerHeight * d));
  }

  addEventListener('resize', resize);
  resize();

  /* ---------- input ----------
     addEventListener means: when this happens, run this function. The handlers
     only note down what you pressed; control() passes it to your eel. */
  const aim = { ang: null };
  const keys = {};
  let mouseDash = false;
  let touchDash = false;
  let steer = null;
  let lastTap = 0;
  const point = (x, y) => {
    const dx = x - innerWidth / 2;
    const dy = y - innerHeight / 2;
    if (Math.hypot(dx, dy) > 6) {
      aim.ang = Math.atan2(dy, dx);
    }
  };

  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') {
      if (!steer || e.pointerId !== steer.id) {
        return;
      }

      const dx = e.clientX - steer.x;
      const dy = e.clientY - steer.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        aim.ang = Math.atan2(dy, dx);
      }

      // floating stick follows the thumb
      if (d > 60) {
        steer.x += dx * (1 - 60 / d);
        steer.y += dy * (1 - 60 / d);
      }
    } else {
      point(e.clientX, e.clientY);
    }
  });
  sea.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') {
      $('dash').hidden = false;

      if (!steer) {
        steer = { id: e.pointerId, x: e.clientX, y: e.clientY };
        touchDash = performance.now() - lastTap < 280;
        lastTap = performance.now();
      }
    } else {
      point(e.clientX, e.clientY);
      mouseDash = true;
    }
  });

  const up = e => {
    if (e.pointerType === 'touch') {
      if (steer && e.pointerId === steer.id) {
        steer = null;
        touchDash = false;
      }
    } else {
      mouseDash = false;
    }
  };

  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  let dashBtn = false;
  $('dash').addEventListener('pointerdown', () => {
    dashBtn = true;
  });

  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) {
    $('dash').addEventListener(t, () => {
      dashBtn = false;
    });
  }

  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => {
    mouseDash = touchDash = dashBtn = false;

    for (const k in keys) {
      keys[k] = false;
    }
  });
  addEventListener('keydown', e => {
    if (state === 'play') {
      keys[e.code] = true;

      if (/^(Space|Arrow)/.test(e.code)) {
        e.preventDefault();
      }

      if (e.code === 'KeyM' && !e.repeat) {
        muted = !muted;
        store.set('muted', muted ? 1 : 0);
        toast(muted ? 'Sound off' : 'Sound on');
      }
    } else if (
      state === 'menu' &&
      !e.repeat &&
      e.target.tagName !== 'BUTTON' &&
      (e.code === 'Enter' || (e.code === 'Space' && e.target !== $('name')))
    ) {
      e.preventDefault();
      play();
    }
  });
  addEventListener('keyup', e => {
    keys[e.code] = false;
  });

  // Tell your eel where to turn and whether to boost.
  function control() {
    const l = keys.ArrowLeft || keys.KeyA;
    const r = keys.ArrowRight || keys.KeyD;
    if (l || r) {
      me.want = me.ang + (r ? 1 : 0) * 0.9 - (l ? 1 : 0) * 0.9;
      aim.ang = null;
    } else if (aim.ang !== null) {
      me.want = aim.ang;
    } else {
      me.want = me.ang;
    }

    me.boostWanted = !!(
      mouseDash ||
      touchDash ||
      dashBtn ||
      keys.Space ||
      keys.ArrowUp ||
      keys.KeyW
    );
  }

  /* ---------- sound ---------- */
  let ac = null;
  let muted = store.get('muted') === '1';
  let lastEat = 0;
  let chain = 0;
  // Play a beep sliding from pitch f0 to f1.
  function tone(f0, f1, dur, vol, type) {
    if (!ac || muted) {
      return;
    }

    const t = ac.currentTime;
    const o = ac.createOscillator();
    const a = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    a.gain.setValueAtTime(Math.max(0.0001, vol * CFG.sound.volume), t);
    a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(a).connect(ac.destination);
    o.start(t);
    o.stop(t + dur);
  }

  // The eating blip. It climbs in pitch while you keep eating.
  function eatSound(v) {
    if (world.time - lastEat < 0.05) {
      return;
    }

    chain = world.time - lastEat < 0.6 ? Math.min(chain + 1, 14) : 0;
    lastEat = world.time;
    const f = CFG.sound.eatPitch * Math.pow(2, chain / 12);
    tone(f, f * 1.5, v > 20 ? 0.3 : 0.07, v > 20 ? 0.09 : 0.035, 'sine');
  }

  /* ---------- menu ---------- */
  $('name').value = store.get('name') || '';
  const model = new Eel(3, 0, 0, 0, 14, skin, '');
  model.len = 205;
  model.r = 15;

  // Draw the swimming eel in the menu.
  function preview() {
    const t = world.time;
    model.skin = skin;
    model.px = [];
    model.py = [];
    const wave = x => Math.sin(x * 0.022 - t * 3) * 14;
    for (let x = 81; x >= -250; x -= 9) {
      model.px.push(x);
      model.py.push(wave(x));
    }

    model.x = 90;
    model.y = wave(90);
    model.measure();
    model.ang = model.want = Math.atan2(wave(96) - wave(90), 6);
    pg.setTransform(1, 0, 0, 1, 0, 0);
    pg.clearRect(0, 0, 560, 180);
    pg.setTransform(2, 0, 0, 2, 280, 90);
    Draw.eel(pg, model, t, null, 1);
  }

  const cycle = d => {
    const n = Draw.SKINS.length;
    skin = (skin + d + n) % n;
    store.set('skin', skin);
  };

  $('prev').onclick = () => cycle(-1);
  $('next').onclick = () => cycle(1);
  $('form').addEventListener('submit', e => {
    e.preventDefault();
    play();
  });

  // Start a game: runs when you press Dive in.
  function play() {
    if (state !== 'menu') {
      return;
    }

    const name = $('name').value.trim() || 'You';
    store.set('name', $('name').value.trim());
    $('name').blur();
    $('play').blur();

    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (C) {
        ac = new C();
      }
    }

    if (ac && ac.state === 'suspended') {
      ac.resume();
    }

    me = world.spawnPlayer(name, skin);
    aim.ang = null;
    mouseDash = touchDash = dashBtn = false;
    cam.x = me.x;
    cam.y = me.y;
    cam.zoom = Math.max(W / CFG.camera.viewWidth, H / CFG.camera.viewHeight) * CFG.camera.startZoom;
    veil();
    startedAt = world.time;
    state = 'play';
    $('menu').classList.add('off');
    $('hud').hidden = false;
    board();
  }

  // Cover the camera's jump to a new spot.
  function veil() {
    const v = $('veil');
    v.classList.remove('lift');
    void v.offsetWidth;
    v.classList.add('lift');
  }

  // Game over: fill in the result text and bring the menu back.
  function showResult() {
    const size = Math.floor(me.mass);
    const record = size > best;
    const s = Math.round(diedAt - startedAt);
    if (record) {
      best = size;
      store.set('best', best);
    }

    $('result').textContent =
      `${killer ? 'You swam into ' + (killer.name || 'a nameless eel') + '.' : 'You hit the scalding rim.'}\nSize ${size}, ${me.kills} takedown${me.kills === 1 ? '' : 's'}, ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} alive. ${record ? 'New best!' : 'Best ' + best + '.'}`;
    $('result').hidden = false;
    $('tag').hidden = true;
    $('play').textContent = 'Dive again';
    $('menu').classList.remove('off');
    $('hud').hidden = true;
    state = 'menu';
    me = null;
    watch = null;
    settle = 0;
  }

  /* ---------- HUD ---------- */
  let toastT = 0;
  // Show a short message near the top of the screen.
  function toast(s) {
    $('toast').textContent = s;
    $('toast').classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => $('toast').classList.remove('on'), 1800);
  }

  // Update the leaderboard, score, rank and map.
  function board() {
    if (!me) {
      return;
    }

    const r = world.ranking();
    const at = r.indexOf(me);
    const top = r.slice(0, 10);
    const rows = [];
    for (let i = 0; i < top.length; i++) {
      rows.push([i + 1, top[i]]);
    }

    if (at >= 10) {
      rows.push([at + 1, me]);
    }

    $('board').replaceChildren(
      ...rows.map(([n, e]) => {
        const li = document.createElement('li');
        const i = document.createElement('i');
        const s = document.createElement('span');
        const b = document.createElement('b');
        i.textContent = n;
        s.textContent = e.name || 'nameless';
        b.textContent = Math.floor(e.mass);

        if (e === me) {
          li.className = 'me';
        }

        li.style.color = Draw.SKINS[e.skin].fin;
        li.append(i, s, b);
        return li;
      })
    );
    $('size').textContent = Math.floor(me.shown);
    $('rank').textContent = at >= 0 ? `Rank ${at + 1} of ${r.length}` : '';
    Draw.sonar(sg, 300, world, me.dead ? null : me);
  }

  /* ---------- loop ---------- */
  // Add n sparkles at a point.
  function puff(x, y, img, n, sp, s) {
    n *= CFG.look.sparkles;

    for (let i = 0; i < n && parts.length < 500; i++) {
      const a = Math.random() * TAU;
      const v = Math.random() * sp;
      parts.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.5 + Math.random() * 0.6,
        s: s * (0.5 + Math.random()),
        img
      });
    }
  }

  // React to what sim.js says just happened: eating and deaths.
  function events() {
    for (const v of world.events) {
      if (v.type === 'eat' && v.eel === me) {
        eatSound(v.v);

        if (v.big) {
          toast(`Lanternfish caught, +${v.v}`);
        }
      }

      if (v.type === 'death') {
        const e = v.eel;
        const o = {};
        const img = Draw.A.skins[e.skin].glow;
        if (Math.hypot(e.x - cam.x, e.y - cam.y) < 2200) {
          for (let d = 0; d < e.len; d += Math.max(24, e.len / 60)) {
            e.at(d, o);
            puff(o.x, o.y, img, 1, 70, e.r * 0.45);
          }
        }

        if (e === me) {
          state = 'dying';
          diedAt = world.time;
          killer = v.by;
          tone(320, 45, 0.7, 0.14, 'triangle');
        } else if (v.by === me && me) {
          toast(`You took down ${e.name || 'a nameless eel'}`);
          tone(260, 780, 0.35, 0.09, 'triangle');
        }
      }
    }

    world.events.length = 0;
  }

  let settle = 1;
  const nearest = () =>
    world.eels.reduce(
      (a, b) =>
        !a || Math.hypot(b.x - cam.x, b.y - cam.y) < Math.hypot(a.x - cam.x, a.y - cam.y) ? b : a,
      null
    );
  // Keep the camera on your eel and zoom out as it grows.
  function camera(dt) {
    let t = me;
    if (!t) {
      if (!watch || watch.dead) {
        watch = nearest();
        settle = 0;
      }

      t = watch;
    }

    if (!t) {
      return;
    }

    // Show a fixed area of sea whatever the window shape, widening as you grow.
    const base = Math.max(W / CFG.camera.viewWidth, H / CFG.camera.viewHeight);
    const z = base / (1 + (t.r - 12) / CFG.camera.zoomOutSlowness);
    cam.zoom += (z - cam.zoom) * (1 - Math.exp(-(me ? CFG.camera.zoomSpeed : 1) * dt));

    if (t.dead) {
      return;
    }

    settle = Math.min(1, settle + dt * 0.4);
    const k = me ? 1 : 1 - Math.exp(-2.5 * settle * settle * dt);
    cam.x += (t.x - cam.x) * k;
    cam.y += (t.y - cam.y) * k;
  }

  let last = 0;
  let hudT = 0;
  let slow = 0;
  let bubbles = 0;
  // MOVE THE GAME ON by dt seconds.
  function tick(dt) {
    dt *= CFG.gameSpeed;

    if (state === 'play') {
      control();
    }

    world.focus.x = cam.x;
    world.focus.y = cam.y;
    const n = Math.max(1, Math.ceil(dt / 0.022));
    for (let i = 0; i < n; i++) {
      world.step(dt / n);
    }

    events();
    camera(dt);
    bubbles += dt;

    if (bubbles > 0.05) {
      bubbles = 0;
      const o = {};
      for (const e of world.eels) {
        if (e.boosting && Math.hypot(e.x - cam.x, e.y - cam.y) < 1400) {
          e.at(e.len * Math.random(), o);
          puff(o.x, o.y, Draw.A.skins[e.skin].glow, 1, 40, 5);
        }
      }
    }

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt * 1.1;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2;
      p.vy *= 1 - dt * 2;

      if (p.life <= 0) {
        parts[i] = parts[parts.length - 1];
        parts.pop();
      }
    }

    if (state === 'dying' && world.time - diedAt > CFG.death.menuDelay) {
      showResult();
    }

    hudT += dt;

    if (hudT > 0.2) {
      hudT = 0;
      board();
    } else if (me) {
      $('size').textContent = Math.floor(me.shown);
    }
  }

  // THE MAIN LOOP. requestAnimationFrame asks the browser to call it again for
  // the next picture, so it repeats for as long as the page is open.
  function frame(now) {
    const raw = (now - last) / 1000;
    last = now;
    const dt = clamp(raw, 0.001, 0.05);
    tick(dt); // change the numbers
    Draw.scene(g, W, H, cam, world, parts); // paint them on the canvas

    if (state === 'menu') {
      preview();
    }

    // Drop resolution on machines that cannot keep up.
    // ignore one-off hitches
    if (raw < 0.1) {
      slow = slow * 0.985 + raw * 0.015;
    }

    if (slow > 0.024 && quality > 0.5 && density() > 1) {
      quality *= 0.85;
      slow = 0.0167;
      const w = W;
      resize();
      cam.zoom *= W / w;
    }

    requestAnimationFrame(frame);
  }

  cam.zoom = Math.max(W / CFG.camera.viewWidth, H / CFG.camera.viewHeight) * 0.8;
  const first = world.ranking()[2];
  cam.x = first.x;
  cam.y = first.y;
  requestAnimationFrame(t => {
    last = t;
    frame(t);
  });
  window.Glowfin = {
    world,
    cam,
    get me() {
      return me;
    },
    get state() {
      return state;
    },
    get quality() {
      return quality;
    }
  }; // for tests and tinkering
})();
