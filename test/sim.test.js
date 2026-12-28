// Run everything:  node test/sim.test.js
// One part only:   node test/sim.test.js rules | ecosystem
const assert = require('assert');
const { spawn } = require('child_process');
const { World } = require('../js/sim.js');
const { movement } = require('../js/settings.js');

function rules() {
  // Collisions: a head meeting another body dies, and drops food.
  {
    const w = new World({ bots: 0, food: 0 });
    const a = w.spawnPlayer('a', 0);
    const Eel = a.constructor;
    a.x = 0;
    a.y = 0;
    a.ang = a.want = 0;
    a.age = 5;
    a.layPath(false);
    const b = w.add(new Eel(999, 60, 90, Math.PI / 2, 60, 1, 'b'));
    b.age = 5;
    b.layPath(false);

    for (let i = 0; i < 60 && !a.dead; i++) {
      w.step(1 / 60);
    }

    assert(a.dead && !b.dead, 'the eel that ran into a body dies, the other survives');
    assert.strictEqual(b.kills, 1);
    assert(w.food.length >= 8, 'remains are left behind');
  }

  // Crossing your own body is safe; leaving the arena is not.
  {
    const w = new World({ bots: 0, food: 0 });
    const p = w.spawnPlayer('p', 0);
    p.x = p.y = 0;
    p.mass = p.shown = 800;
    p.resize();
    p.layPath(false);

    for (let i = 0; i < 600; i++) {
      p.want = p.ang + 1;
      w.step(1 / 60);
    }

    assert(!p.dead, 'coiling over yourself is safe');
    // Steer a steady circle: the body must wind inwards behind the head.
    const R = 190;
    p.x = R;
    p.y = 0;
    p.ang = p.want = Math.PI / 2;
    p.mass = p.shown = 800;
    p.resize();
    p.layPath(false);

    for (let i = 0; i < 900; i++) {
      const a = Math.atan2(p.y, p.x);
      const d = Math.hypot(p.x, p.y);
      p.want = a + Math.PI / 2 + ((d - R) / R) * 2;
      w.step(1 / 60);
    }

    const o = {};
    const ring = [0, 0.25, 0.5, 0.75, 1].map(u => {
      p.at(p.len * u, o);
      return Math.round(Math.hypot(o.x, o.y));
    });
    console.log('coil radius head to tail', ring.join(' '), 'thickness', p.r.toFixed(0));
    assert(ring[4] < ring[0] * 0.85, 'coils visibly tighten along the body');
    assert(ring[4] > ring[0] * 0.3, 'but do not collapse');
    p.x = p.y = 0;
    p.layPath(false);
    p.mass = 100;
    p.boostWanted = true;

    for (let i = 0; i < 60; i++) {
      w.step(1 / 60);
    }

    assert(p.mass < 100, 'boosting burns mass');
    p.boostWanted = false;

    for (let i = 0; i < 60 * 60 && !p.dead; i++) {
      p.want = 0;
      w.step(1 / 60);
    }

    assert(p.dead, 'the edge is deadly');
  }
}

// A wavy body must straighten out, and just as well while the eel is growing.
function curvesStraighten() {
  for (const [mass, wave, swing] of [
    [400, 500, 60],
    [3000, 1200, 120]
  ]) {
    for (const growth of [1, 1.6]) {
      const w = new World({ bots: 0, food: 0 });
      const p = w.spawnPlayer('p', 0);
      const o = {};
      p.mass = p.shown = mass;
      p.resize();
      p.x = p.y = 0;
      p.ang = 0;
      p.layPath(false);
      p.py = p.px.map(x => swing * Math.min(1, -x / 100) * Math.sin((x / wave) * Math.PI * 2));
      p.measure();
      let left = 0;
      // Swim a quarter of a body length, growing `growth` times bigger on the way.
      const steps = Math.ceil((p.len / 4 / movement.speed) * 60);
      for (let i = 0; i < steps; i++) {
        p.mass *= Math.pow(growth, 1 / steps);
        p.want = 0;
        w.step(1 / 60);
      }

      for (let d = p.x + 60; d < p.len; d += 5) {
        p.at(d, o);
        left = Math.max(left, Math.abs(o.y) / swing);
      }

      console.log(`waves left, size ${mass}, growing x${growth}: ${(left * 100).toFixed(0)}%`);
      assert(left < 0.75, `curves straighten at size ${mass}, growing x${growth}`);
    }
  }
}

