/* ============================================================
   SIM.JS: THE RULES OF THE GAME (nothing is drawn here)

   Everything in the game is just numbers: each eel has an x, a y, an
   angle and a size. This file changes those numbers a little, about
   60 times a second. render.js then reads them and draws the picture.

   To tweak the game, change settings.js, not this file.
   Start reading at step() near the bottom: it runs one moment of the game.

   Words used below
     mass   an eel's size, the score you see
     ang    the direction an eel faces, as an angle in radians
     want   the direction it is trying to turn to
     dt     seconds since the last update (about 0.016)
     r      thickness (radius) of an eel
   ============================================================ */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const CFG = typeof SETTINGS !== 'undefined' ? SETTINGS : require('./settings.js'); // see settings.js
  const NAMES = CFG.bots.names;
  const WORLD_R = CFG.world.radius;
  const SPEED = CFG.movement.speed;
  const BOOST_SPEED = CFG.movement.boostSpeed;
  const MIN_BOOST_MASS = CFG.boost.minSize;

  // Internal values. Changing these can break things.
  const SP = 9; // distance between body points
  const BCELL = 108; // size of a square in the body lookup grid
  const FCELL = 150; // size of a square in the food lookup grid
  const HALF = WORLD_R + 300;
  const BCOLS = Math.ceil((HALF * 2) / BCELL);
  const FCOLS = Math.ceil((HALF * 2) / FCELL);

  // Small helpers: a random number from a to b, a random list item, keep v
  // between a and b, and the shortest turn from angle a to angle b.
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function angDiff(a, b) {
    let d = (b - a) % TAU;
    if (d > Math.PI) {
      d -= TAU;
    } else if (d < -Math.PI) {
      d += TAU;
    }

    return d;
  }

  // How long, how thick and how quick to turn an eel of a given size is.
  const lengthFor = m => CFG.eel.baseLength + CFG.eel.lengthGain * Math.pow(m, CFG.eel.lengthCurve);
  const radiusFor = m =>
    Math.min(
      CFG.eel.maxThickness,
      CFG.eel.baseThickness + CFG.eel.thicknessGain * Math.pow(m, CFG.eel.thicknessCurve)
    );
  const turnFor = r => CFG.movement.turnSpeed / (1 + (r - 12) * CFG.movement.bigTurnPenalty);
  // Body is full width for most of its length and narrows to a tail.
  function taper(d, len) {
    const t = (len - d) / Math.min(len * CFG.eel.tailLength, 420);
    return t >= 1
      ? 1
      : CFG.eel.tailThickness +
          (1 - CFG.eel.tailThickness) * Math.sin((Math.max(0, t) * Math.PI) / 2);
  }

  // A dead eel breaks up from head to tail; u is 0 at the head, 1 at the tail.
  const dissolveAt = u => u * CFG.death.breakUpTime;

  // Mostly small orbs, some medium, and a few big ones worth a detour.
  function foodValue() {
    const u = Math.random();
    const F = CFG.food;
    return u < F.smallChance
      ? rand(...F.smallValue)
      : u < F.smallChance + F.mediumChance
        ? rand(...F.mediumValue)
        : rand(...F.bigValue);
  }

  const MX = [];
  const MY = [];
  const BEND = [];
  const SUM = [];
  const OX = [];
  const OY = []; // scratch space for follow()

  /* ---------- one eel ---------- */
  // Which body stripe is at distance d behind the head (same sizes as in eel() in render.js).
  function bandAt(e, d) {
    return (
      Math.floor(d / Math.max(5, e.r * 0.36, e.len / 4000) / 6) %
      CFG.look.skins[e.skin].bands.length
    );
  }

  class Eel {
    constructor(id, x, y, ang, mass, skin, name) {
      this.id = id;
      this.x = x;
      this.y = y;
      this.ang = ang;
      this.want = ang;
      this.mass = mass;
      this.shown = mass;
      this.skin = skin;
      this.name = name;
      this.boostWanted = false;
      this.boosting = false;
      this.glow = 0;
      this.speed = SPEED;
      this.turning = 0;
      this.dead = false;
      this.kills = 0;
      this.age = 0;
      this.dropAcc = 0;
      this.gulp = 0;
      this.gulpTo = 0;
      this.bulges = [];
      this.diedAt = 0;
      this.isPlayer = false;
      this.ai = null;
      this.px = [];
      this.py = []; // points along the path the head swam, newest first
      this.pd = []; // how far behind the head each of those points is
      this.len = lengthFor(mass);
      this.resize();
    }

    // Work out thickness from the eel's size. (Length changes gradually, in move().)
    resize() {
      this.r = radiusFor(this.shown);
    }

    // Give a new eel a starting body behind its head (wiggly for bots).
    layPath(wiggly) {
      this.len = lengthFor(this.shown);
      const n = Math.ceil(this.len / SP) + 26;
      const bx = [];
      const by = [];
      let x = this.x;
      let y = this.y;
      let a = this.ang + Math.PI;
      let w = 0;
      const lim = (0.75 * SP * turnFor(this.r)) / SPEED;
      for (let i = 0; i < n; i++) {
        if (wiggly) {
          w = clamp(w + rand(-0.03, 0.03), -lim, lim);

          if (Math.hypot(x, y) > WORLD_R - 250) {
            w = Math.sign(angDiff(a, Math.atan2(-y, -x)) || 1) * lim;
          }

          a += w;
        }

        x += Math.cos(a) * SP;
        y += Math.sin(a) * SP;
        bx.push(x);
        by.push(y);
      }

      this.px = bx;
      this.py = by;
      this.measure();
    }

    // Fill in pd: walk down the body adding up distances from the head.
    measure() {
      const { px, py, pd } = this;
      let x = this.x;
      let y = this.y;
      let d = 0;
      pd.length = px.length;

      for (let i = 0; i < px.length; i++) {
        d += Math.hypot(px[i] - x, py[i] - y);
        pd[i] = d;
        x = px[i];
        y = py[i];
      }
    }

    // Lay down the path the head just swam, and tighten bends a little.
    // The body lies on this path, so it can never crumple however long it is.
    // moved: how far the head went. slack: how much of that the tail may lose.
    follow(moved, slack) {
      const { px, py, pd } = this;
      if (Math.hypot(this.x - px[0], this.y - py[0]) >= SP) {
        px.unshift(this.x);
        py.unshift(this.y);
      }

      this.measure();
      // Forget old path, but keep some beyond the tail so its tip stays smooth.
      const k = Math.max(1, Math.round(this.r / SP));
      const spare = 4 + k * 4;
      let n = px.length;
      while (n > spare && pd[n - spare] > this.len) {
        n--;
      }

      px.length = py.length = pd.length = n;

      // Every point drifts towards the straight line between its neighbours on
      // either side. On a circle that means inwards; on a straight, nowhere.
      const tight = this.r * CFG.movement.tightestCircle;
      const ease = this.r * 1.5;
      const M = CFG.movement;
      const drag = M.bodyDrag + (M.boostBodyDrag - M.bodyDrag) * this.glow;
      const pull = 11 * drag * moved;
      let body = 1;
      // last point of the visible body
      while (body < n - 1 && pd[body] < this.len) {
        body++;
      }

      const before0 = pd[body];
      for (let i = 0; i < n; i++) {
        OX[i] = px[i];
        OY[i] = py[i];
      }

      // A strong pull on a small eel is done in a few gentle passes, to stay smooth.
      const passes = clamp(Math.ceil(pull / (SP * SP * k * k) / 0.4), 1, 5);
      // Bigger eels make bigger curves, which need a stronger pull to straighten.
      const straighten = (M.straighten * this.r) / 12;
      for (let pass = 0; pass < passes; pass++) {
        if (pass) {
          this.measure();
        }

        let lost = 0;
        SUM[k - 1] = 0;

        for (let i = k; i < n - k; i++) {
          const a = i - k;
          const b = i + k;
          const before = pd[i] - pd[a];
          const after = pd[b] - pd[i];
          const t = before / (before + after || 1);
          const dx = (MX[i] = px[a] + (px[b] - px[a]) * t - px[i]);
          const dy = (MY[i] = py[a] + (py[b] - py[a]) * t - py[i]);
          // bend = 1 / size of the circle this spot is part of; + is left, - is right
          BEND[i] =
            ((2 * Math.hypot(dx, dy)) / (before * after || 1)) *
            Math.sign(dx * (py[b] - py[a]) - dy * (px[b] - px[a]));
          SUM[i] = SUM[i - 1] + BEND[i];
        }

        for (let i = k; i < n - k; i++) {
          // Small loops stop shrinking, but a corner sharper than the average
          // bend around it may always relax.
          const from = Math.max(k, i - k * 3);
          const to = Math.min(n - k - 1, i + k * 3);
          const bend = Math.abs(BEND[i]);
          const around = Math.abs(SUM[to] - SUM[from - 1]) / (to - from + 1) + 1e-9;
          const room = clamp((1 / around - tight) / ease, 0, 1);
          const corner = bend * tight > 0.5 ? clamp((bend / around - 1.3) * 2, 0, 1) : 0;
          // 0 on a tight circle, rising to 1 on a wide, gentle curve.
          const gentle = clamp((1 / around - tight * 1.5) / (tight * 2), 0, 1);
          const share =
            Math.min(
              0.4,
              (pull * (1 + straighten * gentle)) /
                passes /
                ((pd[i] - pd[i - k]) * (pd[i + k] - pd[i]) || 1)
            ) * Math.max(room, corner);
          MX[i] *= share;
          MY[i] *= share;

          if (pd[i] < this.len) {
            lost += Math.hypot(MX[i], MY[i]) * bend * (pd[i] - pd[i - 1]);
          }
        }

        // Tightening shortens the path, which slows the tail. Never take more than allowed.
        const most = slack / passes;
        const scale = lost > most ? most / lost : 1;
        for (let i = k; i < n - k; i++) {
          px[i] += MX[i] * scale;
          py[i] += MY[i] * scale;
        }
      }

      // Iron out wobble between neighbouring points. Comparing each point's offset
      // with its neighbours' offsets leaves real curves alone.
      for (let i = 1; i < n - 1; i++) {
        MX[i] = (px[i - 1] + px[i + 1]) / 2 - px[i];
        MY[i] = (py[i - 1] + py[i + 1]) / 2 - py[i];
      }

      for (let i = 2; i < n - 2; i++) {
        px[i] += 0.15 * (MX[i] - (MX[i - 1] + MX[i + 1]) / 2);
        py[i] += 0.15 * (MY[i] - (MY[i - 1] + MY[i + 1]) / 2);
      }

      // Check how much shorter the body really got. If it is too much, undo part of
      // the change, so the tail keeps moving.
      let now = Math.hypot(px[0] - this.x, py[0] - this.y);
      for (let i = 1; i <= body; i++) {
        now += Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]);
      }

      if (before0 - now > slack) {
        const keep = slack / (before0 - now);
        for (let i = 0; i < n; i++) {
          px[i] = OX[i] + (px[i] - OX[i]) * keep;
          py[i] = OY[i] + (py[i] - OY[i]) * keep;
        }
      }

      // Points that have ended up nearly on top of each other are merged.
      let w = 1;
      let bodyNow = 0;
      for (let i = 1; i < n; i++) {
        if (i === n - 1 || Math.hypot(px[i] - px[w - 1], py[i] - py[w - 1]) > SP * 0.45) {
          px[w] = px[i];
          py[w] = py[i];
          w++;
        }

        if (i === body) {
          bodyNow = w - 1;
        }
      }

      px.length = py.length = w;
      this.measure();
      // Merging can shorten the path a touch more. Then the eel gets shorter instead of
      // its tail stopping, and move() lets it grow back.
      const extra = before0 - pd[bodyNow] - slack;
      if (extra > 0) {
        this.len -= extra;
      }
    }

    // Point at distance d behind the head.
    at(d, out) {
      const pd = this.pd;
      let lo = 0;
      let hi = pd.length - 1;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (pd[m] < d) {
          lo = m + 1;
        } else {
          hi = m;
        }
      }

      const ax = lo ? this.px[lo - 1] : this.x;
      const ay = lo ? this.py[lo - 1] : this.y;
      const from = lo ? pd[lo - 1] : 0;
      const t = clamp((d - from) / (pd[lo] - from || 1), 0, 1);
      out.x = ax + (this.px[lo] - ax) * t;
      out.y = ay + (this.py[lo] - ay) * t;
      return out;
    }
  }

  class World {
    constructor(opts) {
      opts = opts || {};
      this.R = WORLD_R;
      this.botCount = opts.bots === undefined ? CFG.world.bots : opts.bots;
      this.foodTarget = opts.food === undefined ? CFG.world.food : opts.food;
      this.skins = opts.skins || CFG.look.skins.length;
      this.time = 0;
      this.nextId = 1;
      this.eels = [];
      this.byId = new Map();
      this.player = null;
      this.food = [];
      this.groundCount = 0;
      this.eating = [];
      this.fading = [];
      this.darters = [];
      this.fcells = Array.from({ length: FCOLS * FCOLS }, () => []);
      this.fsum = new Float32Array(FCOLS * FCOLS);
      this.head = new Int32Array(BCOLS * BCOLS);
      this.cap = 1 << 16;
      this.nxt = new Int32Array(this.cap);
      this.bx = new Float32Array(this.cap);
      this.by = new Float32Array(this.cap);
      this.br = new Float32Array(this.cap);
      this.bd = new Float32Array(this.cap);
      this.bid = new Int32Array(this.cap);
      this.bn = 0;
      this.events = [];
      this.respawns = [];
      this.focus = { x: 0, y: 0 };
      this.stats = { deaths: 0, wall: 0 };

      for (let i = 0; i < this.foodTarget; i++) {
        this.spawnFood();
      }

      for (let i = 0; i < CFG.world.lanternfish; i++) {
        this.spawnDarter();
      }

      for (let i = 0; i < this.botCount; i++) {
        // A few giants, a middle class, and plenty of small fry.
        const u = i / this.botCount;
        const C = CFG.world;
        const large = C.giantShare + C.largeShare;
        const m = rand(
          ...(u < C.giantShare
            ? C.giantSize
            : u < large
              ? C.largeSize
              : u < large + C.mediumShare
                ? C.mediumSize
                : C.smallSize)
        );
        this.spawnBot(m, true);
      }

      this.buildGrid();
    }

    /* ---------- plankton ---------- */
    // Which square of the food grid a position is in. The grid lets us check
    // only nearby food instead of all of it.
    fcell(x, y) {
      return (
        clamp(((y + HALF) / FCELL) | 0, 0, FCOLS - 1) * FCOLS +
        clamp(((x + HALF) / FCELL) | 0, 0, FCOLS - 1)
      );
    }

    // Put one orb in the sea. v is its value; loot is true for remains.
    addFood(x, y, v, hue, loot) {
      const c = this.fcell(x, y);
      const f = {
        x,
        y,
        v,
        hue,
        loot,
        c,
        seed: Math.random() * 1000,
        born: this.time,
        by: null,
        t: 0
      };
      this.food.push(f);
      f.i = this.food.length - 1;

      // food from eels has a hue below 0
      if (hue >= 0) {
        this.groundCount++;
      }

      this.fcells[c].push(f);
      this.fsum[c] += v;
      return f;
    }

    // Take an orb out of the sea.
    removeFood(f) {
      if (f.hue >= 0) {
        this.groundCount--;
      }

      const last = this.food.pop();
      if (last !== f) {
        this.food[f.i] = last;
        last.i = f.i;
      }

      const cell = this.fcells[f.c];
      const k = cell.indexOf(f);
      cell[k] = cell[cell.length - 1];
      cell.pop();
      this.fsum[f.c] = cell.length ? this.fsum[f.c] - f.v : 0;
    }

    // Add one ordinary orb at a random place, sometimes next to another one.
    spawnFood() {
      const a = Math.random() * TAU;
      const r = Math.sqrt(Math.random()) * (WORLD_R - 60);
      let x = Math.cos(a) * r;
      let y = Math.sin(a) * r;
      if (Math.random() < CFG.food.patchChance && this.food.length) {
        // loose patches
        const n = this.food[(Math.random() * this.food.length) | 0];
        const nx = n.x + rand(-1, 1) * CFG.food.patchSize;
        const ny = n.y + rand(-1, 1) * CFG.food.patchSize;
        if (Math.hypot(nx, ny) < WORLD_R - 60) {
          x = nx;
          y = ny;
        }
      }

      this.addFood(x, y, foodValue(), (Math.random() * CFG.look.foodColours.length) | 0, false);
    }

    // Add one lanternfish, the little fish that swims away from you.
    spawnDarter() {
      const a = Math.random() * TAU;
      const r = Math.sqrt(Math.random()) * WORLD_R * 0.9;
      this.darters.push({
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        ang: Math.random() * TAU,
        hue: (Math.random() * CFG.look.foodColours.length) | 0,
        seed: Math.random() * 100
      });
    }

    /* ---------- eels ---------- */
    // Put an eel into the game.
    add(e) {
      this.eels.push(e);
      this.byId.set(e.id, e);
      return e;
    }

    // Find an empty place to appear, away from other eels.
    openSpot(clear, avoid, spread) {
      let best = { x: 0, y: 0 };
      let bs = -1;
      for (let i = 0; i < 24; i++) {
        const a = Math.random() * TAU;
        const r = Math.sqrt(Math.random()) * WORLD_R * (spread || 0.86);
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (avoid && Math.hypot(x - this.focus.x, y - this.focus.y) < avoid) {
          continue;
        }

        let d = 1e9;
        for (const e of this.eels) {
          for (let k = 0; k < e.px.length; k += 8) {
            d = Math.min(d, Math.hypot(e.px[k] - x, e.py[k] - y));
          }

          d = Math.min(d, Math.hypot(e.x - x, e.y - y));
        }

        if (d > bs) {
          bs = d;
          best = { x, y };
        }

        if (d > clear) {
          break;
        }
      }

      return best;
    }

    // Create a computer eel. The ai part holds its personality and plans.
    spawnBot(mass, initial) {
      const p = this.openSpot(260, initial ? 0 : 1500);
      const e = new Eel(
        this.nextId++,
        p.x,
        p.y,
        Math.random() * TAU,
        mass,
        (Math.random() * this.skins) | 0,
        pick(NAMES)
      );
      e.layPath(true);
      e.ai = {
        skill: rand(...CFG.bots.skill),
        aggro: Math.pow(Math.random(), 1.4),
        greed: rand(0.5, 1.4),
        think: Math.random() * 0.1,
        plan: Math.random() * 0.4,
        lapse: 0,
        mode: 'graze',
        gx: 0,
        gy: 0,
        target: 0,
        until: 0,
        rest: rand(2, 8),
        spin: Math.random() < 0.5 ? 1 : -1,
        sway: Math.random() * 10,
        rush: false,
        wind: rand(0.5, 2),
        tired: false,
        shut: 0,
        distracted: 0,
        nextLapse: rand(...CFG.bots.distractedEvery),
        alarm: false,
        switched: 0,
        noLimit: mass > 600 || Math.random() < CFG.bots.bigBotChance
      };
      return this.add(e);
    }

    // Create your eel. main.js calls this when you press Dive in.
    spawnPlayer(name, skin) {
      if (this.player && !this.player.dead) {
        return this.player;
      }

      const p = this.openSpot(380, 0, 0.65);
      const e = new Eel(
        this.nextId++,
        p.x,
        p.y,
        Math.atan2(-p.y, -p.x),
        CFG.eel.startSize,
        skin,
        name
      );
      e.isPlayer = true;
      e.layPath(false);
      this.player = e;
      return this.add(e);
    }

    // All eels, biggest first. Used for the leaderboard.
    ranking() {
      return this.eels.slice().sort((a, b) => b.mass - a.mass);
    }

    // Kill eel e and turn its body into food. by is the eel that got the kill.
    kill(e, by) {
      if (e.dead) {
        return;
      }

      e.dead = true;
      e.diedAt = this.time;
      this.fading.push(e);
      this.byId.delete(e.id);
      this.stats.deaths++;

      if (!by) {
        this.stats.wall++;
      }

      if (by) {
        by.kills++;
      }

      const n = clamp(Math.round(e.len / CFG.food.remainsSpacing), 12, CFG.food.remainsMax);
      const v = Math.max(0.7, (e.mass * CFG.food.remainsShare) / n);
      const o = {};
      for (let i = 0; i < n; i++) {
        e.at((e.len * (i + 0.5)) / n, o);
        const x = o.x + rand(-1, 1) * e.r * CFG.food.remainsSpread;
        const y = o.y + rand(-1, 1) * e.r * CFG.food.remainsSpread;
        const d = Math.hypot(x, y);
        const k = d > WORLD_R - 30 ? (WORLD_R - 30) / d : 1;
        const u = Math.random();
        const f = this.addFood(x * k, y * k, v * (0.4 + 1.8 * u * u), -1 - e.skin, true);
        // Released as the dissolve passes this part of the body, drifting out to rest.
        f.born = this.time + dissolveAt((i + 0.5) / n) + 0.04;
        f.sx = o.x;
        f.sy = o.y;
        f.band = bandAt(e, (e.len * (i + 0.5)) / n);
      }

      this.events.push({ type: 'death', eel: e, by });

      if (!e.isPlayer) {
        this.respawns.push(this.time + rand(...CFG.bots.respawnDelay));
      }
    }

    /* ---------- body grid ---------- */
    // Note where every piece of every body is, so crashes are quick to check.
    buildGrid() {
      this.head.fill(-1);
      // How many squares away to look for bodies: 1, or more while a really thick eel is around.
      const thickest = this.eels.reduce((most, e) => Math.max(most, e.r), 0);
      this.look = Math.ceil(Math.max(1, thickest * 2 + 8) / BCELL);
      let n = 0;
      for (const e of this.eels) {
        const last = e.px.length;
        const every = e.r * 0.5;
        let next = 0;
        for (let i = 0; i <= last; i++) {
          const x = i ? e.px[i - 1] : e.x;
          const y = i ? e.py[i - 1] : e.y;
          const d = i ? e.pd[i - 1] : 0;
          if (d < next) {
            continue;
          }

          next = d + every;

          if (d > e.len || n >= this.cap) {
            break;
          }

          const c =
            clamp(((y + HALF) / BCELL) | 0, 0, BCOLS - 1) * BCOLS +
            clamp(((x + HALF) / BCELL) | 0, 0, BCOLS - 1);
          this.bx[n] = x;
          this.by[n] = y;
          this.br[n] = e.r * taper(d, e.len);
          this.bd[n] = d;
          this.bid[n] = e.id;
          this.nxt[n] = this.head[c];
          this.head[c] = n++;
        }
      }

      this.bn = n;
    }

    // Gap to the closest foreign body near (x, y); hitId is set to its owner.
    // unseen: an eel whose newest stretch of body should be overlooked (see thinkBot).
    gap(x, y, self, unseen) {
      const look = this.look;
      let best = BCELL * look;
      this.hitId = 0;
      const cx = ((x + HALF) / BCELL) | 0;
      const cy = ((y + HALF) / BCELL) | 0;
      const x0 = Math.max(0, cx - look);
      const x1 = Math.min(BCOLS - 1, cx + look);
      const y0 = Math.max(0, cy - look);
      const y1 = Math.min(BCOLS - 1, cy + look);
      for (let j = y0; j <= y1; j++) {
        for (let i = x0; i <= x1; i++) {
          for (let p = this.head[j * BCOLS + i]; p >= 0; p = this.nxt[p]) {
            if (
              this.bid[p] === self ||
              (this.bid[p] === unseen && this.bd[p] < CFG.bots.unseenLength)
            ) {
              continue;
            }

            const dx = this.bx[p] - x;
            const dy = this.by[p] - y;
            const lim = best + this.br[p];
            const d2 = dx * dx + dy * dy;
            if (lim > 0 && d2 < lim * lim) {
              best = Math.sqrt(d2) - this.br[p];
              this.hitId = this.bid[p];
            }
          }
        }
      }

      return best;
    }

    /* ---------- bot brains ---------- */
    // How many bots are attacking eel o right now.
    hunters(o) {
      let n = 0;
      for (const e of this.eels) {
        if (e.ai && e.ai.target === o.id && (e.ai.mode === 'cut' || e.ai.mode === 'coil')) {
          n++;
        }
      }

      return n;
    }

    // A bot decides WHAT to do, a few times a second. Three modes:
    // 'graze' (eat), 'cut' (swerve in front of someone), 'coil' (circle them).
    planBot(e) {
      const ai = e.ai;
      const t = this.time;
      if (t > ai.nextLapse) {
        ai.distracted = t + rand(...CFG.bots.distractedTime);
        ai.nextLapse = ai.distracted + rand(...CFG.bots.distractedEvery);
      }

      if (Math.random() < CFG.bots.mistakes * (1 - ai.skill)) {
        ai.lapse = t + rand(0.15, 0.45);
      }

      if ((ai.mode === 'cut' || ai.mode === 'coil') && t < ai.until && this.byId.has(ai.target)) {
        return;
      }

      if (ai.mode === 'cut' || ai.mode === 'coil') {
        ai.rest = t + rand(...CFG.bots.restBetweenHunts) * (1.3 - ai.aggro);
      }

      ai.mode = 'graze';
      ai.rush = false;

      if (
        t > ai.rest &&
        e.mass > 40 &&
        Math.random() < CFG.bots.huntChance + ai.aggro * CFG.bots.aggression
      ) {
        let best = null;
        let bs = 0;
        for (const o of this.eels) {
          if (o === e || o.age < 4 || (o.isPlayer && this.hunters(o) >= CFG.bots.maxHunters)) {
            continue;
          }

          const d = Math.hypot(o.x - e.x, o.y - e.y);
          if (d > CFG.bots.huntRange) {
            continue;
          }

          const s =
            (1 - d / (CFG.bots.huntRange + 100)) * (0.6 + Math.random()) * (o.mass > 30 ? 1 : 0.4);
          if (s > bs) {
            bs = s;
            best = o;
          }
        }

        if (best) {
          const d = Math.hypot(best.x - e.x, best.y - e.y);
          ai.target = best.id;

          if (
            e.len > CFG.bots.circleMinLength &&
            best.len < e.len * 0.6 &&
            d < 620 &&
            Math.random() < CFG.bots.circleChance
          ) {
            ai.mode = 'coil';
            ai.until = t + rand(...CFG.bots.circleTime);
            ai.began = t;
            ai.swept = 0;
            ai.bearing = Math.atan2(e.y - best.y, e.x - best.x);
            const c = Math.cos(e.ang) * (best.y - e.y) - Math.sin(e.ang) * (best.x - e.x);
            ai.spin = c > 0 ? 1 : -1;
            return;
          }

          if (d < CFG.bots.cutInRange) {
            ai.mode = 'cut';
            ai.until = t + rand(...CFG.bots.cutInTime);
            return;
          }
        }
      }

      // Richest reachable patch of plankton, preferring what lies ahead.
      const cx = ((e.x + HALF) / FCELL) | 0;
      const cy = ((e.y + HALF) / FCELL) | 0;
      const reach = 6;
      let bc = -1;
      let bs = 0;
      for (let j = Math.max(0, cy - reach); j <= Math.min(FCOLS - 1, cy + reach); j++) {
        for (let i = Math.max(0, cx - reach); i <= Math.min(FCOLS - 1, cx + reach); i++) {
          const v = this.fsum[j * FCOLS + i];
          if (v <= 0) {
            continue;
          }

          const dx = (i + 0.5) * FCELL - HALF - e.x;
          const dy = (j + 0.5) * FCELL - HALF - e.y;
          const d = Math.hypot(dx, dy);
          const fwd = (dx * Math.cos(e.ang) + dy * Math.sin(e.ang)) / (d || 1);
          const s = (v / (d + 170)) * (1.35 + fwd) * rand(0.75, 1.25);
          if (s > bs) {
            bs = s;
            bc = j * FCOLS + i;
          }
        }
      }

      if (bc >= 0 && this.fcells[bc].length) {
        const cell = this.fcells[bc];
        let f = cell[0];
        let fs = -1;
        for (const g of cell) {
          const s = g.v / (Math.hypot(g.x - e.x, g.y - e.y) + 60);
          if (s > fs) {
            fs = s;
            f = g;
          }
        }

        ai.gx = f.x;
        ai.gy = f.y;
        const d = Math.hypot(f.x - e.x, f.y - e.y);
        // Sprint for remains and good patches, harder when others are racing for them.
        const prize = this.fsum[bc] * ai.greed;
        const cost = (d / BOOST_SPEED) * (CFG.boost.burn + e.mass * CFG.boost.burnBySize);
        ai.rush = d > 70 && e.mass > 18 && prize > Math.max(CFG.bots.sprintForFood, cost * 3);
      } else {
        ai.gx = 0;
        ai.gy = 0;
      }
    }

    // A bot decides WHERE to steer. It imagines swimming in 17 directions and
    // picks the one that heads for its goal without hitting anything.
    thinkBot(e) {
      const ai = e.ai;
      const t = this.time;
      let goal = Math.atan2(ai.gy - e.y, ai.gx - e.x);
      let boost = ai.rush;
      let weight = 1;
      const tgt = this.byId.get(ai.target);
      if (ai.mode === 'cut' && tgt) {
        const d = Math.hypot(tgt.x - e.x, tgt.y - e.y);
        const lead = 70 + tgt.r * 3 + d * 0.55;
        goal = Math.atan2(
          tgt.y + Math.sin(tgt.ang) * lead - e.y,
          tgt.x + Math.cos(tgt.ang) * lead - e.x
        );
        // Once level with the target's nose, swing across it.
        const ahead = (e.x - tgt.x) * Math.cos(tgt.ang) + (e.y - tgt.y) * Math.sin(tgt.ang);
        const side = (e.y - tgt.y) * Math.cos(tgt.ang) - (e.x - tgt.x) * Math.sin(tgt.ang);
        if (ahead > tgt.r * 1.5 && Math.abs(side) < 260) {
          goal = tgt.ang - Math.sign(side) * 1.25;
        }

        boost = d < 420 && e.mass > 30;
        weight = 1.5;

        if (d > 650) {
          ai.until = 0;
        }
      } else if (ai.mode === 'coil' && tgt) {
        // Circle where the target is heading: sprint the first lap shut, then
        // tighten the ring until they run out of room.
        const cx = tgt.x + Math.cos(tgt.ang) * tgt.speed * 0.25;
        const cy = tgt.y + Math.sin(tgt.ang) * tgt.speed * 0.25;
        const dx = e.x - cx;
        const dy = e.y - cy;
        const d = Math.hypot(dx, dy);
        const at = Math.atan2(dy, dx);
        ai.swept += angDiff(ai.bearing, at) * ai.spin;
        ai.bearing = at;
        const closed = ai.swept > TAU * 0.8;
        const wide = clamp((e.len / TAU) * 0.8, 105, 300) + tgt.r;
        if (closed && !ai.shut) {
          ai.shut = t;
        }

        if (!closed) {
          ai.shut = 0;
        }

        const ring = Math.max(
          e.r * 2.2 + tgt.r + 25,
          wide * (closed ? 1 - CFG.bots.circleTighten * (t - ai.shut) : 1)
        );
        goal = at + ai.spin * (Math.PI / 2 + clamp(((d - ring) / ring) * 1.4, -0.8, 1.1));
        boost = e.mass > 60 && (!closed || tgt.boosting);
        weight = 1.8;

        // they got away
        if (!closed && t - ai.began > 6) {
          ai.until = 0;
        }

        if (d > 800) {
          ai.until = 0;
        }
      } else {
        goal += Math.sin(t * 1.3 + ai.sway) * 0.22;
      }

      const near = [];
      for (const o of this.eels) {
        if (o === e) {
          continue;
        }

        const dx = o.x - e.x;
        const dy = o.y - e.y;
        if (dx * dx + dy * dy < 270400) {
          near.push(o);
        }
      }

      // Try a fan of headings and roll each one forward.
      const dull = t < ai.lapse;
      const fooled = t < ai.distracted;
      const unseen = fooled && this.player ? this.player.id : 0;
      const v = boost ? BOOST_SPEED : Math.max(SPEED, e.speed * 0.8);
      const w = turnFor(e.r);
      const reach =
        (CFG.bots.dodgeRange + e.r * 8) *
        (0.65 + 0.5 * ai.skill) *
        (boost ? 1.5 : 1 + (v / SPEED - 1) * 0.3) *
        (dull ? 0.35 : 1);
      const step = 15 + e.r * 0.45;
      const steps = Math.ceil(reach / step);
      const h = step / v;
      const lag = 1 - Math.exp(-CFG.bots.smoothness * 2 * h);
      const hard = e.r * 0.55 + 4;
      const margin = e.r * 0.4 + 14 + CFG.bots.caution * ai.skill;
      let bestA = e.want;
      let bestS = -1e9;
      let bestFree = 0;
      let blocked = false;
      for (let k = -8; k <= 8; k++) {
        const a = e.ang + (k * Math.PI) / 8;
        let x = e.x;
        let y = e.y;
        let g = e.ang;
        let turning = e.turning;
        let free = 1;
        let soft = 0;
        for (let s = 1; s <= steps; s++) {
          turning += (clamp(angDiff(g, a) * 5, -w, w) - turning) * lag; // same easing as in move()
          g += turning * h;
          x += Math.cos(g) * step;
          y += Math.sin(g) * step;

          if (Math.hypot(x, y) > WORLD_R - e.r - 50) {
            free = (s - 1) / steps;
            break;
          }

          const gp = this.gap(x, y, e.id, unseen);
          if (gp < hard) {
            free = (s - 1) / steps;
            break;
          }

          if (gp < hard + margin) {
            soft += ((1 - (gp - hard) / margin) * 0.7) / (s + 1);
          }

          if (!dull) {
            for (const o of near) {
              // did not see you coming
              if (fooled && o.isPlayer) {
                continue;
              }

              // Everything between a rival's nose now and then will be body.
              const ca = Math.cos(o.ang);
              const sa = Math.sin(o.ang);
              const run = o.speed * Math.min(h * s, 0.8);
              const along = clamp((x - o.x) * ca + (y - o.y) * sa, 0, run);
              const lim = o.r + e.r + 26;
              const dx = o.x + ca * along - x;
              const dy = o.y + sa * along - y;
              const d2 = dx * dx + dy * dy;
              if (d2 < lim * lim) {
                soft +=
                  ((ai.mode !== 'graze' && o === tgt ? 0.3 : 1.5) * (1.3 - Math.sqrt(d2) / lim)) /
                  Math.sqrt(s);
              }
            }
          }
        }

        const score =
          Math.cos(angDiff(goal, a)) * weight -
          (free < 1 ? 2 + (1 - free) * 9 : 0) -
          soft * 1.6 -
          Math.abs(k) * 0.03 +
          0.25 * Math.cos(angDiff(e.want, a)); // stick with the current plan unless another is clearly better
        if (score > bestS) {
          bestS = score;
          bestA = a;
          bestFree = free;
        }

        if (k === 0 && (free < 1 || soft > 0.3)) {
          blocked = true;
        }
      }

      e.want = bestFree === 1 && Math.abs(angDiff(bestA, goal)) < Math.PI / 16 ? goal : bestA;

      if (bestFree < 1) {
        boost = false;
      } else if (!boost && !dull && ai.skill > 0.5) {
        // Sprint clear when someone is trying to cut us off.
        for (const o of near) {
          if (!o.boosting || (fooled && o.isPlayer)) {
            continue;
          }

          const dx = e.x - o.x;
          const dy = e.y - o.y;
          const d = Math.hypot(dx, dy);
          if (d < 230 && (dx * Math.cos(o.ang) + dy * Math.sin(o.ang)) / (d || 1) > 0.3) {
            boost = true;
            break;
          }
        }
      }

      // Food sprints come in bursts: run out of breath, cruise, go again.
      if (ai.mode === 'graze' && ai.tired) {
        boost = false;
      }

      // Turn hard only when something is straight ahead (see move()).
      ai.alarm = blocked || bestFree < 1 || ai.mode !== 'graze';

      if (boost !== e.boostWanted && (t - ai.switched > CFG.bots.boostHold || bestFree < 0.6)) {
        e.boostWanted = boost;
        ai.switched = t;
      }
    }

    /* ---------- frame ---------- */
    // RUN ONE MOMENT OF THE GAME. Bots think, everyone moves, food is eaten,
    // crashes are checked, the dead are replaced. main.js calls this every frame.
    step(dt) {
      this.time += dt;
      const t = this.time;
      for (const e of this.eels) {
        if (!e.ai) {
          continue;
        }

        const ai = e.ai;
        ai.plan -= dt;
        ai.think -= dt;
        ai.wind = clamp(
          ai.wind + (e.boosting ? -dt : dt * CFG.bots.staminaRecovery),
          0,
          CFG.bots.stamina
        );

        if (ai.wind <= 0) {
          ai.tired = true;
        } else if (ai.wind > 0.9) {
          ai.tired = false;
        }

        if (e.ai.plan <= 0) {
          e.ai.plan = rand(0.25, 0.5);
          this.planBot(e);
        }

        if (e.ai.think <= 0) {
          e.ai.think = CFG.bots.reactionTime + 0.06 * (1 - e.ai.skill);
          this.thinkBot(e);
        }
      }

      for (const e of this.eels) {
        this.move(e, dt);
      }

      this.updateFood(dt);
      this.buildGrid();

      // Resolve against one snapshot so head-on crashes are fair to both.
      const hits = [];
      for (const e of this.eels) {
        if (Math.hypot(e.x, e.y) > WORLD_R - e.r * 0.4) {
          hits.push([e, null]);
          continue;
        }

        if (e.age < CFG.world.startSafeTime) {
          continue;
        }

        const nx = e.x + Math.cos(e.ang) * e.r * 0.35;
        const ny = e.y + Math.sin(e.ang) * e.r * 0.35;
        if (this.gap(nx, ny, e.id) < e.r * CFG.eel.crashDistance) {
          hits.push([e, this.byId.get(this.hitId) || null]);
        }
      }

      // Nose to nose, the player always wins.
      const p = this.player;
      if (p && !p.dead) {
        for (const o of this.eels) {
          if (o === p || !this.headOn(p, o)) {
            continue;
          }

          const mine = hits.findIndex(h => h[0] === p && h[1] === o);
          const theirs = hits.findIndex(h => h[0] === o);
          if (mine < 0 && theirs < 0) {
            continue;
          }

          if (theirs < 0) {
            hits.push([o, p]);
          } else {
            hits[theirs][1] = p;
          }

          if (mine >= 0) {
            hits.splice(mine, 1);
          }
        }
      }

      if (hits.length) {
        for (const [e, by] of hits) {
          this.kill(e, by);
        }

        this.eels = this.eels.filter(e => !e.dead);
      }

      for (let i = this.respawns.length - 1; i >= 0; i--) {
        if (t > this.respawns[i]) {
          this.respawns.splice(i, 1);
          this.spawnBot(
            Math.random() < CFG.bots.bigRespawnChance
              ? rand(...CFG.bots.bigRespawnSize)
              : rand(...CFG.bots.respawnSize),
            false
          );
        }
      }

      this.fading = this.fading.filter(
        e => t - e.diedAt < CFG.death.breakUpTime + CFG.death.pieceFade + 0.09
      );

      // Refill ground food. Food from eels is extra and does not count.
      for (let i = 0; i < 8 && this.groundCount < this.foodTarget; i++) {
        this.spawnFood();
      }
    }

    // True when two eels meet nose to nose.
    headOn(a, b) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const ca = Math.cos(a.ang);
      const sa = Math.sin(a.ang);
      const cb = Math.cos(b.ang);
      const sb = Math.sin(b.ang);
      // Close together, each with the other in front of it.
      return (
        d < (a.r + b.r) * 1.25 + 6 &&
        (dx * ca + dy * sa) / d > 0.35 &&
        -(dx * cb + dy * sb) / d > 0.35
      );
    }

    // Move one eel: change speed, turn towards `want`, go forward, burn size if
    // boosting, then drag the body along. Works the same for you and the bots.
    move(e, dt) {
      e.age += dt;
      e.boosting = e.boostWanted && e.mass > MIN_BOOST_MASS;
      e.speed +=
        ((e.boosting ? BOOST_SPEED : SPEED) - e.speed) *
        (1 - Math.exp(-(e.boosting ? CFG.movement.speedUp : CFG.movement.slowDown) * dt));
      e.glow +=
        ((e.boosting ? 1 : 0) - e.glow) *
        (1 - Math.exp(-(e.boosting ? CFG.boost.glowUp : CFG.boost.glowDown) * dt));
      e.gulpTo *= Math.exp(-5 * dt);
      e.gulp += (e.gulpTo - e.gulp) * (1 - Math.exp(-12 * dt));

      for (let i = e.bulges.length - 1; i >= 0; i--) {
        if ((e.bulges[i] += (260 + e.r * 9) * dt) > Math.min(e.len, 900)) {
          e.bulges.splice(i, 1);
        }
      }

      const d = angDiff(e.ang, e.want);
      const lim = turnFor(e.r) * dt;
      if (e.ai) {
        // Bots ease into and out of turns, like a hand moving a mouse.
        const most = turnFor(e.r) * (e.ai.alarm ? 1 : CFG.bots.turnEffort);
        const quick = CFG.bots.smoothness * (e.ai.alarm ? 2 : 1);
        e.turning += (clamp(d * 5, -most, most) - e.turning) * (1 - Math.exp(-quick * dt));
        e.ang += e.turning * dt;
      } else {
        e.ang += clamp(d * (1 - Math.exp(-CFG.movement.steerResponse * dt)), -lim, lim);
      }

      e.x += Math.cos(e.ang) * e.speed * dt;
      e.y += Math.sin(e.ang) * e.speed * dt;

      if (e.boosting) {
        const burn = Math.min(
          (CFG.boost.burn + e.mass * CFG.boost.burnBySize) * dt,
          e.mass - MIN_BOOST_MASS + 0.01
        );
        e.mass -= burn;
        e.dropAcc += burn * CFG.boost.dropShare;

        if (e.dropAcc > CFG.boost.dropEvery + e.mass * 0.0008) {
          const o = e.at(e.len, {});
          if (Math.hypot(o.x, o.y) < WORLD_R - 20) {
            this.addFood(o.x + rand(-6, 6), o.y + rand(-6, 6), e.dropAcc, -1 - e.skin, false).band =
              (Math.random() * CFG.look.skins[e.skin].bands.length) | 0;
          }

          e.dropAcc = 0;
        }
      }

      e.shown += (e.mass - e.shown) * (1 - Math.exp(-CFG.eel.growSpeed * dt));
      e.resize();
      // The tail gives up some speed when the eel gets longer or circles tightly,
      // but always keeps at least minTailSpeed of the head's speed.
      const moved = e.speed * dt;
      const M = CFG.movement;
      const slack = moved * (1 - M.minTailSpeed - (M.boostMinTailSpeed - M.minTailSpeed) * e.glow);
      // Growing has its own allowance, so curves keep tightening while you eat.
      const longer = Math.min(lengthFor(e.shown) - e.len, moved * M.growTailSlow);
      const left = moved * (1 - M.growMinTailSpeed) - Math.max(0, longer);
      e.len += longer;
      e.follow(moved, Math.min(slack, left));
    }

    // A mouthful widens the head a little, then travels down the body.
    swallow(e, k) {
      e.gulpTo = Math.min(1, e.gulpTo + k);
      const last = e.bulges[e.bulges.length - 1];
      if (e.bulges.length < 6 && (last === undefined || last > e.r * 5)) {
        e.bulges.push(0);
      }
    }

    // Eating: pull in orbs near each mouth, add their value, move lanternfish.
    updateFood(dt) {
      for (const e of this.eels) {
        const mx = e.x + Math.cos(e.ang) * e.r * 0.6;
        const my = e.y + Math.sin(e.ang) * e.r * 0.6;
        const reach = e.r * 1.25 + CFG.food.reach;
        const x0 = clamp(((mx - reach + HALF) / FCELL) | 0, 0, FCOLS - 1);
        const x1 = clamp(((mx + reach + HALF) / FCELL) | 0, 0, FCOLS - 1);
        const y0 = clamp(((my - reach + HALF) / FCELL) | 0, 0, FCOLS - 1);
        const y1 = clamp(((my + reach + HALF) / FCELL) | 0, 0, FCOLS - 1);
        for (let j = y0; j <= y1; j++) {
          for (let i = x0; i <= x1; i++) {
            const cell = this.fcells[j * FCOLS + i];
            for (let k = cell.length - 1; k >= 0; k--) {
              const f = cell[k];
              const dx = f.x - mx;
              const dy = f.y - my;
              if (dx * dx + dy * dy < reach * reach && this.time > f.born + 0.08) {
                this.removeFood(f);
                f.by = e;
                f.t = 0;
                f.sx = undefined;
                this.eating.push(f);
              }
            }
          }
        }

        for (let k = this.darters.length - 1; k >= 0; k--) {
          const q = this.darters[k];
          if (Math.hypot(q.x - mx, q.y - my) < e.r + 14) {
            this.darters.splice(k, 1);
            this.spawnDarter();
            e.mass += CFG.food.lanternfishValue;
            this.swallow(e, 1);
            this.events.push({
              type: 'eat',
              big: true,
              eel: e,
              v: CFG.food.lanternfishValue,
              x: q.x,
              y: q.y
            });
          }
        }
      }

      for (let k = this.eating.length - 1; k >= 0; k--) {
        const f = this.eating[k];
        const e = f.by;
        f.t += dt / CFG.food.eatTime;

        if (f.t >= 1) {
          if (!e.dead) {
            e.mass += e.ai && !e.ai.noLimit ? f.v / (1 + (e.mass / CFG.bots.sizeLimit) ** 2) : f.v;
            this.swallow(e, 0.3);

            if (e.isPlayer) {
              this.events.push({ type: 'eat', eel: e, v: f.v, x: f.x, y: f.y });
            }
          }

          this.eating[k] = this.eating[this.eating.length - 1];
          this.eating.pop();
        }
      }

      for (const q of this.darters) {
        let sp = CFG.food.lanternfishCalmSpeed;
        let turn = Math.sin(this.time * 2 + q.seed) * 1.4;
        for (const e of this.eels) {
          const dx = q.x - e.x;
          const dy = q.y - e.y;
          if (dx * dx + dy * dy < CFG.food.lanternfishFear ** 2) {
            sp = CFG.food.lanternfishSpeed;
            turn = clamp(angDiff(q.ang, Math.atan2(dy, dx)) * 6, -5, 5);
            break;
          }
        }

        if (Math.hypot(q.x, q.y) > WORLD_R - 220) {
          turn = clamp(angDiff(q.ang, Math.atan2(-q.y, -q.x)) * 8, -8, 8);
        }

        q.ang += turn * dt;
        q.x += Math.cos(q.ang) * sp * dt;
        q.y += Math.sin(q.ang) * sp * dt;
      }
    }
  }

  root.Sim = {
    World,
    Eel,
    WORLD_R,
    SPEED,
    BOOST_SPEED,
    MIN_BOOST_MASS,
    TAU,
    clamp,
    angDiff,
    taper,
    radiusFor,
    dissolveAt
  };

  if (typeof module !== 'undefined') {
    module.exports = root.Sim;
  }
})(typeof window !== 'undefined' ? window : globalThis);
