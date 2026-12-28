/* ============================================================
   SETTINGS.JS: EVERY NUMBER YOU CAN TWEAK

   Change a number, save, and reload the page. Change one thing at a time
   so you can feel what it did. [a, b] means "a random number from a to b".
   Distances are in sea units: your new eel is about 13 thick each side and
   the screen shows about 1850 across. Times are in seconds.
   ============================================================ */
const SETTINGS = {

  gameSpeed: 0.87,             // speed of everything at once: 0.5 = slow motion, 1.5 = frantic

  /* ---------- how eels move ---------- */
  movement: {
    speed: 260,             // normal swimming speed
    boostSpeed: 700,        // speed while boosting
    speedUp: 13,            // how fast a boost kicks in (higher = snappier)
    slowDown: 4,            // THE GLIDE after a boost (higher = stops sooner, lower = longer glide)
    turnSpeed: 6,           // how sharply eels turn (higher = tighter)
    bigTurnPenalty: 0.045,  // how much worse big eels turn (0 = no difference)
    bodyDrag: 0.7,          // how much circles shrink: 0 = never, 1 = very quickly
    boostBodyDrag: 3.5,     // the same, while boosting (above about 4, big eels' tails can stall)
    minTailSpeed: 0.6,      // slowest the tail may ever go, as a share of head speed (0 to 0.9)
    boostMinTailSpeed: 0.37, // the same, while boosting (lower = circles shrink more; keep above 0.35)
    straighten: 4,          // how strongly gentle curves pull themselves straight (0 = only as much as bodyDrag does)
    growTailSlow: 0.25,     // most the tail slows down to let the eel get longer, as a share of head speed
    growMinTailSpeed: 0.3,  // slowest the tail may go when growing and circling at the same time
    tightestCircle: 2,      // circles stop shrinking at this many body widths
    steerResponse: 16       // how quickly steering reacts (lower = heavier, lazier)
  },

  /* ---------- boosting ---------- */
  boost: {
    minSize: 12,            // you cannot boost at or below this size
    burn: 8,                // SIZE LOST per second of boosting
    burnBySize: 0.0035,     // extra loss for big eels (0.0035 = 0.35% of size per second)
    dropShare: 1,           // how much of that is left behind as food (0 to 1)
    dropEvery: 0.7,         // size of each piece left behind (higher = fewer pieces, each worth more)
    glowUp: 8,              // how fast the light comes on
    glowDown: 4.5           // how fast it fades (keep close to slowDown)
  },

  /* ---------- the arena ---------- */
  world: {
    radius: 4300,           // distance from the middle to the deadly rim
    startSafeTime: 1.2,     // seconds a new eel cannot crash into others
    bots: 52,               // number of computer eels (more = slower game)
    food: 2500,             // number of ground orbs (food from eels is extra)
    lanternfish: 9,         // number of little fish that swim away
    // The mix of bots when the page opens. shares: 2% giants, 5% large,
    // 18% medium, the rest small. Then the size range for each group.
    giantShare: 0.02, giantSize: [2000, 4000],
    largeShare: 0.05, largeSize: [700, 1500],
    mediumShare: 0.18, mediumSize: [120, 500],
    smallSize: [16, 100]
  },

  /* ---------- size and growth ---------- */
  eel: {
    startSize: 12,          // your size at the start
    baseLength: 110,        // length = baseLength + lengthGain * size ^ lengthCurve
    lengthGain: 11,
    lengthCurve: 0.78,
    baseThickness: 8,       // thickness works the same way
    thicknessGain: 2.2,
    thicknessCurve: 0.3,
    maxThickness: 70,        // eels never get thicker than this
    growSpeed: 2.6,         // how fast you visibly grow after eating (lower = smoother)
    tailLength: 0.45,       // share of the body that narrows into the tail (max 420 long)
    tailThickness: 0.16,    // thickness at the very tip (1 = no narrowing)
    crashDistance: 0.5      // how close your nose may get (lower = more forgiving)
  },

  /* ---------- food ---------- */
  food: {
    smallChance: 0.7,       // 70% of orbs are small
    mediumChance: 0.22,     // 22% are medium, and the rest are big
    smallValue: [0.4, 1.1], // how much each kind is worth (bigger value = bigger orb)
    mediumValue: [2, 4],
    bigValue: [6, 12],
    patchChance: 0.35,      // chance that an orb appears beside another one
    reach: 32,              // how far from your mouth food gets pulled in
    eatTime: 0.19,          // seconds an orb takes to glide into your mouth
    remainsShare: 0.72,     // how much of a dead eel's size becomes food (0 to 1)
    remainsSpacing: 16,     // gap between pieces (lower = more, smaller pieces)
    remainsMax: 380,        // most pieces from one eel
    lanternfishValue: 30,   // what catching a lanternfish is worth
    lanternfishSpeed: 400,  // how fast it flees
    lanternfishCalmSpeed: 70,   // how fast it swims when nobody is near
    lanternfishFear: 220,   // how close you get before it flees
    patchSize: 90,          // how spread out a patch is
    remainsSpread: 1.3      // how far remains scatter from the body
  },

  /* ---------- dying ---------- */
  death: {
    breakUpTime: 0.26,      // seconds for the break-up to run from head to tail
    pieceFade: 0.3,         // seconds each piece takes to fade
    pieceDrift: 1.5,        // how far the pieces float apart
    pieceShrink: 0.8,       // how much they shrink while fading (0 to 1)
    foodGrowTime: 0.28,     // seconds for the food to grow in
    foodDriftTime: 0.38,    // seconds for the food to float into place
    menuDelay: 0.8          // seconds before the menu comes back
  },

  /* ---------- bots ---------- */
  bots: {
    skill: [0.5, 1],       // how well they dodge (0 = badly, 1 = best)
    aggression: 0.4,        // extra attacks from bold bots (0 = every bot equally calm)
    maxHunters: 2,          // how many may attack you at once (0 = none)
    huntChance: 0.08,       // how readily they attack (try 0 to 0.5)
    huntRange: 700,         // how far away they notice a target
    restBetweenHunts: [7, 18],  // seconds between attacks
    cutInRange: 480,        // how close to be before swerving in front of someone
    cutInTime: [1.2, 2.8],  // seconds one such attack lasts
    dodgeRange: 180,        // how far ahead they look for danger
    caution: 22,            // how much space they keep from others
    reactionTime: 0.035,    // seconds between steering decisions (higher = slower reactions)
    mistakes: 0.1,         // how often clumsy bots stop paying attention
    // Every bot, even a sharp one, sometimes fails to see YOU coming: it does
    // not notice you cutting in front of it or circling it.
    distractedEvery: [3, 9],     // seconds between those moments (lower = easier to trick)
    distractedTime: [1.5, 5],    // how long each one lasts (higher = easier to trick)
    unseenLength: 350,           // how much of you, from the nose back, it misses (higher = easier)
    turnEffort: 0.7,        // how much of their turning ability they use when calm (0 to 1)
    smoothness: 7,          // how gently they start and stop turning (lower = gentler)
    boostHold: 0.5,         // shortest time between switching boost on and off
    sizeLimit: 200,         // bots gain less from food as they near and pass this size (lower = smaller bots)
    bigBotChance: 0.1,      // share of bots that ignore that limit and can become giants
    circleChance: 0.8,      // chance that a big bot circles instead of cutting in front
    circleMinLength: 800,   // how long a bot must be to try circling
    circleTime: [8, 14],    // seconds it keeps circling
    circleTighten: 0.1,    // how fast the circle closes
    sprintForFood: 15,      // food value worth a sprint (lower = boost more often)
    stamina: 4,           // longest food sprint in seconds
    staminaRecovery: 0.45,  // how fast they get their breath back
    respawnDelay: [1, 5],   // seconds until a dead bot is replaced
    respawnSize: [16, 40],
    bigRespawnChance: 0.05, // chance that a new bot starts bigger
    bigRespawnSize: [120, 400],
    names: ['mossy', 'Captain Brine', 'zed', 'noodle', 'Kelpie', 'juno', 'tidepool', 'BigTuna', 'ok then',
      'murk', 'Salty Dan', 'pebble', 'NightSwim', 'lol hi', 'fathom', 'wobble', 'Inky', 'driftwood', 'no brakes',
      'Marlow', 'squish', 'deepcut', 'anchovy', 'Bubbles', 'ghostnet', 'pls no', 'Undertow', 'coral', 'jelly legs',
      'Barnacle', 'sleepy', 'riptide', 'Otto', 'mina', 'slowpoke', 'krill bill', 'Trench Coat', 'eelon', 'brb',
      'plankton fan', 'Nori', 'sir loops', 'dont chase me', 'Pip', 'lantern', 'hugo', 'wet sock', 'Sable', 'quiet one',
      'loop de loop', 'Fenn', 'gulp', 'saltlick', 'Mako', 'snacktime', 'Orla', 'low tide', 'zigzag', 'teacup', '']
  },

  /* ---------- camera ---------- */
  camera: {
    viewWidth: 1850,        // how much sea you see (higher = zoomed out more)
    viewHeight: 1040,       // change both together
    zoomOutSlowness: 34,    // higher = zooms out less as you grow
    zoomSpeed: 2.5,         // how quickly the zoom adjusts
    startZoom: 0.72         // zoom when you dive in, before it eases to normal
  },

  /* ---------- sound ---------- */
  sound: {
    volume: 1,              // 0 = silent, 2 = twice as loud
    eatPitch: 300           // pitch of the eating blip (higher = squeakier)
  },

  /* ---------- looks ----------
     Colours are written '#rrggbb': red, green, blue, each from 00 to ff. */
  look: {
    // Each orb's size on screen = smallest + growth * square root of its value,
    // and the growth part stops at `most`. Eating is not affected.
    groundFood: { smallest: 11, growth: 19, most: 62, scale: 1 },   // SIZE OF GROUND FOOD
    deathFood:  { smallest: 24, growth: 11, most: 44, scale: 1 },   // SIZE OF FOOD FROM DEAD EELS
    boostFood:  { smallest: 7, growth: 6, most: 14, scale: 1.2 },    // SIZE OF FOOD LEFT BY BOOSTING
    // Quick way: change only scale. 0.5 = half the size, 2 = double.
    // WHAT FOOD FROM DEAD EELS LOOKS LIKE. Pick one, keeping the quotes:
    //   'plankton'  the same shapes as ground food, but really bright
    //   'pearl'     big round pearls with a white rim
    deathFoodStyle: 'plankton',
    // COLOUR OF FOOD FROM EELS (when they die or boost). Pick one:
    //   'body'      matches the eel's body, stripe by stripe
    //   'fin'       matches the eel's fins
    //   '#ff0000'   or any single colour, for all eels
    eelFoodColour: 'body',
    orbBrightness: 0.55,    // ground food, 0 to 0.85
    remainsBrightness: 0.86,    // food from dead eels, 0 to 0.86
    orbTwinkle: 2.4,        // how fast ground food flickers
    remainsTwinkle: 6,      // how fast death food flickers
    orbSpin: 0.4,           // how fast food turns
    orbDrift: 5,            // how far food floats back and forth
    lanternfishSize: 1,
    boostGlow: 1,           // strength of the light around a boosting eel
    boostGlowSize: 3.6,     // how far that light spreads
    boostPulse: 15,         // how fast it pulses
    cruiseDimness: 0.36,    // how dark slow eels are (0 = full colour, 1 = nearly black)
    boostWhiteness: 0.8,    // how white boosting eels get (0 to 1)
    spotSize: 1,            // light spots along the body
    outline: 1.06,          // dark edge around the body (1 = none, 1.2 = thick)
    finEdge: 1.26,          // see-through edge around the body (1 = none)
    headSize: 1,
    eyeSize: 1,
    lureLength: 2.35,       // how far the light on the head sticks out
    sideFinSize: 1,
    tailFinSize: 1,
    nameSize: 13,           // smallest size of the names under eels
    sparkles: 1,            // amount of sparkle: 0 = none, 3 = lots
    outlineColour: '#04141f',
    outsideColour: '#5a1020d0',     // beyond the rim (last two digits: see-through)
    rimColour: '#ffd0a0',
    rimThickness: 7,
    seabedTint: [5, 22, 34],        // sea colour as red, green, blue (0 to 255)
    seabedLines: 15,        // brightness of the lines on the seabed (0 = none)
    mapEelColour: '#8fd9d4',
    mapYouColour: '#ffd36b',
    foodColours: ['#5cf2d6', '#ffd36b', '#ff8a6b', '#8fd0ff', '#d9a0ff', '#a8f07a', '#ff9ec7', '#fff1b8', '#7fb2ff', '#ffb35c'],
    // Eel patterns. bands: body colours from head to tail, repeating.
    // spot: the light spots and eyes. fin: fins, glow and food colour.
    // Copy a line to add your own pattern.
    skins: [
      { name: 'Lagoon', bands: ['#19b7a4', '#19b7a4', '#19b7a4', '#0f8f94'], spot: '#d4fff0', fin: '#ffffff' },
      { name: 'Ember', bands: ['#f0603a', '#f0603a', '#f08a3a', '#f0603a'], spot: '#ffe9a8', fin: '#ffffff' },
      { name: 'Orchid', bands: ['#a45be0', '#a45be0', '#c97bea', '#7d45c4'], spot: '#ffd9fb', fin: '#ffffff' },
      { name: 'Lemon moray', bands: ['#ecc437', '#ecc437', '#54441c'], spot: '#fffbd1', fin: '#ffffff' },
      { name: 'Banded krait', bands: ['#e7eef0', '#e7eef0', '#27354a', '#27354a'], spot: '#8fe3ff', fin: '#ffffff' },
      { name: 'Reef', bands: ['#2f7bea', '#2f7bea', '#2f7bea', '#ff9b45'], spot: '#dff1ff', fin: '#ffffff' },
      { name: 'Rosefin', bands: ['#ee5d8f', '#ee5d8f', '#f7a0b8'], spot: '#fff0d6', fin: '#ffffff' },
      { name: 'Kelp', bands: ['#5fa83a', '#5fa83a', '#7fc24a', '#3d7f3c'], spot: '#f1ffb0', fin: '#ffffff' },
      { name: 'Midnight', bands: ['#33418c', '#33418c', '#2a3270', '#33418c'], spot: '#ff8fd8', fin: '#ffffff' },
      { name: 'Sunset', bands: ['#f2a03d', '#ef7550', '#dc4f74', '#a5479a', '#dc4f74', '#ef7550'], spot: '#fff3cf', fin: '#ffffff' },
      { name: 'Rainbow', bands: ['#E40303', '#FF8C00', '#FFED00', '#008026', '#004CFF', '#732982'], spot: '#ffffff', fin: '#ffffff' }
    ]
  }
};

// Lets the tests in test/ read this file too.
if (typeof module !== 'undefined') module.exports = SETTINGS;