// However thick an eel is, touching its side must count as a crash.
function thickEelsAreSolid() {
  for (const mass of [400, 20000, 200000]) {
    const w = new World({ bots: 0, food: 0 });
    const p = w.spawnPlayer('p', 0);
    const big = w.spawnBot(mass, true);
    big.mass = big.shown = mass;
    big.resize();
    big.x = 1500;
    big.y = 0;
    big.ang = 0;
    big.layPath(false);
    p.x = 900;
    p.y = 0;
    w.buildGrid();
    const near = w.gap(900, big.r + 5, p.id);
    const inside = w.gap(900, big.r * 0.8, p.id);
    console.log(
      `thickness ${big.r.toFixed(0)}: gap beside ${near.toFixed(0)}, inside ${inside.toFixed(0)}`
    );
    assert(Math.abs(near - 5) < big.r * 0.1 + 3, `side of an eel of size ${mass} is found`);
    assert(inside < 0, `inside of an eel of size ${mass} counts as touching`);
  }
}

// Boosted circles must shrink clearly too, for small and big eels.
function boostedCirclesShrink() {
  for (const mass of [60, 400, 3000]) {
    const w = new World({ bots: 0, food: 0 });
    const p = w.spawnPlayer('p', 0);
    const o = {};
    let cx = 0;
    let cy = 0;
    p.mass = p.shown = mass;
    p.resize();
    p.x = p.y = 0;
    p.layPath(false);
    const n = Math.ceil((p.len / 700) * 180) + 600;
    for (let i = 0; i < n; i++) {
      p.mass = mass;
      p.boostWanted = true;
      p.want = p.ang + 1.5;
      w.step(1 / 60);

      for (const f of w.food.slice()) {
        w.removeFood(f);
      }

      if (i >= n - 400) {
        cx += p.x / 400;
        cy += p.y / 400;
      }
    }

    const [head, tail] = [0, p.len].map(d => {
      p.at(d, o);
      return Math.hypot(o.x - cx, o.y - cy);
    });
    console.log(`boosted circle, size ${mass}: head ${head.toFixed(0)}, tail ${tail.toFixed(0)}`);
    assert(tail < head * 0.8, `boosted circles shrink at size ${mass}`);
  }
}

// Circling as tightly as possible, the tail slows down but never stops.
function tailKeepsMoving() {
  for (const boost of [false, true]) {
    for (const mass of [16, 100, 800, 3000]) {
      const w = new World({ bots: 0, food: 0 });
      const p = w.spawnPlayer('p', 0);
      const o = {};
      let x;
      let y;
      let slowest = 9;
      p.mass = p.shown = mass;
      p.resize();
      p.x = p.y = 0;
      p.layPath(false);

      for (let i = 0; i < 1500; i++) {
        p.mass = mass;
        p.boostWanted = boost;
        p.want = p.ang + 1.5;
        w.step(1 / 60);

        for (const f of w.food.slice()) {
          w.removeFood(f);
        }

        p.at(p.len, o);

        if (i > 60) {
          slowest = Math.min(slowest, (Math.hypot(o.x - x, o.y - y) * 60) / p.speed);
        }

        x = o.x;
        y = o.y;
      }

      assert(
        slowest > movement.growMinTailSpeed * 0.93,
        `tail of size ${mass}${boost ? ' boosting' : ''} slowed to ${slowest.toFixed(2)}`
      );
    }
  }
}

