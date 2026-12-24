# Glowfin

A single-player arena game for the browser. You are a small glowing eel in a deep-sea arena with 52 computer-controlled eels. Eat plankton, grow long, and make the others swim into you.

**Play:** https://katznleo-ops.github.io/simple-io-game1/ (or just open `index.html`; there is nothing to install or build)

## Controls

| | Steer | Dash |
|---|---|---|
| Mouse | Point | Hold click |
| Keyboard | Left/Right or A/D | Space, Up or W |
| Touch | Drag anywhere | Dash button, or double-tap and hold |

M turns sound off and on.

## Rules

- If your head touches another eel, you die. Crossing your own body is safe.
- Nose to nose, you always win.
- The glowing rim of the arena is deadly.
- Dashing burns size and leaves a trail of food.
- Dead eels turn into a rich trail of plankton.
- Lanternfish dart away from you, but are worth 30.

## Code

- `js/sim.js`: rules, collisions and bot behaviour, with no drawing code. Tuning values are at the top.
- `js/render.js`: seabed, plankton, eels and their patterns (`SKINS`).
- `js/main.js`: input, camera, score display, sound and the main loop.
- `test/sim.test.js`: rule checks plus a simulated run of the arena. Run `node test/sim.test.js`.
