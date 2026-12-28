# How to read and tweak the code

## Changing a number

1. Open `js/settings.js`. Every setting has a note saying what it does.
2. Change one number and save.
3. Reload the page. If nothing changed, do a hard refresh (Ctrl+Shift+R, or Cmd+Shift+R on Mac).

If the game stops loading, you probably removed a comma or bracket. Press F12 and open **Console** to see the line with the mistake.

Good ones to try first:

| I want to change | Setting |
|---|---|
| Size of ground food | `look.groundFood.scale` |
| Size of food from dead eels | `look.deathFood.scale` |
| Look of food from dead eels | `look.deathFoodStyle` (`'plankton'` or `'pearl'`) |
| Colour of food from eels | `look.eelFoodColour` |
| Size of food left by boosting | `look.boostFood.scale` |
| How much ground food is worth | `food.smallValue`, `mediumValue`, `bigValue` |
| Glide after a boost | `movement.slowDown` (higher stops sooner) |
| Swimming and boost speed | `movement.speed`, `movement.boostSpeed` |
| How fast circles shrink | `movement.bodyDrag` |
| How strongly curves straighten | `movement.straighten` |
| How much circles shrink while boosting | `movement.boostBodyDrag` and `movement.boostMinTailSpeed` |
| How many bots, and how mean | `world.bots`, `bots.maxHunters`, `bots.huntChance` |
| How easy bots are to trick | `bots.distractedEvery`, `bots.distractedTime` |
| How big bots get | `bots.sizeLimit`, `bots.bigBotChance` |
| How gently bots steer | `bots.smoothness`, `bots.turnEffort` |
| How far you can see | `camera.viewWidth` and `viewHeight` |
| Everything faster or slower | `gameSpeed` |

`look.groundFood` means: find the `look` group, then `groundFood` inside it.

## The files

| File | Job |
|---|---|
| `index.html` | The page: the canvas, menu and score boxes |
| `style.css` | How the menu and score boxes look |
| `js/settings.js` | The numbers you tweak |
| `js/sim.js` | The rules: moving, eating, crashing, bots. It draws nothing |
| `js/render.js` | The drawing. It changes no rules |
| `js/main.js` | Mouse and keys, camera, sound, and the main loop |

## How the code reaches the canvas

`index.html` contains an empty picture:

```html
<canvas id="sea"></canvas>
```

`main.js` finds it and asks for a pen, called `g` everywhere:

```js
const sea = document.getElementById('sea');
const g = sea.getContext('2d');
```

`render.js` draws with that pen. This would draw a red circle:

```js
g.fillStyle = 'red';               // pick a colour
g.beginPath();                     // start a shape
g.arc(100, 80, 20, 0, Math.PI * 2); // circle at x 100, y 80, radius 20
g.fill();                          // colour it in
```

On a canvas, x goes right and y goes **down**. The canvas forgets shapes once they are painted, so the game repaints everything for each frame. That is what makes movement.

## What happens in one frame

```
frame()                  main.js    about 60 times a second
 ├─ tick()               main.js    move the game on
 │   ├─ control()        main.js    your mouse or keys -> where your eel turns
 │   ├─ world.step()     sim.js     run the rules
 │   │   ├─ planBot(), thinkBot()   bots choose what to do and where to steer
 │   │   ├─ move()                  every eel swims forward
 │   │   ├─ updateFood()            mouths pull in food
 │   │   └─ kill()                  crashed eels turn into food
 │   ├─ events()         main.js    sounds and messages
 │   └─ camera()         main.js    follow your eel
 └─ Draw.scene()         render.js  paint it all
     ├─ drawFood()                  each orb, sized by foodSize()
     └─ eel(), head()               each eel
```

## Following one setting through the code

Take `movement.slowDown`, the glide. In `sim.js`, `move()` has this line:

```js
e.speed += (targetSpeed - e.speed) * (1 - Math.exp(-slowDown * dt));
```

(shortened here). Each frame, the speed moves part of the way to normal speed. A higher `slowDown` moves it further each time, so the glide is shorter. Many smooth changes in the game use this same pattern.

To find where any setting is used, search the `js` folder for its name.

## Words in the code

| Word | Meaning |
|---|---|
| `e` | an eel |
| `f` | a piece of food |
| `g` | the canvas pen |
| `e.x`, `e.y` | where its head is |
| `e.ang`, `e.want` | the way it faces, and the way it wants to face |
| `e.mass` | its size (the score) |
| `e.r` | its thickness |
| `dt` | seconds since the last frame |
| `CFG` | everything in `settings.js` |

## Checking you didn't break the rules

If you have Node installed, run this in the game folder:

```bash
node test/sim.test.js
```

Extreme settings can fail this test even when the game still runs, because it expects a lively arena.