// Huge eels must stay smooth, however wildly they steer.
function bigEelsStaySmooth() {
  for (const mass of [3000, 20000]) {
    const w = new World({ bots: 0, food: 0 });
    const p = w.spawnPlayer('p', 0);
    let sharp = 0;
    let joints = 0;
    p.mass = p.shown = mass;
    p.resize();
    p.x = p.y = 0;
    p.layPath(true);

    for (let i = 0; i < 1200; i++) {
      p.mass = mass;
      p.boostWanted = i % 300 < 90;

      if (i % 40 === 0) {
        p.want = p.ang + (Math.random() - 0.5) * 6;
      }

      if (Math.hypot(p.x, p.y) > 3000) {
        p.want = Math.atan2(-p.y, -p.x);
      }

      w.step(1 / 60);

      for (const f of w.food.slice()) {
        w.removeFood(f);
      }

      if (i % 20) {
        continue;
      }

      const a = {};
      const b = {};
      const c = {};
      for (let d = 0; d + 40 < p.len; d += 20) {
        p.at(d, a);
        p.at(d + 20, b);
        p.at(d + 40, c);
        joints++;
        const ux = b.x - a.x;
        const uy = b.y - a.y;
        const vx = c.x - b.x;
        const vy = c.y - b.y;
        // turns more than 60 degrees
        if (ux * vx + uy * vy < 0.5 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) {
          sharp++;
        }
      }
    }

    assert(
      sharp / joints < 0.005,
      `size ${mass}: ${((100 * sharp) / joints).toFixed(1)}% sharp corners`
    );
  }
}

// Even the sharpest bot falls for a cut-off while distracted.
function botsCanBeTricked() {
  let fooled = 0;
  const tries = 40;
  for (let k = 0; k < tries; k++) {
    const w = new World({ bots: 0, food: 0 });
    const p = w.spawnPlayer('p', 0);
    const side = k % 2 ? 1 : -1;
    let across = false;
    let cut = false;
    for (let j = 0; j < 30; j++) {
      w.addFood(500 + j * 40, (Math.random() - 0.5) * 60, 3, 1, false);
    }

    const b = w.spawnBot(150, true);
    b.x = b.y = 0;
    b.ang = b.want = 0;
    b.age = 5;
    b.layPath(false);
    b.ai.skill = 1;
    b.ai.rest = b.ai.distracted = 1e9;
    p.mass = p.shown = 400;
    p.resize();
    p.x = 40;
    p.y = side * 75;
    p.ang = p.want = 0;
    p.age = 5;
    p.layPath(false);
    p.boostWanted = true;

    for (let i = 0; i < 240 && !p.dead && !b.dead; i++) {
      const c = Math.cos(b.ang);
      const s = Math.sin(b.ang);
      const sd = (p.y - b.y) * c - (p.x - b.x) * s;
      if ((p.x - b.x) * c + (p.y - b.y) * s > 105) {
        cut = true;
      }

      if (!cut) {
        p.want = b.ang;
      } else if (!across) {
        p.want = b.ang - side;
      }

      if (cut && !across && sd * side < 15) {
        across = true;
        p.want = p.ang;
      }

      w.step(1 / 60);
    }

    if (b.dead) {
      fooled++;
    }
  }

  console.log(`distracted bots killed by a cut-off: ${fooled} of ${tries}`);
  assert(fooled > tries * 0.4);
}

// Meeting nose to nose: the player survives, whoever is bigger.
function headOn() {
  for (const [mass, off] of [
    [20, 0],
    [900, 0],
    [900, 9],
    [5000, -9]
  ]) {
    const w = new World({ bots: 0, food: 0 });
    const p = w.spawnPlayer('p', 0);
    const Eel = p.constructor;
    p.x = -150;
    p.y = off;
    p.ang = p.want = 0;
    p.age = 5;
    p.layPath(false);
    const o = w.add(new Eel(999, 150, 0, Math.PI, mass, 1, 'o'));
    o.age = 5;
    o.layPath(false);

    for (let i = 0; i < 90 && !o.dead && !p.dead; i++) {
      w.step(1 / 60);
    }

    assert(o.dead && !p.dead && p.kills === 1, `player wins head-on against size ${mass}`);
  }
}

// A dash fades out over a moment instead of stopping dead.
function glide() {
  const w = new World({ bots: 0, food: 0 });
  const p = w.spawnPlayer('p', 0);
  p.x = -2000;
  p.y = 0;
  p.ang = p.want = 0;
  p.mass = 200;
  p.boostWanted = true;

  for (let i = 0; i < 60; i++) {
    w.step(1 / 60);
  }

  p.boostWanted = false;
  const v = [p.speed];
  for (let i = 1; i <= 90; i++) {
    w.step(1 / 60);

    if (i % 15 === 0) {
      v.push(p.speed);
    }
  }

  console.log('speed after letting go, every 0.25s:', v.map(Math.round).join(' '));
  const extra = u => (v[u] - movement.speed) / (movement.boostSpeed - movement.speed);
  assert(extra(1) > 0.1 && extra(6) < 0.1, 'speed eases back to normal');
}

// Population stays stable, bots mostly avoid walls, and giants can emerge.
function ecosystem() {
  const w = new World();
  const mins = 5;
  const n = mins * 3600;
  const modes = {};
  const log = [];
  let worst = 0;
  let total = 0;
  let life = 0;
  let dead = 0;
  let boosting = 0;
  let coils = 0;
  let shut = 0;
  let coilKills = 0;
  let seen = 0;
  for (let i = 0; i < n; i++) {
    const t = process.hrtime.bigint();
    w.step(1 / 60);
    const ms = Number(process.hrtime.bigint() - t) / 1e6;
    worst = Math.max(worst, ms);
    total += ms;

    for (const e of w.eels) {
      seen++;

      if (e.boosting) {
        boosting++;
      }

      if (e.ai.mode === 'coil') {
        coils++;

        if (e.ai.shut) {
          shut++;
        }
      }
    }

    for (const v of w.events) {
      if (v.type === 'death') {
        if (v.by && v.by.ai.mode === 'coil' && v.by.ai.target === v.eel.id) {
          coilKills++;
        }

        const k = v.eel.ai.mode + (v.eel.boosting ? '+boost' : '');
        modes[k] = (modes[k] || 0) + 1;
        life += v.eel.age;
        dead++;
      }
    }

    w.events.length = 0;

    if (i % 3600 === 3599) {
      const r = w.ranking();
      log.push(
        `${(i + 1) / 3600}m deaths ${w.stats.deaths} top ${r.slice(0, 6).map(e => e.mass | 0)} median ${r[r.length >> 1].mass | 0}`
      );
    }
  }

  console.log(
    log.join('\n') +
      `\ndeaths while ${JSON.stringify(modes)}, mean life ${(life / dead).toFixed(0)}s, boosting ${((100 * boosting) / seen).toFixed(0)}% of time, circling ${((100 * coils) / seen).toFixed(1)}% (closed ${((100 * shut) / (coils || 1)).toFixed(0)}% of that), ${coilKills} circled to death, wall ${w.stats.wall}, food ${w.food.length}, step avg ${(total / n).toFixed(2)}ms worst ${worst.toFixed(1)}ms\n`
  );
  assert(w.eels.length > 40 && w.stats.deaths > mins * 4 && w.stats.wall <= w.stats.deaths * 0.2);
  assert(w.eels.filter(e => e.mass < 300).length > w.eels.length * 0.6, 'most eels are small');
  const boostFood = w.food.filter(f => f.hue < 0 && !f.loot).length;
  console.log(`ground food ${w.groundCount}, boost food ${boostFood}`);
  assert(w.groundCount > w.foodTarget * 0.9, 'boost food does not take the place of ground food');

  if (boostFood * 2 > w.groundCount) {
    console.log('NOTE: lots of boost food. Raise boost.dropEvery for fewer pieces.');
  }

  for (const e of w.eels) {
    assert(Number.isFinite(e.x + e.y + e.mass));
  }
}

const parts = {
  rules: () => {
    rules();
    headOn();
    glide();
    tailKeepsMoving();
    thickEelsAreSolid();
    curvesStraighten();
    boostedCirclesShrink();
    bigEelsStaySmooth();
    botsCanBeTricked();
  },
  ecosystem
};
if (parts[process.argv[2]]) {
  parts[process.argv[2]]();
} else {
  // Independent parts, run side by side.
  for (const p of ['rules', 'ecosystem', 'ecosystem']) {
    spawn(process.execPath, [__filename, p], { stdio: 'inherit' }).on('exit', c => {
      console.log(`${p}: ${c === 0 ? 'ok' : 'FAILED'}`);

      if (c !== 0) {
        process.exitCode = 1;
      }
    });
  }
}
