// Windhaven Cove - game.js (single file). Sections: INPUT, WORLD, PLAYER, MAIN
// ===================== INPUT =====================
// Keyboard + floating touch joystick (8 directions). When a menu is open, pointer events go to menus instead.
const Input = (() => {
  const keys = {};
  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };
  const KEYMAP = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'a', KeyE: 'a', Enter: 'a' };
  const api = { dpr: 1, joy, onKey: () => {}, onScroll: () => {}, onWheel: () => {}, onPress: () => {}, onMove: () => {}, onRelease: () => {}, actionLatch: false, btnHeld: false };

  addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;   // typing in the name box
    if (KEYMAP[e.code]) { if (KEYMAP[e.code] === 'a') api.actionLatch = true; keys[KEYMAP[e.code]] = true; e.preventDefault(); return; }
    if (!e.repeat) api.onKey(e.code);
    if (['Backquote', 'F3', 'Escape', 'Tab'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
  api.reset = () => { for (const k in keys) keys[k] = false; joy.active = false; joy.id = null; api.actionLatch = false; api.btnHeld = false; };
  api.consumeAction = () => { const r = api.actionLatch || keys.a || api.btnHeld; api.actionLatch = false; return r; };
  addEventListener('blur', api.reset);
  api.radius = () => 50 * api.dpr;

  api.attach = (canvas, getButtons, isBlocked) => {
    let menuId = null, lastX = 0, lastY = 0, sx = 0, sy = 0, pend = null, wheelAcc = 0, btnId = null;
    const pos = e => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
    };
    const hit = (b, p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
    canvas.addEventListener('pointerdown', e => {
      const p = pos(e);
      for (const b of getButtons()) {
        if (!hit(b, p)) continue;
        if (b.hold) { canvas.setPointerCapture(e.pointerId); btnId = e.pointerId; api.btnHeld = true; api.actionLatch = true; return; }
        if (b.tap) { canvas.setPointerCapture(e.pointerId); menuId = e.pointerId; sx = lastX = p.x; sy = lastY = p.y; pend = b; return; } // fires on release if not dragged
        b.fn(); return;
      }
      canvas.setPointerCapture(e.pointerId);
      if (isBlocked()) { menuId = e.pointerId; sx = lastX = p.x; sy = lastY = p.y; pend = null; api.onPress(p.x, p.y, e.pointerType); return; }
      if (e.pointerType === 'mouse') { if (e.button === 0) { btnId = e.pointerId; api.btnHeld = true; api.actionLatch = true; } return; }   // mouse: click = USE, hold repeats, never walks
      if (joy.active) return;
      Object.assign(joy, { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y, active: true, t: performance.now(), type: e.pointerType });
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId === menuId) {
        const p = pos(e);
        if (pend) { if (Math.hypot(p.x - sx, p.y - sy) > 8 * api.dpr) pend = null; }
        else { api.onScroll(p.y - lastY); api.onMove(p.x, p.y); }
        lastX = p.x; lastY = p.y; return;
      }
      if (!joy.active || e.pointerId !== joy.id) return;
      const p = pos(e), R = api.radius();
      let dx = p.x - joy.ox, dy = p.y - joy.oy; const len = Math.hypot(dx, dy);
      if (len > R) { dx *= R / len; dy *= R / len; }
      joy.x = joy.ox + dx; joy.y = joy.oy + dy;
    });
    const end = (e, cancel) => {
      if (e.pointerId === menuId) {
        const p = pos(e); menuId = null;
        if (pend) { const b = pend; pend = null; if (!cancel && hit(b, p)) b.fn(); } else api.onRelease(p.x, p.y);
        return;
      }
      if (e.pointerId === btnId) { btnId = null; api.btnHeld = false; return; }
      if (e.pointerId === joy.id) {
        if (!cancel && joy.type === 'mouse' && performance.now() - joy.t < 250 && Math.hypot(joy.x - joy.ox, joy.y - joy.oy) < 8 * api.dpr) api.actionLatch = true; // mouse click = use
        joy.active = false; joy.id = null;
      }
    };
    canvas.addEventListener('pointerup', e => end(e, false));
    canvas.addEventListener('pointercancel', e => end(e, true));
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      if (isBlocked()) { api.onScroll(-e.deltaY * api.dpr); return; }
      wheelAcc += e.deltaY;
      if (Math.abs(wheelAcc) >= 40) { api.onWheel(Math.sign(wheelAcc)); wheelAcc = 0; }
    }, { passive: false });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  };

  // Returns {x,y} each in -1,0,1 (8-direction)
  api.vector = () => {
    let x = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), y = (keys.d ? 1 : 0) - (keys.u ? 1 : 0);
    if (joy.active) {
      const dx = joy.x - joy.ox, dy = joy.y - joy.oy;
      if (Math.hypot(dx, dy) > api.radius() * 0.25) {
        const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        x = Math.round(Math.cos(a)); y = Math.round(Math.sin(a));
      }
    }
    return { x, y };
  };
  return api;
})();

// ===================== WORLD =====================
const TILE = 16, MW = 48, MH = 36;
const T = { DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, DIRT: 4 };

const World = (() => {
  const tiles = new Uint8Array(MW * MH);
  const objs = [];
  const FARM = { x: 15, y: 12, w: 8, h: 6 };   // tilled dirt plot
  const TOWN = { x: 25, y: 19, w: 7, h: 3 };   // future town plaza
  const HOUSE = { x: 17, y: 9, w: 4, h: 2 };   // placeholder farmhouse footprint

  const at = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH) ? T.DEEP : tiles[y * MW + x];

  // terrain
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const d = Math.hypot((x - 24) / 18, (y - 17) / 13) + Math.sin(x * 0.7) * 0.03 + Math.cos(y * 0.9) * 0.03;
    let t = d < 0.78 ? T.GRASS : d < 0.9 ? T.SAND : d < 1 ? T.SHALLOW : T.DEEP;
    const b = Math.hypot(x - 24, y - 29);               // the bay
    if (b < 4) t = T.DEEP; else if (b < 5.5) t = T.SHALLOW; else if (b < 7 && t === T.GRASS) t = T.SAND;
    const p = Math.hypot(x - 33, y - 12.5);             // pond
    if (t === T.GRASS && p < 2.5) t = p < 1.3 ? T.DEEP : T.SHALLOW;
    tiles[y * MW + x] = t;
  }
  const fill = (r, t) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) tiles[y * MW + x] = t; };
  fill(FARM, T.DIRT); fill(TOWN, T.DIRT);

  // spawn: first beach tile on the west side
  let sx = 0; while (at(sx, 17) !== T.SAND && sx < MW) sx++;
  const spawn = { x: sx * TILE + 8, y: 17 * TILE + 12 };

  // objects
  const used = new Set();
  const add = (k, x, y, w = 1, h = 1, hb) => {
    const o = { k, x, y, w, h, sy: (y + h) * TILE, hb: hb || { x: x * TILE, y: y * TILE, w: w * TILE, h: h * TILE } };
    objs.push(o);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used.add((x + i) + ',' + (y + j));
  };
  const addTree = (x, y) => add('tree', x, y, 1, 1, { x: x * TILE + 5, y: y * TILE + 8, w: 6, h: 8 });
  add('house', HOUSE.x, HOUSE.y, HOUSE.w, HOUSE.h);
  for (let x = FARM.x - 1; x <= FARM.x + FARM.w; x++) for (let y = FARM.y - 1; y <= FARM.y + FARM.h; y++) {
    const edge = x === FARM.x - 1 || x === FARM.x + FARM.w || y === FARM.y - 1 || y === FARM.y + FARM.h;
    if (edge && !(y === FARM.y + FARM.h && (x === 18 || x === 19))) add('fence', x, y);
  }
  [[27, 8], [28, 8], [27, 9], [29, 9]].forEach(([x, y]) => addTree(x, y)); // overlap test cluster

  let seed = 1234; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const inRect = (x, y, r, m) => x >= r.x - m && x < r.x + r.w + m && y >= r.y - m && y < r.y + r.h + m;
  const free = (x, y, grassOnly) => {
    const t = at(x, y);
    if (grassOnly ? t !== T.GRASS : (t !== T.GRASS && t !== T.SAND)) return false;
    if (used.has(x + ',' + y) || inRect(x, y, FARM, 2) || inRect(x, y, TOWN, 1) || inRect(x, y, HOUSE, 2)) return false;
    return Math.hypot(x - sx, y - 17) > 3;
  };
  for (let n = 0, c = 0; n < 600 && c < 45; n++) { const x = rnd() * MW | 0, y = rnd() * MH | 0; if (free(x, y, true)) { addTree(x, y); c++; } }
  for (let n = 0, c = 0; n < 600 && c < 16; n++) { const x = rnd() * MW | 0, y = rnd() * MH | 0; if (free(x, y, false)) { add('rock', x, y); c++; } }

  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const hits = (bx, by, bw, bh) => {
    for (let ty = Math.floor(by / TILE); ty <= Math.floor((by + bh - 1) / TILE); ty++)
      for (let tx = Math.floor(bx / TILE); tx <= Math.floor((bx + bw - 1) / TILE); tx++)
        if (at(tx, ty) <= T.SHALLOW) return true;
    const r = { x: bx, y: by, w: bw, h: bh };
    for (const o of objs) if (!o.gone && overlap(r, o.hb)) return true;
    return false;
  };

  return { tiles, objs, at, hits, spawn, FARM, TOWN, HOUSE };
})();

// ===================== PLAYER =====================
const SPEED = 80; // pixels per second

class Player {
  constructor(x, y) { this.x = x; this.y = y; this.fx = 0; this.fy = 1; this.moving = false; this.anim = 0; this.sy = 0; }
  get hb() { return { x: this.x - 5, y: this.y - 6, w: 10, h: 6 }; }

  update(dt, v) {
    let dx = v.x, dy = v.y;
    this.moving = !!(dx || dy);
    if (this.moving) {
      this.fx = dx; this.fy = dy;
      if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
      const s = SPEED * speedMul * dt;
      const nx = this.x + dx * s; if (!World.hits(nx - 5, this.y - 6, 10, 6)) this.x = nx;
      const ny = this.y + dy * s; if (!World.hits(this.x - 5, ny - 6, 10, 6)) this.y = ny;
      this.anim += dt;
    } else this.anim = 0;
    this.sy = this.y;
  }

  draw(ctx) {
    const x = Math.round(this.x), y = Math.round(this.y), step = this.moving && Math.floor(this.anim * 8) % 2, lk = lookColors(this.look || character.look);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x - 5, y - 2, 10, 3);
    ctx.fillStyle = lk.pants;
    ctx.fillRect(x - 4, y - 5, 3, step ? 4 : 5); ctx.fillRect(x + 1, y - 5, 3, step ? 5 : 4);
    ctx.fillStyle = lk.shirt; ctx.fillRect(x - 5, y - 12, 10, 8);
    ctx.fillStyle = lk.skin; ctx.fillRect(x - 4, y - 19, 8, 7);
    ctx.fillStyle = lk.hair; ctx.fillRect(x - 4, y - 19, 8, this.fy < 0 ? 6 : 3);
    if (this.fy >= 0) { ctx.fillStyle = '#222'; ctx.fillRect(x - 2 + this.fx, y - 15, 1, 2); ctx.fillRect(x + 1 + this.fx, y - 15, 1, 2); }
  }
}


// ===================== MAIN =====================
const VERSION = '0.4', GAME = 'Windhaven Cove';

// Add a new entry at the TOP for every release (shown in the pause menu)
const CHANGELOG = [
  { v: '0.4', t: 'Co-op multiplayer', c: [
    'Up to 4 players: host a multiplayer world and friends join with a 6-character code (free PeerJS connection, no accounts)',
    'Host-run world: crops, trees, drops, the clock and the shipping bin are shared; everyone has their own character and inventory',
    'Wallets are chosen when a multiplayer world is created: shared, or individual (bin items pay their owner)',
    'Sleep is a vote: the day advances when every connected player is ready; time stops only when everyone is in a menu',
    'Waiting-for-host screen: if the host disappears, guests wait up to 3 minutes while the game keeps trying to reconnect',
    'Join screen, character creation for new guests, players list and join code in the pause menu, keeps the screen awake while playing co-op',
    'Debug overlay shows the network state'] },
  { v: '0.3', t: 'Main menu and save slots', c: [
    'Title screen and Home screen: Continue, Single Player, Multiplayer, Settings, and Changelog',
    '5 solo and 5 multiplayer save slots, each an independent farm; delete asks for a second tap to confirm',
    'Character creator (name, skin tone, hair, shirt and trouser colours); every world has its own character',
    'Settings: zoom, Developer mode (shows or hides the Dev Kit and debug button) and delete all data',
    'Pause menu: Settings, Changelog and Save and exit to menu',
    'Multiplayer list: Host runs a world offline for now; Join is coming soon',
    'Saves from earlier versions become Solo slot 1',
    'Shipping bin: no confirm button; items stay in the bin until the day ends and can be dragged back out',
    'Inventory: tap shows info, hold splits a stack, drag moves items (tap-to-move removed)',
    'PC: the mouse no longer walks the player; a click uses the item on the tile you are facing (hold repeats)'] },
  { v: '0.2', t: 'Farming', c: [
    'Hoe tills grass or dirt; tilled soil fades back after 3-5 days if left unplanted',
    'Seeds (turnip: spring, tomato: summer, pumpkin: autumn) can be planted in tilled soil in their season',
    'Watering can (25 tiles to start) waters tilled soil and refills at the sea, bay or pond; every tile needs water every day or the crop does not grow',
    'Crops grow overnight, ripen, and can be harvested with USE; crops left past their season wither (clearing one gives nothing)',
    'Fertiliser (basic, quality, deluxe, perfect) sets crop quality from 1 to 5 stars; each quality stacks separately and is worth more',
    'Gold counter under the clock and a placeholder shipping bin (drag items in, confirm, paid next morning)',
    'More distinct spring and summer colours; the night glow around the player is smaller',
    'Dev Kit: watering can tier and fill, water all tilled, crop luck, add gold, clear farmland; debug overlay shows facing tile and crop info'] },
  { v: '0.1.5', t: 'Time, calendar and day/night', c: [
    'Clock and calendar: 12 months of 28 days (placeholder names), 7-day weeks, 4 seasons; new games start in Year 0, in the last days of winter',
    '20-minute days from 6:00 AM to 2:00 AM; time pauses in menus; the clock holds at 2:00 AM',
    'Clock panel in the top left; version label moved above the pause and debug buttons',
    'Day/night lighting with a dark night and a faint glow around the player; placeholder colour shifts for each season',
    'Trees (5 days) and rocks (3 days) now regrow by in-game days',
    'Temporary "Sleep until morning" button in the pause menu starts the next day',
    'Item tooltips show the value of the whole stack',
    'Dev Kit: set time, month, day, year and season, time speed, freeze time, skip to next day'] },
  { v: '0.1.4', t: 'Tools and resource gathering', c: [
    'USE button on touch (hold to repeat); Space, E, Enter or a mouse click on desktop',
    'Facing tile highlight when holding a tool (green when it can hit something)',
    'Axe chops trees for wood and pickaxe breaks rocks for stone, with a swing and hit shake',
    'Drops land on the ground and are picked up by walking near them',
    'Trees and rocks regrow over time',
    'New tools: shovel, hoe and watering can (items only for now)',
    'Dev Kit: instant break, regrow speed, regrow all, reset map'] },
  { v: '0.1.3', t: 'Controls, tooltips, saving, dev kit', c: [
    'Mouse wheel scrolls through the hotbar (wraps from 1 to 0); clicks and number keys still work',
    'Inventory: drag and drop to move items; tap an item to see its tooltip (description and value), then tap another slot to move it',
    'Hold a stack (press and hold, or hold left click) to pick up half, then drag it to an empty slot',
    'Your selected hotbar item now appears in the player\'s hands; tap the active hotbar slot again for its tooltip',
    'Game saves automatically (inventory, backpack tier, position, zoom) and loads when you return',
    'New Dev Kit in the pause menu: debug overlay, test items, backpack tier, walk speed, teleports, reset game',
    'Zoom now shows as 1/4 to 4/4 only'] },
  { v: '0.1.2', t: 'Inventory, pause menu, iPhone fixes', c: [
    '10-slot hotbar (tap a slot or press 1-0) and a bag button',
    'Inventory panel with backpack tiers (10/20/30/40 slots), stacks up to 99, tap to move or swap',
    'Pause button, auto-pause when the app loses focus, pause menu with zoom setting and this changelog',
    'iPhone fixes: 180px home screen icon, maskable icon, safe-area padding, no page zoom or pull-to-refresh',
    'Debug tools in the inventory: add test items and change backpack tier'] },
  { v: '0.1.1', t: 'First real iteration', c: [
    'Single game.js, manifest.json and placeholder icons for GitHub Pages'] },
  { v: '0.1.0', t: 'Foundation', c: [
    'Game loop, crisp pixel scaling, touch joystick and keyboard input',
    'Placeholder test island: beach, bay, pond, farm plot and town plaza spot',
    '8-direction movement, collision, depth sorting, following camera, debug overlay'] }
];

const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
let dpr = 1, base = 4, scale = 4, vw = 0, vh = 0, fps = 0, frames = 0, fpsT = 0, hint = 8;
let debug = false, paused = false, pauseView = 'main', invOpen = false, clScroll = 0;
let safe = { t: 0, r: 0, b: 0, l: 0 }, ui = [];
const ZOOMS = [-1, 0, 1, 2]; let zoomIdx = 1;
try { const z = parseInt(localStorage.getItem('wc_zoom')); if (z >= 0 && z < ZOOMS.length) zoomIdx = z; } catch (e) {}
const cam = { x: 0, y: 0 };
const player = new Player(World.spawn.x, World.spawn.y);
World.objs.push({ k: 'bin', x: 22, y: 9, w: 2, h: 1, sy: 10 * TILE, hb: { x: 22 * TILE, y: 9 * TILE + 4, w: 2 * TILE, h: 12 } });   // placeholder shipping bin (appended last so saved tree/rock indexes stay valid)

// ---------- block page zoom / scroll gestures (iPhone Safari) ----------
['gesturestart', 'gesturechange', 'gestureend', 'dblclick'].forEach(t => document.addEventListener(t, e => e.preventDefault()));
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

// ---------- safe area (notch / home bar) ----------
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
document.body.appendChild(probe);
function measureSafe() {
  const s = getComputedStyle(probe), f = v => (parseFloat(v) || 0) * dpr;
  safe = { t: f(s.paddingTop), r: f(s.paddingRight), b: f(s.paddingBottom), l: f(s.paddingLeft) };
}

function camTarget() {
  const mw = MW * TILE, mh = MH * TILE;
  return {
    x: mw <= vw ? (mw - vw) / 2 : Math.min(Math.max(player.x - vw / 2, 0), mw - vw),
    y: mh <= vh ? (mh - vh) / 2 : Math.min(Math.max(player.y - 10 - vh / 2, 0), mh - vh)
  };
}
function snapCam() { const c = camTarget(); cam.x = c.x; cam.y = c.y; }
function resize() {
  dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(innerWidth * dpr); canvas.height = Math.floor(innerHeight * dpr);
  base = Math.floor(Math.min(canvas.width, canvas.height) / (TILE * 14));
  scale = Math.max(1, base + ZOOMS[zoomIdx]);
  vw = canvas.width / scale; vh = canvas.height / scale;
  Input.dpr = dpr; measureSafe(); snapCam();
}
function setZoom(d) {
  zoomIdx = Math.max(0, Math.min(ZOOMS.length - 1, zoomIdx + d));
  saveSettings();
  resize();
}
addEventListener('resize', resize); resize();

// ---------- items and inventory ----------
const CURRENCY = 'g'; // placeholder currency symbol
const ITEMS = {
  axe: { n: 'Axe', max: 1, d: 'Chops trees for wood.' },
  pickaxe: { n: 'Pickaxe', max: 1, d: 'Breaks rocks for stone.' },
  shovel: { n: 'Shovel', max: 1, d: 'Digs up treasure. (Coming later)' },
  hoe: { n: 'Hoe', max: 1, d: 'Tills dirt for planting.' },
  watering_can: { n: 'Watering Can', max: 1, d: 'Waters tilled soil. Refill at water.' },
  wood: { n: 'Wood', max: 99, d: 'Basic building material.', v: 2 },
  stone: { n: 'Stone', max: 99, d: 'Good for building and crafting.', v: 2 },
  turnip_seeds: { n: 'Turnip Seeds', max: 99, d: 'Plant in tilled soil.', v: 5 },
  tomato_seeds: { n: 'Tomato Seeds', max: 99, d: 'Plant in tilled soil.', v: 10 },
  pumpkin_seeds: { n: 'Pumpkin Seeds', max: 99, d: 'Plant in tilled soil.', v: 15 },
  turnip: { n: 'Turnip', max: 99, d: 'A crisp, fresh root vegetable.', v: 35, quality: true },
  tomato: { n: 'Tomato', max: 99, d: 'Plump and juicy.', v: 60, quality: true },
  pumpkin: { n: 'Pumpkin', max: 99, d: 'Big, heavy and orange.', v: 120, quality: true },
  fert_basic: { n: 'Basic Fertiliser', max: 99, d: 'Boosts crop quality. Use on tilled soil.', v: 10 },
  fert_quality: { n: 'Quality Fertiliser', max: 99, d: 'Boosts crop quality. Use on tilled soil.', v: 20 },
  fert_deluxe: { n: 'Deluxe Fertiliser', max: 99, d: 'Boosts crop quality. Use on tilled soil.', v: 35 },
  fert_perfect: { n: 'Perfect Fertiliser', max: 99, d: 'Guarantees 5-star crops. Use on soil.', v: 100 },
  fish: { n: 'Fish', max: 99, d: 'Caught fresh from the sea.', v: 30 }
};
// placeholder 8x8 pixel icons (swap for real art later)
const ICONS = {
  turnip_seeds: { p: { g: '#3f9a45', y: '#c9a26b', Y: '#c04fa0' }, m: ['...gg...', '..g.g...', '..yyyy..', '.yyyyyy.', '.yyYYyy.', '.yyyyyy.', '..yyyy..', '........'] },
  tomato_seeds: { p: { g: '#3f9a45', y: '#c9a26b', Y: '#d94a3a' }, m: ['...gg...', '..g.g...', '..yyyy..', '.yyyyyy.', '.yyYYyy.', '.yyyyyy.', '..yyyy..', '........'] },
  pumpkin_seeds: { p: { g: '#3f9a45', y: '#c9a26b', Y: '#e8883a' }, m: ['...gg...', '..g.g...', '..yyyy..', '.yyyyyy.', '.yyYYyy.', '.yyyyyy.', '..yyyy..', '........'] },
  tomato: { p: { g: '#3f9a45', r: '#d94a3a', h: '#ff8a7a' }, m: ['..gg....', '.gggg...', '..rrrr..', '.rrrrrr.', '.rrhrrr.', '.rrrrrr.', '..rrrr..', '........'] },
  pumpkin: { p: { g: '#3f9a45', o: '#e8883a', O: '#c9692a' }, m: ['...g....', '..oooo..', '.ooOoOo.', 'ooOoOooo', 'ooOoOooo', '.ooOoOo.', '..oooo..', '........'] },
  fert_basic: { p: { b: '#8a5a35', w: '#f0e6e6', s: '#9aa6b2' }, m: ['..bbbb..', '.bbbbbb.', 'bbbbbbbb', 'bwwwwwwb', 'bwsssswb', 'bwwwwwwb', 'bbbbbbbb', '........'] },
  fert_quality: { p: { b: '#8a5a35', w: '#f0e6e6', s: '#7fd0e6' }, m: ['..bbbb..', '.bbbbbb.', 'bbbbbbbb', 'bwwwwwwb', 'bwsssswb', 'bwwwwwwb', 'bbbbbbbb', '........'] },
  fert_deluxe: { p: { b: '#8a5a35', w: '#f0e6e6', s: '#ffd75e' }, m: ['..bbbb..', '.bbbbbb.', 'bbbbbbbb', 'bwwwwwwb', 'bwsssswb', 'bwwwwwwb', 'bbbbbbbb', '........'] },
  fert_perfect: { p: { b: '#8a5a35', w: '#f0e6e6', s: '#ff7ae0' }, m: ['..bbbb..', '.bbbbbb.', 'bbbbbbbb', 'bwwwwwwb', 'bwsssswb', 'bwwwwwwb', 'bbbbbbbb', '........'] },
  shovel: { p: { c: '#b8c4cc', h: '#8a5a35' }, m: ['...cc...', '..cccc..', '..cccc..', '...cc...', '...h....', '...h....', '...h....', '...h....'] },
  hoe: { p: { c: '#b8c4cc', h: '#8a5a35' }, m: ['.cccc...', '....c...', '....h...', '....h...', '...h....', '...h....', '..h.....', '..h.....'] },
  axe: { p: { c: '#b8c4cc', h: '#8a5a35' }, m: ['..ccc...', '.cccch..', '.ccch...', '..ch....', '...h....', '...h....', '..h.....', '..h.....'] },
  pickaxe: { p: { c: '#b8c4cc', h: '#8a5a35' }, m: ['.cccc...', 'c....c..', '....h...', '....h...', '...h....', '...h....', '..h.....', '..h.....'] },
  watering_can: { p: { b: '#4aa3c7', d: '#2d6e9c' }, m: ['......d.', '.bbbb.dd', 'bbbbbbd.', 'bbbbbb..', 'bbbbbb..', 'bbbbbb..', '.dddd...', '........'] },
  wood: { p: { w: '#9b7648', W: '#6b4423' }, m: ['........', '..WWWW..', '.WwwwwW.', '.WwWWwW.', '.WwwwwW.', '..WWWW..', '........', '........'] },
  stone: { p: { g: '#a3a5ab', G: '#7d7f85' }, m: ['........', '...gg...', '..gggg..', '.gggGgg.', '.gggggg.', '..GGGG..', '........', '........'] },
  seeds: { p: { g: '#3f9a45', y: '#c9a26b', Y: '#85371f' }, m: ['...gg...', '..g.g...', '..yyyy..', '.yyyyyy.', '.yyYYyy.', '.yyyyyy.', '..yyyy..', '........'] },
  turnip: { p: { g: '#3f9a45', p: '#c04fa0', w: '#f0e6e6' }, m: ['..g.g...', '...g....', '..pppp..', '.pppppp.', '.wwwwww.', '..wwww..', '...ww...', '........'] },
  fish: { p: { f: '#7fd0e6', e: '#111111' }, m: ['........', '...ff..f', '.fffffff', 'fefffff.', '.fffffff', '...ff..f', '........', '........'] }
};
const MAXSLOTS = 40, HOTBAR = 10, HOLD_MS = 450;
const drops = [];   // items lying on the ground
const DAY_START = 360, DAY_END = 1560;   // 6:00 AM to 2:00 AM, in game minutes (1 game minute = 1 real second at 1x)
const clock = { year: 0, month: 12, day: 26, min: DAY_START };   // new game: Year 0, last month of winter, day 26
const CAN_CAP = [25, 40, 60, 85, 120];           // watering can capacity (tiles per fill) by tier
const soil = new Map();                           // tilled tiles: key = y * MW + x -> { rev, water, fert, crop }
let gold = 0, pendingGold = 0, canTier = 0, canWater = CAN_CAP[0];
let binOpen = false, binRect = null, binHit = [], binSel = -1; const binItems = [];   // shipping bin menu state
function fixId(id) { return id === 'seeds' ? 'turnip_seeds' : id; }
const slots = new Array(MAXSLOTS).fill(null);   // slots 0-9 = hotbar, 10+ = backpack rows
let tier = 0, active = 0, selSlot = -1, speedMul = 1, hotTipT = 0;   // tier 0 = hotbar only ... tier 3 = 40 slots
const SPEEDS = [0.5, 1, 1.5, 2, 3];
const unlocked = () => HOTBAR * (tier + 1);

function addItem(id, n, q) {   // quality items (crops) stack separately per star level
  const max = ITEMS[id].max, u = unlocked(), qq = ITEMS[id].quality ? (q || 1) : undefined;
  for (let i = 0; i < u && n > 0; i++) { const s = slots[i]; if (s && s.id === id && s.q === qq && s.n < max) { const a = Math.min(max - s.n, n); s.n += a; n -= a; } }
  for (let i = 0; i < u && n > 0; i++) { if (!slots[i]) { const a = Math.min(max, n); slots[i] = qq ? { id, n: a, q: qq } : { id, n: a }; n -= a; } }
  return n; // leftover that didn't fit
}
function slotTap(i) { selSlot = (slots[i] && selSlot !== i) ? i : -1; }   // tap = select and show the tooltip (moving is drag only)
function setTier(t) {
  tier = Math.max(0, Math.min(3, t)); selSlot = -1;
  for (let i = unlocked(); i < MAXSLOTS; i++) if (slots[i]) { const it = slots[i]; slots[i] = null; const left = addItem(it.id, it.n, it.q); if (left) slots[i] = { id: it.id, n: left, q: it.q }; }
}
function addTestItems() {
  if (tier < 2) { setTier(2); toast('Backpack set to 30 slots for test items'); }
  [['hoe', 1], ['watering_can', 1], ['turnip_seeds', 30], ['tomato_seeds', 30], ['pumpkin_seeds', 30], ['fert_basic', 20], ['fert_quality', 20], ['fert_deluxe', 20], ['axe', 1], ['pickaxe', 1],
   ['shovel', 1], ['fert_perfect', 10], ['wood', 60], ['stone', 60], ['fish', 5], ['turnip', 10, 1], ['tomato', 8, 3], ['pumpkin', 5, 5]].forEach(([id, n, q]) => addItem(id, n, q));
}
function clearItems() { slots.fill(null); selSlot = -1; }

// ---- drag and drop / hold-to-split ----
const drag = { down: false, from: -1, x: 0, y: 0, sx: 0, sy: 0, t: 0, moved: false, held: null, mode: '', touch: false };
let invLayout = null;
function slotRect(i) {
  const L = invLayout, r = Math.floor(i / 10), c = i % 10;
  return { x: L.px + L.pad + c * (L.size + L.gap), y: L.py + L.hdr + r * (L.size + L.gap), s: L.size };
}
function slotAt(x, y) {
  if (!invLayout) return -1;
  for (let i = 0; i < unlocked(); i++) { const r = slotRect(i); if (x >= r.x && x <= r.x + r.s && y >= r.y && y <= r.y + r.s) return i; }
  return -1;
}
function dragReturn() {   // put a carried item/half-stack back where it came from
  if (drag.held) {
    if (drag.mode === 'bin' || drag.mode === 'binsplit') binAdd(drag.held);
    else if (drag.mode === 'split') { if (slots[drag.from]) slots[drag.from].n += drag.held.n; else slots[drag.from] = { ...drag.held }; }
    else slots[drag.from] = drag.held;
  }
  drag.held = null; drag.down = false; drag.mode = '';
}
function dropHeld(i) {
  const h = drag.held, f = drag.from; if (!h) return;
  if (drag.mode === 'bin' || drag.mode === 'binsplit') { placeFromBin(i); return; }
  const max = ITEMS[h.id].max;
  if (i < 0 || i === f) { dragReturn(); return; }
  const t = slots[i];
  if (!t) slots[i] = h;
  else if (t.id === h.id && t.q === h.q && max > 1) {
    const m = Math.min(max - t.n, h.n); t.n += m;
    if (h.n - m > 0) { drag.held = { id: h.id, n: h.n - m, q: h.q }; dragReturn(); return; }
  } else if (drag.mode === 'drag') { slots[f] = t; slots[i] = h; }
  else { dragReturn(); return; }
  drag.held = null; drag.mode = ''; drag.down = false;
}
function tickDrag() {   // hold a stack for HOLD_MS to pick up half
  if (!drag.down || drag.held || drag.moved) return;
  const bin = drag.from < 0 && drag.binIdx >= 0, it = bin ? binItems[drag.binIdx] : (drag.from >= 0 ? slots[drag.from] : null);
  if (it && it.n >= 2 && performance.now() - drag.t >= HOLD_MS) {
    if (bin && net.role === 'guest') { binGuestTake(drag.binIdx, true); selSlot = -1; binSel = -1; return; }
    if (bin && net.role === 'host' && net.wallet === 'individual' && it.owner && it.owner !== 'host') { toast('That belongs to someone else.'); drag.down = false; return; }
    const take = Math.floor(it.n / 2); it.n -= take; drag.held = { id: it.id, n: take, q: it.q, owner: it.owner }; drag.mode = bin ? 'binsplit' : 'split'; selSlot = -1; binSel = -1;
  }
}
Input.onPress = (x, y, type) => {
  if (!invOpen || paused) return;
  Object.assign(drag, { down: true, from: slotAt(x, y), binIdx: binOpen ? binCellAt(x, y) : -1, x, y, sx: x, sy: y, t: performance.now(), moved: false, held: null, mode: '', touch: type === 'touch' });
};
Input.onMove = (x, y) => {
  if (!drag.down) return;
  drag.x = x; drag.y = y;
  if (!drag.moved && Math.hypot(x - drag.sx, y - drag.sy) > 8 * dpr) {
    drag.moved = true;
    if (!drag.held && drag.from >= 0 && slots[drag.from]) { drag.held = slots[drag.from]; slots[drag.from] = null; drag.mode = 'drag'; selSlot = -1; binSel = -1; }
    else if (!drag.held && drag.binIdx >= 0 && binItems[drag.binIdx]) {
      const bi = binItems[drag.binIdx];
      if (net.role === 'guest') { binGuestTake(drag.binIdx, false); selSlot = -1; binSel = -1; }
      else if (net.role === 'host' && net.wallet === 'individual' && bi.owner && bi.owner !== 'host') { toast('That belongs to someone else.'); drag.down = false; }
      else { drag.held = binItems.splice(drag.binIdx, 1)[0]; drag.mode = 'bin'; selSlot = -1; binSel = -1; }
    }
  }
};
Input.onRelease = (x, y) => {
  if (!drag.down) return;
  drag.down = false;
  if (drag.held) {
    const inBin = binOpen && binRect && x >= binRect.x && x <= binRect.x + binRect.w && y >= binRect.y && y <= binRect.y + binRect.h;
    if (inBin) { if (drag.mode === 'bin' || drag.mode === 'binsplit') dragReturn(); else shipHeld(); } else dropHeld(slotAt(x, y));
    return;
  }
  if (!drag.moved && binOpen && drag.binIdx >= 0) { binSel = drag.binIdx; selSlot = -1; return; }   // tap a staged stack: show its tooltip
  if (!drag.moved) { const i = slotAt(x, y); binSel = -1; if (i >= 0 && i === drag.from) slotTap(i); else selSlot = -1; }
};

// ---- save / load ----
const OLD_SAVE_KEY = 'windhaven_cove_save', SETTINGS_KEY = 'wc_settings', SAVE_VER = 3, SLOTS_PER_MODE = 5;
const slotKey = (mode, id) => `wc_save_${mode}_${id}`;
let scene = 'title', currentSave = null, playSeconds = 0, devMode = true, delArm = '', pendingSlot = null, homeNote = '';
const character = { name: 'Farmer', look: { skin: 1, hair: 1, shirt: 0, pants: 0 } };   // one per world; look is a plain object so it can grow and be copied later
const SKIN_TONES = ['#f6d6b8', '#f0c9a0', '#e0a878', '#c68642', '#8d5524', '#5c3a21'];
const HAIR_COLORS = ['#1a1a1a', '#4a2f1b', '#7a4a21', '#a0452e', '#d2691e', '#e0c068', '#9aa0a6', '#3a6fd8'];
const SHIRT_COLORS = ['#d9534f', '#e8883a', '#e0c068', '#58b94f', '#4aa3c7', '#3a6fd8', '#a45bc7', '#f0e6e6'];
const PANTS_COLORS = ['#3b3b5c', '#2b2b2b', '#5a4a3a', '#7a6a4a', '#3a5a8a', '#4a6a4a', '#8a3a3a', '#bdb7a8'];
const LOOK_LEN = { skin: SKIN_TONES.length, hair: HAIR_COLORS.length, shirt: SHIRT_COLORS.length, pants: PANTS_COLORS.length };
function lookColors(l = character.look) { return { skin: SKIN_TONES[l.skin] || SKIN_TONES[1], hair: HAIR_COLORS[l.hair] || HAIR_COLORS[1], shirt: SHIRT_COLORS[l.shirt] || SHIRT_COLORS[0], pants: PANTS_COLORS[l.pants] || PANTS_COLORS[0] }; }
function loadSettings() {   // device-wide settings (not part of any save)
  try {
    const d = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (d) { if (Number.isInteger(d.zoomIdx) && d.zoomIdx >= 0 && d.zoomIdx < ZOOMS.length) zoomIdx = d.zoomIdx; if (typeof d.devMode === 'boolean') devMode = d.devMode; }
    else { const z = parseInt(localStorage.getItem('wc_zoom')); if (z >= 0 && z < ZOOMS.length) zoomIdx = z; }
  } catch (e) {}
}
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ zoomIdx, devMode })); } catch (e) {} }
function buildSaveData(rec) {   // rec = a guest's record (for the welcome message); omitted = the local player
  const me = rec ? { char: rec.char, slots: rec.slots, tier: rec.tier, active: rec.active, can: rec.can, x: rec.x, y: rec.y, gold: net.wallet === 'individual' ? rec.gold : gold }
    : { char: { name: character.name, look: { ...character.look } }, slots, tier, active, can: { w: canWater, t: canTier }, x: Math.round(player.x), y: Math.round(player.y), gold };
  return {
    sv: SAVE_VER, v: VERSION, mode: currentSave ? currentSave.mode : 'multi', savedAt: Date.now(), play: Math.floor(playSeconds),
    char: me.char, slots: me.slots, tier: me.tier, active: me.active, x: me.x, y: me.y, can: me.can, gold: me.gold, pendingGold,
    clock: { ...clock }, bin: binItems.map(b => ({ id: b.id, n: b.n, q: b.q, o: b.owner })),
    soil: soilArr(), gone: goneArr(), drops: dropsArr(), code: net.code, wallet: net.wallet };
}
function saveGame() {   // writes the current slot (each farm is independent)
  if (!currentSave) return;
  try { const d = buildSaveData(); if (currentSave.mode === 'multi') d.players = net.records; localStorage.setItem(slotKey(currentSave.mode, currentSave.id), JSON.stringify(d)); } catch (e) {}
}
function applySave(d) {   // d = parsed save data; missing/invalid fields keep their fresh-world defaults
  try {
    if (d.char) { character.name = String(d.char.name || 'Farmer').slice(0, 20); if (d.char.look) for (const k of Object.keys(LOOK_LEN)) { const n = d.char.look[k]; if (Number.isInteger(n) && n >= 0 && n < LOOK_LEN[k]) character.look[k] = n; } }
    playSeconds = Number.isFinite(d.play) ? Math.max(0, d.play) : 0;
    if (Array.isArray(d.slots)) for (let i = 0; i < MAXSLOTS; i++) {
      const s = d.slots[i];
      const sid = s && fixId(s.id);
      slots[i] = (s && ITEMS[sid] && Number.isInteger(s.n) && s.n >= 1) ? { id: sid, n: Math.min(s.n, ITEMS[sid].max), ...(ITEMS[sid].quality ? { q: Math.max(1, Math.min(5, s.q | 0 || 1)) } : {}) } : null;
    }
    if (Number.isInteger(d.tier)) tier = Math.max(0, Math.min(3, d.tier));
    if (Number.isInteger(d.active) && d.active >= 0 && d.active < HOTBAR) active = d.active;
    const c = d.clock;
    if (c && Number.isInteger(c.year) && c.year >= 0 && Number.isInteger(c.month) && c.month >= 1 && c.month <= 12 && Number.isInteger(c.day) && c.day >= 1 && c.day <= 28 && Number.isFinite(c.min)) Object.assign(clock, { year: c.year, month: c.month, day: c.day, min: Math.max(DAY_START, Math.min(DAY_END, c.min)) });
    if (d.code) net.code = String(d.code).replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (d.wallet === 'individual') net.wallet = 'individual';
    if (d.players && typeof d.players === 'object') for (const pid of Object.keys(d.players).slice(0, 12)) { const r = cleanRecord(d.players[pid]); if (r) net.records[pid] = r; }
    binItems.length = 0;
    if (Array.isArray(d.bin)) for (const b of d.bin.slice(0, 10)) { const bid = b && fixId(b.id); if (b && ITEMS[bid] && ITEMS[bid].v != null && Number.isInteger(b.n) && b.n >= 1) binItems.push({ id: bid, n: b.n, q: ITEMS[bid].quality ? Math.max(1, Math.min(5, b.q | 0 || 1)) : undefined, owner: b.o || undefined }); }
    if (Number.isFinite(d.gold)) gold = Math.max(0, Math.floor(d.gold));
    if (Number.isFinite(d.pendingGold)) pendingGold = Math.max(0, Math.floor(d.pendingGold));
    if (d.can && Number.isInteger(d.can.t) && d.can.t >= 0 && d.can.t < CAN_CAP.length) { canTier = d.can.t; canWater = Math.max(0, Math.min(CAN_CAP[canTier], Math.floor(d.can.w) || 0)); }
    if (Array.isArray(d.soil)) for (const e of d.soil.slice(0, 4000)) {
      const k = e && e[0], v = e && e[1];
      if (Number.isInteger(k) && k >= 0 && k < MW * MH && v) {
        const sv = { rev: Math.max(1, Math.min(5, v.rev | 0 || 3)), water: !!v.water, fert: Math.max(0, Math.min(4, v.fert | 0)) };
        if (v.crop && ITEMS[v.crop.id] && ITEMS[v.crop.id].quality) sv.crop = { id: v.crop.id, age: Math.max(0, v.crop.age | 0), withered: !!v.crop.withered };
        soil.set(k, sv);
      }
    }
    if (Array.isArray(d.gone)) for (const g of d.gone) { const o = Array.isArray(g) && World.objs[g[0]]; if (o && (o.k === 'tree' || o.k === 'rock') && Number.isFinite(g[1])) { o.gone = true; o.rg = Math.max(1, Math.min(5, g[1])); } }
    if (Array.isArray(d.drops)) for (const q of d.drops.slice(0, 200)) { const qid = q && fixId(q.id); if (q && ITEMS[qid] && Number.isInteger(q.n) && q.n >= 1 && Number.isFinite(q.x) && Number.isFinite(q.y)) drops.push({ k: 'drop', id: qid, n: Math.min(q.n, ITEMS[qid].max), q: ITEMS[qid].quality ? Math.max(1, Math.min(5, q.q | 0 || 1)) : undefined, x: q.x, y: q.y, age: 1, sy: q.y, uid: ++net.dropSeq }); }
    if (Number.isFinite(d.x) && Number.isFinite(d.y) && !World.hits(d.x - 5, d.y - 6, 10, 6)) { player.x = d.x; player.y = d.y; }
  } catch (e) {}
}
function teleport(x, y) {
  if (World.hits(x - 5, y - 6, 10, 6)) { x = World.spawn.x; y = World.spawn.y; }
  player.x = x; player.y = y; snapCam();
}
function newWorldState() {   // a completely fresh world (clock, map, farm, inventory, gold)
  slots.fill(null); tier = 0; active = 0; selSlot = -1; speedMul = 1; hotTipT = 0; luck = 0.25;
  resetMap(); regrowMul = 1; instaBreak = false; soil.clear(); gold = 0; pendingGold = 0; canTier = 0; canWater = CAN_CAP[0];
  binItems.length = 0; binOpen = false; binSel = -1; invOpen = false; paused = false; fadeT = 0; playSeconds = 0;
  net.code = ''; net.wallet = 'shared'; net.records = {}; net.sleepReady.clear(); net.myReady = false;
  Object.assign(clock, { year: 0, month: 12, day: 26, min: DAY_START }); timeSpeed = 1; timeFrozen = false; lateNotified = false;
  player.x = World.spawn.x; player.y = World.spawn.y; player.fx = 0; player.fy = 1; snapCam();
}
function resetGame() { const c = net.code, w = net.wallet, r = net.records; newWorldState(); net.code = c; net.wallet = w; net.records = r; netDirtyAll(); saveGame(); }   // dev kit: restart this farm (keeps the character)
function readSlot(mode, id) { try { const raw = localStorage.getItem(slotKey(mode, id)); if (!raw) return null; const d = JSON.parse(raw); return (d && typeof d === 'object') ? d : { bad: true }; } catch (e) { return { bad: true }; } }
function enterPlay(mode, id) { currentSave = { mode, id }; scene = 'play'; paused = false; pauseView = 'main'; invOpen = false; binOpen = false; hint = 8; fadeT = 1; if (!devMode) debug = false; Input.reset(); snapCam(); nameInput.style.display = 'none'; codeInput.style.display = 'none'; if (mode === 'multi') netHostStart(); else netStop(false); }
function loadSlot(mode, id) { const d = readSlot(mode, id); if (!d || d.bad) return false; newWorldState(); applySave(d); enterPlay(mode, id); return true; }
function startNewSave(mode, id, name, look, wallet) { newWorldState(); character.name = name; Object.assign(character.look, look); if (mode === 'multi') { net.wallet = wallet === 'individual' ? 'individual' : 'shared'; net.code = genCode(); } enterPlay(mode, id); saveGame(); }
function exitToMenu() { if (net.role === 'guest') netSend(statePacket()); saveGame(); netStop(true); currentSave = null; paused = false; invOpen = false; binOpen = false; Input.reset(); setScene('home'); }
function deleteSlot(mode, id) { try { localStorage.removeItem(slotKey(mode, id)); } catch (e) {} delArm = ''; refreshSlots(); }
function migrateOldSave() {   // a save from v0.2 or earlier becomes Solo slot 1
  try {
    const raw = localStorage.getItem(OLD_SAVE_KEY); if (!raw || localStorage.getItem(slotKey('solo', 1))) return;
    const d = JSON.parse(raw); d.char = { name: 'Farmer', look: { skin: 1, hair: 1, shirt: 0, pants: 0 } }; d.play = 0; d.sv = SAVE_VER; d.mode = 'solo'; d.savedAt = Date.now();
    localStorage.setItem(slotKey('solo', 1), JSON.stringify(d));
  } catch (e) {}
}
function deleteAllData() {
  try { const del = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && (k.startsWith('wc_') || k === OLD_SAVE_KEY)) del.push(k); } del.forEach(k => localStorage.removeItem(k)); } catch (e) {}
  zoomIdx = 1; devMode = true; saveSettings(); resize(); currentSave = null; setScene('home');
}
resize();

// ===================== NET (co-op multiplayer) =====================
// Star network: the host runs the world, up to 3 guests connect to the host (PeerJS over WebRTC, all free services).
// Guests move locally and send their position; world changes are requests the host validates and then broadcasts.
const MAX_PLAYERS = 4, WAIT_SECS = 180, PEER_PREFIX = 'wcove-', CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';   // free CDN; only loaded when hosting or joining
const net = {
  role: 'none', state: 'idle', code: '', wallet: 'shared', pid: 'host', tp: null, t: 0, status: '', waitLeft: 0, hostCid: null, lastHost: 0, connT: 0,
  players: new Map(), cidToPid: new Map(), remote: new Map(), records: {}, dirty: {}, tPos: 0, tFlush: 0, tClock: 0, tPing: 0, tState: 0, tRetry: 0, hostRetry: null,
  sleepReady: new Set(), sleepInfo: { ready: 0, total: 1 }, myReady: false, dropSeq: 0, reqSeq: 0, pending: new Map(), hasState: false, menuSent: false, binSig: '', goldSig: null
};
let wakeLock = null;
const myPid = () => net.role === 'guest' ? net.pid : 'host';
function genCode() { return Array.from({ length: 6 }, () => CODE_CHARS[Math.random() * CODE_CHARS.length | 0]).join(''); }
function devPid() { try { let p = localStorage.getItem('wc_pid'); if (!p) { p = Array.from({ length: 12 }, () => CODE_CHARS[Math.random() * 32 | 0]).join(''); localStorage.setItem('wc_pid', p); } return p; } catch (e) { return 'p' + (Math.random() * 1e9 | 0); } }
function cleanLook(l) { const o = { skin: 1, hair: 1, shirt: 0, pants: 0 }; if (l) for (const k of Object.keys(LOOK_LEN)) if (Number.isInteger(l[k]) && l[k] >= 0 && l[k] < LOOK_LEN[k]) o[k] = l[k]; return o; }
function cleanSlots(arr) {
  const out = new Array(MAXSLOTS).fill(null); if (!Array.isArray(arr)) return out;
  for (let i = 0; i < MAXSLOTS; i++) { const s = arr[i], sid = s && fixId(s.id); if (s && ITEMS[sid] && Number.isInteger(s.n) && s.n >= 1) out[i] = { id: sid, n: Math.min(s.n, ITEMS[sid].max), ...(ITEMS[sid].quality ? { q: Math.max(1, Math.min(5, s.q | 0 || 1)) } : {}) }; }
  return out;
}
function cleanRecord(r) {
  if (!r || !r.char) return null;
  const t = Number.isInteger(r.tier) ? Math.max(0, Math.min(3, r.tier)) : 0, ct = r.can && Number.isInteger(r.can.t) ? Math.max(0, Math.min(CAN_CAP.length - 1, r.can.t)) : 0;
  return { char: { name: String(r.char.name || 'Farmer').slice(0, 20), look: cleanLook(r.char.look) }, slots: cleanSlots(r.slots), tier: t, active: Number.isInteger(r.active) ? Math.max(0, Math.min(HOTBAR - 1, r.active)) : 0,
    can: { w: Math.max(0, Math.min(CAN_CAP[ct], Math.floor(r.can && r.can.w) || 0)), t: ct }, gold: Math.max(0, Math.floor(r.gold) || 0), x: Number.isFinite(r.x) ? r.x : World.spawn.x, y: Number.isFinite(r.y) ? r.y : World.spawn.y };
}
// ---- world (de)serialisation shared by saves and network messages ----
function soilArr() { return [...soil].map(([k, v]) => [k, { rev: v.rev, water: v.water ? 1 : 0, fert: v.fert || 0, crop: v.crop ? { id: v.crop.id, age: v.crop.age, withered: v.crop.withered ? 1 : 0 } : null }]); }
function soilFromArr(arr) {
  soil.clear();
  for (const e of arr.slice(0, 4000)) {
    const k = e && e[0], v = e && e[1];
    if (Number.isInteger(k) && k >= 0 && k < MW * MH && v) {
      const sv = { rev: Math.max(1, Math.min(5, v.rev | 0 || 3)), water: !!v.water, fert: Math.max(0, Math.min(4, v.fert | 0)) };
      if (v.crop && ITEMS[v.crop.id] && ITEMS[v.crop.id].quality) sv.crop = { id: v.crop.id, age: Math.max(0, v.crop.age | 0), withered: !!v.crop.withered };
      soil.set(k, sv);
    }
  }
}
function goneArr() { return World.objs.map((o, i) => o.gone ? [i, Math.round(o.rg)] : null).filter(Boolean); }
function goneFromArr(arr) { const m = new Map(arr); for (const o of World.objs) if (o.k === 'tree' || o.k === 'rock') { if (m.has(o.i)) { o.gone = true; o.rg = m.get(o.i); } else if (o.gone) { o.gone = false; o.hp = undefined; } } }
function dropsArr() { return drops.map(d => ({ u: d.uid, id: d.id, n: d.n, q: d.q, x: Math.round(d.x), y: Math.round(d.y) })); }
function addDrop(o) { o.uid = ++net.dropSeq; drops.push(o); netDirty('drops'); }
function dropsMerge(list) {
  const have = new Map(drops.filter(d => d.uid).map(d => [d.uid, d])), keep = new Set();
  for (const e of list.slice(0, 300)) { if (!e || !ITEMS[e.id]) continue; keep.add(e.u); if (!have.has(e.u)) drops.push({ k: 'drop', uid: e.u, id: e.id, n: e.n, q: e.q, x: e.x, y: e.y, age: 1, sy: e.y }); else have.get(e.u).n = e.n; }
  for (let i = drops.length - 1; i >= 0; i--) if (!keep.has(drops[i].uid)) drops.splice(i, 1);
}
function netDirty(k) { if (net.role === 'host') net.dirty[k] = true; }
function netDirtyAll() { if (net.role === 'host') Object.assign(net.dirty, { soil: 1, gone: 1, drops: 1, bin: 1, clock: 1, gold: 1, sleep: 1 }); }
// ---- transport (PeerJS). Tests swap this for an in-memory transport via WC_TEST_TRANSPORT ----
class PeerTransport {
  constructor() { this.peer = null; this.conns = new Map(); this.h = {}; this.dead = false; }
  on(h) { this.h = h; }
  load() {
    return new Promise((res, rej) => {
      if (typeof Peer !== 'undefined') return res();
      const sc = document.createElement('script'); sc.src = PEERJS_URL; sc.onload = res; sc.onerror = () => rej(new Error('load-failed')); document.head.appendChild(sc);
    });
  }
  host(id) {
    this.load().then(() => {
      if (this.dead) return;
      const p = this.peer = new Peer(id);
      p.on('open', () => this.h.ready && this.h.ready());
      p.on('connection', c => this.attach(c));
      p.on('error', e => this.h.error && this.h.error(e && e.type ? e.type : String(e)));
      p.on('disconnected', () => this.h.signalLost && this.h.signalLost());
    }).catch(e => this.h.error && this.h.error(e.message || 'load-failed'));
  }
  join(hostId) {
    this.load().then(() => {
      if (this.dead) return;
      const p = this.peer = new Peer();
      p.on('open', () => this.attach(p.connect(hostId, { reliable: true, serialization: 'json' })));
      p.on('error', e => this.h.error && this.h.error(e && e.type ? e.type : String(e)));
    }).catch(e => this.h.error && this.h.error(e.message || 'load-failed'));
  }
  attach(c) {
    c.on('open', () => { this.conns.set(c.peer, c); this.h.open && this.h.open(c.peer); });
    c.on('data', d => this.h.data && this.h.data(c.peer, d));
    c.on('close', () => { if (this.conns.get(c.peer) === c) this.conns.delete(c.peer); this.h.close && this.h.close(c.peer); });
    c.on('error', () => {});
  }
  send(cid, m) { const c = this.conns.get(cid); if (c && c.open) { try { c.send(m); } catch (e) {} } }
  closeConn(cid) { const c = this.conns.get(cid); if (c) { try { c.close(); } catch (e) {} this.conns.delete(cid); } }
  resume() { try { if (this.peer && !this.peer.destroyed && this.peer.disconnected) this.peer.reconnect(); } catch (e) {} }
  destroy() { this.dead = true; try { this.peer && this.peer.destroy(); } catch (e) {} }
  destroyLater(ms) { setTimeout(() => this.destroy(), ms); }
}
const makeTransport = () => (typeof WC_TEST_TRANSPORT !== 'undefined') ? WC_TEST_TRANSPORT() : new PeerTransport();
async function netWake(on) {   // ask the phone to keep the screen awake while playing co-op
  try { if (on) { if (typeof navigator !== 'undefined' && navigator.wakeLock && !wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } else if (wakeLock) { const w = wakeLock; wakeLock = null; await w.release(); } } catch (e) { wakeLock = null; }
}
function netBroadcast(m) { if (net.role !== 'host' || !net.tp) return; for (const pl of net.players.values()) if (pl.online) net.tp.send(pl.cid, m); }
function netSend(m) { if (net.role === 'guest' && net.tp && net.hostCid) net.tp.send(net.hostCid, m); }
function netReq(op, data, cb) { if (net.state !== 'joined') { toast('Not connected to the host.'); return; } const rid = ++net.reqSeq; net.pending.set(rid, cb || (() => {})); netSend({ t: 'req', rid, op, ...data }); }
function netStop(notify) {
  const tp = net.tp;
  if (tp) { if (notify && net.role === 'host') netBroadcast({ t: 'end' }); if (notify && net.role === 'guest') netSend({ t: 'bye' }); try { notify ? tp.destroyLater(400) : tp.destroy(); } catch (e) {} }
  net.tp = null; net.role = 'none'; net.state = 'idle'; net.players.clear(); net.cidToPid.clear(); net.remote.clear(); net.pending.clear(); net.sleepReady.clear(); net.myReady = false; net.hostRetry = null; net.hasState = false; net.dirty = {}; netWake(false);
}
function leaveToHome(msg) { netStop(false); currentSave = null; paused = false; invOpen = false; binOpen = false; Input.reset(); setScene('home'); homeNote = msg || ''; }
// ---- host ----
function netHostStart() {
  netStop(false);
  net.role = 'host'; net.state = 'starting'; net.pid = 'host'; net.t = 0; net.status = ''; net.binSig = ''; net.goldSig = null;
  if (!net.code) net.code = genCode();
  netWake(true); netOpenHost(0);
}
function netOpenHost(attempt) {
  const tp = net.tp = makeTransport();
  tp.on({
    ready: () => { if (net.tp === tp) { net.state = 'open'; net.status = ''; netDirtyAll(); } },
    data: hostOnData, open: () => {}, close: hostOnClose,
    error: err => {
      if (net.tp !== tp) return;
      if (err === 'unavailable-id' && attempt < 6) { net.state = 'starting'; net.hostRetry = { at: net.t + 2.5, attempt: attempt + 1 }; }
      else { net.state = 'offline'; net.status = 'Multiplayer unavailable (' + err + ')'; toast('Co-op unavailable - playing offline'); }
    },
    signalLost: () => { if (net.tp === tp) { try { tp.resume(); } catch (e) {} } }
  });
  tp.host(PEER_PREFIX + net.code);
}
function onlinePids() { return ['host', ...[...net.players.values()].filter(p => p.online).map(p => p.pid)]; }
function hostOnData(cid, m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'hello') return hostHello(cid, m);
  if (m.t === 'char') return hostChar(cid, m);
  const pid = net.cidToPid.get(cid), pl = pid && net.players.get(pid); if (!pl) return;
  pl.last = net.t;
  switch (m.t) {
    case 'pos': if (pl.online) Object.assign(pl, { x: +m.x || 0, y: +m.y || 0, fx: m.fx | 0, fy: m.fy | 0, mv: !!m.mv, held: typeof m.held === 'string' && ITEMS[m.held] ? m.held : null }); break;
    case 'pstate': hostStoreState(pl, m); break;
    case 'menu': pl.menu = !!m.open; break;
    case 'sleep': if (pl.online) hostSleep(pid, !!m.ready); break;
    case 'resync': netDirtyAll(); net.dirty.players = true; break;
    case 'req': { if (!pl.online) break; const r = handleReq(pl, m); net.tp.send(cid, { t: 'res', rid: m.rid, ...r }); break; }
    case 'bye': hostDrop(pid, true); break;
  }
}
function hostHello(cid, m) {
  if (m.ver !== VERSION) { net.tp.send(cid, { t: 'reject', why: 'version', host: VERSION }); return; }
  const pid = String(m.pid || '').replace(/[^A-Z0-9a-z]/g, '').slice(0, 24); if (!pid || pid === 'host') return;
  const cur = net.players.get(pid), online = [...net.players.values()].filter(p => p.online && p.pid !== pid).length + 1;
  if (online >= MAX_PLAYERS) { net.tp.send(cid, { t: 'reject', why: 'full' }); return; }
  if (cur && cur.cid !== cid) { net.cidToPid.delete(cur.cid); try { net.tp.closeConn(cur.cid); } catch (e) {} }
  const rec = net.records[pid];
  if (!rec) { net.cidToPid.set(cid, pid); net.players.set(pid, { pid, cid, online: false, pending: true, last: net.t }); net.tp.send(cid, { t: 'needchar' }); return; }
  hostAccept(cid, pid, rec);
}
function hostChar(cid, m) {
  const pid = net.cidToPid.get(cid), pl = pid && net.players.get(pid); if (!pl || !pl.pending) return;
  const name = String(m.name || 'Farmer').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20) || 'Farmer';
  const rec = net.records[pid] = { char: { name, look: cleanLook(m.look) }, slots: new Array(MAXSLOTS).fill(null), tier: 0, active: 0, can: { w: CAN_CAP[0], t: 0 }, gold: 0, x: World.spawn.x, y: World.spawn.y };
  hostAccept(cid, pid, rec);
}
function hostAccept(cid, pid, rec) {
  net.cidToPid.set(cid, pid);
  const pl = net.players.get(pid) || {};
  Object.assign(pl, { pid, cid, online: true, pending: false, last: net.t, menu: false, x: rec.x, y: rec.y, fx: 0, fy: 1, mv: false, held: null, name: rec.char.name, look: rec.char.look });
  net.players.set(pid, pl);
  net.tp.send(cid, { t: 'welcome', pid, wallet: net.wallet, code: net.code, data: buildSaveData(rec) });
  netDirtyAll(); toast(`${rec.char.name} joined`); broadcastPlayers();
}
function hostStoreState(pl, m) {
  const rec = net.records[pl.pid]; if (!rec) return;
  if (Array.isArray(m.slots)) rec.slots = cleanSlots(m.slots);
  if (Number.isInteger(m.tier)) rec.tier = Math.max(0, Math.min(3, m.tier));
  if (Number.isInteger(m.active)) rec.active = Math.max(0, Math.min(HOTBAR - 1, m.active));
  if (m.can && Number.isInteger(m.can.t) && m.can.t >= 0 && m.can.t < CAN_CAP.length) rec.can = { t: m.can.t, w: Math.max(0, Math.min(CAN_CAP[m.can.t], Math.floor(m.can.w) || 0)) };
  if (Number.isFinite(m.x) && Number.isFinite(m.y)) { rec.x = m.x; rec.y = m.y; }
}
function hostDrop(pid, left) {
  const pl = net.players.get(pid); if (!pl) return;
  const was = pl.online; pl.online = false; net.cidToPid.delete(pl.cid); net.sleepReady.delete(pid); net.players.delete(pid);
  if (net.records[pid] && was) toast(`${net.records[pid].char.name} ${left ? 'left' : 'disconnected'}`);
  net.dirty.sleep = true; net.dirty.players = true; if (was) checkSleep();
}
function hostOnClose(cid) { const pid = net.cidToPid.get(cid); if (pid) hostDrop(pid, false); }
function handleReq(pl, m) {   // guest requests: the host checks them against the real world, applies them and broadcasts the result
  const tx = m.tx | 0, ty = m.ty | 0, reach = (x, y) => Math.hypot((x + 0.5) * TILE - pl.x, (y + 0.5) * TILE - pl.y) < 64;
  switch (m.op) {
    case 'till': if (!reach(tx, ty) || !canTill(tx, ty)) return { ok: false }; tillTile(tx, ty); return { ok: true };
    case 'water': return { ok: reach(tx, ty) && worldWater(tx, ty) };
    case 'plant': { const s = soilAt(tx, ty); if (!reach(tx, ty) || !s || s.crop || !SEED[m.seed]) return { ok: false }; const msg = worldPlant(tx, ty, m.seed); return msg ? { ok: false, msg } : { ok: true }; }
    case 'fert': { const s = soilAt(tx, ty); if (!reach(tx, ty) || !s || s.crop || !FERT[m.item]) return { ok: false }; const msg = worldFert(tx, ty, m.item); return msg ? { ok: false, msg } : { ok: true }; }
    case 'harvest': { const s = soilAt(tx, ty); if (!reach(tx, ty) || !s || !s.crop || s.crop.withered || !cropRipe(s.crop)) return { ok: false }; return { ok: true, ...worldHarvest(tx, ty) }; }
    case 'clear': { const s = soilAt(tx, ty); if (!reach(tx, ty) || !s || !s.crop || !s.crop.withered) return { ok: false }; clearCrop(tx, ty); return { ok: true }; }
    case 'hit': { const o = World.objs[m.i | 0]; if (!o || o.gone || !TOOLS[m.tool] || TOOLS[m.tool].hits !== o.k || !reach(o.x, o.y)) return { ok: false }; hitObj(o); return { ok: true }; }
    case 'pickup': { const i = drops.findIndex(d => d.uid === m.u); if (i < 0) return { ok: false }; const d = drops[i]; drops.splice(i, 1); netDirty('drops'); return { ok: true, id: d.id, n: d.n, q: d.q }; }
    case 'dropitem': { if (!ITEMS[m.id]) return { ok: false }; addDrop({ k: 'drop', id: m.id, q: ITEMS[m.id].quality ? (m.q | 0 || 1) : undefined, n: Math.max(1, m.n | 0), x: pl.x, y: pl.y, age: -2, sy: 0 }); return { ok: true }; }
    case 'binadd': {
      const it = ITEMS[m.id]; if (!it || it.v == null) return { ok: false, msg: "That can't be sold." };
      const n = Math.max(1, m.n | 0), q = it.quality ? Math.max(1, Math.min(5, m.q | 0 || 1)) : undefined, ex = binItems.find(b => b.id === m.id && b.q === q && (b.owner || 'host') === pl.pid);
      if (!ex && binItems.length >= 10) return { ok: false, msg: 'The bin is full.' };
      if (ex) ex.n += n; else binItems.push({ id: m.id, n, q, owner: pl.pid });
      return { ok: true };
    }
    case 'binget': {
      const idx = m.idx | 0, b = binItems[idx]; if (!b) return { ok: false, msg: 'That is gone.' };
      if (net.wallet === 'individual' && (b.owner || 'host') !== pl.pid) return { ok: false, msg: 'That belongs to someone else.' };
      const take = m.half && b.n >= 2 ? Math.floor(b.n / 2) : b.n, out = { ok: true, id: b.id, n: take, q: b.q };
      b.n -= take; if (b.n <= 0) binItems.splice(idx, 1); return out;
    }
  }
  return { ok: false };
}
// sleeping and pausing in co-op
function sleepCounts() { return net.role === 'host' ? { ready: net.sleepReady.size, total: onlinePids().length } : net.sleepInfo; }
function sleepPressed() {
  if (net.role === 'none') { sleepUntilMorning(); return; }
  if (net.state !== 'open' && net.state !== 'joined' && net.role === 'host' && onlinePids().length === 1) { sleepUntilMorning(); return; }   // co-op offline: behaves like single player
  net.myReady = !net.myReady;
  if (net.role === 'host') hostSleep('host', net.myReady); else netSend({ t: 'sleep', ready: net.myReady });
}
function hostSleep(pid, ready) { if (ready) net.sleepReady.add(pid); else net.sleepReady.delete(pid); net.dirty.sleep = true; checkSleep(); }
function checkSleep() {
  const on = onlinePids(); net.dirty.sleep = true;
  if (net.sleepReady.size && on.every(p => net.sleepReady.has(p))) { net.sleepReady.clear(); net.myReady = false; paused = false; Input.reset(); startNewDay(); }
}
function allInMenu() { return (paused || invOpen) && [...net.players.values()].every(p => !p.online || p.menu); }
function netAfterNewDay() {
  if (net.role !== 'host') return;
  net.sleepReady.clear(); net.myReady = false; netDirtyAll(); net.dirty.players = true; netBroadcast({ t: 'newday' });
}
// ---- host: periodic broadcasts ----
function playersList() {
  const L = [{ pid: 'host', name: character.name, look: character.look, x: Math.round(player.x * 10) / 10, y: Math.round(player.y * 10) / 10, fx: player.fx, fy: player.fy, mv: player.moving, held: slots[active] ? slots[active].id : null, rdy: net.sleepReady.has('host') }];
  for (const p of net.players.values()) if (p.online) L.push({ pid: p.pid, name: p.name, look: p.look, x: p.x, y: p.y, fx: p.fx, fy: p.fy, mv: p.mv, held: p.held, rdy: net.sleepReady.has(p.pid) });
  return L;
}
function broadcastPlayers() { const list = playersList(); applyPlayersList(list, 'host'); netBroadcast({ t: 'players', list }); }
function applyPlayersList(list, meId) {
  const seen = new Set();
  for (const e of list || []) {
    if (!e || e.pid === meId) continue; seen.add(e.pid);
    let r = net.remote.get(e.pid);
    if (!r) { r = { pl: new Player(+e.x || 0, +e.y || 0) }; net.remote.set(e.pid, r); }
    r.pl.look = cleanLook(e.look); r.name = String(e.name || 'Player').slice(0, 20); r.tx = +e.x || 0; r.ty = +e.y || 0; r.fx = e.fx | 0; r.fy = e.fy | 0; r.mv = !!e.mv; r.held = e.held && ITEMS[e.held] ? e.held : null; r.rdy = !!e.rdy;
  }
  for (const pid of [...net.remote.keys()]) if (!seen.has(pid)) net.remote.delete(pid);
}
function netSmooth(dt) {
  for (const r of net.remote.values()) { const p = r.pl, k = Math.min(1, dt * 12); p.x += (r.tx - p.x) * k; p.y += (r.ty - p.y) * k; p.fx = r.fx; p.fy = r.fy; p.moving = !!r.mv; p.anim = p.moving ? p.anim + dt : 0; p.heldId = r.held; p.sy = p.y; }
}
function flushWorld() {
  const d = net.dirty; if (!Object.keys(d).length) return;
  const m = { t: 'world' };
  if (d.soil) m.soil = soilArr(); if (d.gone) m.gone = goneArr(); if (d.drops) m.drops = dropsArr();
  if (d.bin) m.bin = binItems.map(b => ({ id: b.id, n: b.n, q: b.q, o: b.owner }));
  if (d.clock) m.clock = { ...clock }; if (d.gold && net.wallet === 'shared') m.gold = gold;
  if (d.hits) m.hits = d.hits; if (d.sleep) m.sleep = sleepCounts();
  net.dirty = {}; netBroadcast(m);
}
function hostUpdate(dt) {
  if (net.hostRetry && net.t >= net.hostRetry.at) { const a = net.hostRetry.attempt; net.hostRetry = null; try { net.tp.destroy(); } catch (e) {} netOpenHost(a); }
  for (const pl of [...net.players.values()]) { if (pl.online && net.t - pl.last > 8) hostDrop(pl.pid, false); else if (pl.pending && net.t - pl.last > 120) { net.cidToPid.delete(pl.cid); net.players.delete(pl.pid); } }
  net.tPos += dt; net.tFlush += dt; net.tClock += dt; net.tPing += dt;
  const bs = JSON.stringify(binItems); if (bs !== net.binSig) { net.binSig = bs; net.dirty.bin = true; }
  if (net.wallet === 'shared' && net.goldSig !== gold) { net.goldSig = gold; net.dirty.gold = true; }
  if (net.tPos >= 0.1) { net.tPos = 0; broadcastPlayers(); }
  if (net.tFlush >= 0.2) { net.tFlush = 0; flushWorld(); }
  if (net.tClock >= 1) { net.tClock = 0; net.dirty.clock = true; }
  if (net.tPing >= 2) { net.tPing = 0; netBroadcast({ t: 'ping' }); }
}
// ---- guest ----
function netJoin(code) {
  netStop(false);
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) { net.status = 'Enter the 6-character code from the host.'; net.state = 'failed'; return; }
  net.role = 'guest'; net.state = 'connecting'; net.code = code; net.pid = devPid(); net.t = 0; net.connT = 0; net.status = 'Connecting...'; net.hasState = false; net.myReady = false; net.remote.clear(); net.lastHost = 0;
  netWake(true); guestConnect();
}
function guestConnect() {
  if (net.tp) { try { net.tp.destroy(); } catch (e) {} }
  const tp = net.tp = makeTransport();
  tp.on({
    open: cid => { if (net.tp !== tp) return; net.hostCid = cid; tp.send(cid, { t: 'hello', pid: net.pid, ver: VERSION }); },
    data: (cid, m) => { if (net.tp === tp) guestOnData(cid, m); },
    close: () => { if (net.tp === tp && net.state === 'joined') net.lastHost = net.t - 100; },   // treat as silence: go straight to the waiting screen
    error: err => {
      if (net.tp !== tp || net.state !== 'connecting') return;
      net.state = 'failed';
      net.status = err === 'peer-unavailable' ? 'Host not found. Check the code, and make sure the host is in the game.' : err === 'load-failed' ? 'Could not load the multiplayer library. Are you online?' : 'Could not connect (' + err + ').';
    }
  });
  tp.join(PEER_PREFIX + net.code);
}
function guestOnData(cid, m) {
  if (!m || typeof m !== 'object') return;
  net.lastHost = net.t;
  if (net.state === 'waiting' && ['players', 'world', 'ping', 'res'].includes(m.t)) { net.state = 'joined'; toast('Reconnected'); netSend({ t: 'resync' }); netSend(statePacket()); }
  switch (m.t) {
    case 'reject': net.state = 'failed'; net.status = m.why === 'version' ? `Different game versions (host ${m.host}, you ${VERSION}). Refresh the page and try again.` : m.why === 'full' ? 'That game is full (4 players).' : 'The host refused the connection.'; if (scene === 'create') setScene('join'); try { net.tp.destroy(); } catch (e) {} break;
    case 'needchar': pendingSlot = { mode: 'join' }; draft = { skin: 1, hair: 1, shirt: 0, pants: 0, wallet: 'shared' }; nameInput.value = ''; net.status = ''; setScene('create'); break;
    case 'welcome': guestWelcome(m); break;
    case 'players': applyPlayersList(m.list, net.pid); break;
    case 'world': applyWorldMsg(m); break;
    case 'res': { const cb = net.pending.get(m.rid); if (cb) { net.pending.delete(m.rid); cb(m); } break; }
    case 'newday': fadeT = 1.2; net.myReady = false; break;
    case 'paid': gold = m.gold; toast(`Shipping bin: +${m.amount}${CURRENCY}`); break;
    case 'end': leaveToHome('The host ended the session. Your progress is saved on their game.'); break;
  }
}
function guestWelcome(m) {
  const keep = net.hasState ? { slots: slots.map(s => s && { ...s }), tier, active, canTier, canWater, name: character.name, look: { ...character.look }, gold: m.wallet === 'individual' ? gold : null, x: player.x, y: player.y } : null;
  newWorldState(); applySave(m.data);
  net.wallet = m.wallet === 'individual' ? 'individual' : 'shared'; net.code = m.code || net.code; net.pid = m.pid || net.pid;
  if (keep) {   // reconnecting: your own inventory and position are newer than the host's copy
    for (let i = 0; i < MAXSLOTS; i++) slots[i] = keep.slots[i] || null;
    tier = keep.tier; active = keep.active; canTier = keep.canTier; canWater = keep.canWater; character.name = keep.name; Object.assign(character.look, keep.look);
    if (keep.gold !== null) gold = keep.gold; player.x = keep.x; player.y = keep.y;
  }
  net.pending.clear(); net.hasState = true; net.state = 'joined'; net.lastHost = net.t; net.status = '';
  if (scene !== 'play') enterPlayGuest(); else snapCam();
  netSend(statePacket());
}
function enterPlayGuest() { currentSave = null; scene = 'play'; paused = false; pauseView = 'main'; invOpen = false; binOpen = false; hint = 8; fadeT = 1; debug = false; Input.reset(); snapCam(); nameInput.style.display = 'none'; codeInput.style.display = 'none'; }
function statePacket() { return { t: 'pstate', slots: slots.map(s => s ? { id: s.id, n: s.n, q: s.q } : null), tier, active, can: { w: canWater, t: canTier }, x: Math.round(player.x), y: Math.round(player.y) }; }
function applyWorldMsg(m) {
  if (m.soil) soilFromArr(m.soil);
  if (m.gone) goneFromArr(m.gone);
  if (m.drops) dropsMerge(m.drops);
  if (m.bin) { binItems.length = 0; for (const b of m.bin) if (b && ITEMS[b.id]) binItems.push({ id: b.id, n: b.n, q: b.q, owner: b.o }); if (binSel >= binItems.length) binSel = -1; }
  if (m.clock) Object.assign(clock, { year: m.clock.year, month: m.clock.month, day: m.clock.day, min: m.clock.min });
  if (typeof m.gold === 'number') gold = m.gold;
  if (m.hits) for (const i of m.hits) { const o = World.objs[i]; if (o) o.shake = 0.25; }
  if (m.sleep) net.sleepInfo = m.sleep;
}
function guestUpdate(dt) {
  net.tPos += dt; net.tPing += dt; net.tState += dt;
  if (net.state === 'connecting') { net.connT += dt; if (net.connT > 20) { net.state = 'failed'; net.status = 'Could not reach the host. If you are on mobile data, try the same Wi-Fi as the host.'; try { net.tp.destroy(); } catch (e) {} } }
  else if (net.state === 'joined') {
    if (net.t - net.lastHost > 6) { net.state = 'waiting'; net.waitLeft = WAIT_SECS; net.tRetry = 0; return; }
    if (net.tPos >= 0.1) { net.tPos = 0; netSend({ t: 'pos', x: Math.round(player.x * 10) / 10, y: Math.round(player.y * 10) / 10, fx: player.fx, fy: player.fy, mv: player.moving, held: slots[active] ? slots[active].id : null }); }
    if (net.tState >= 3) { net.tState = 0; netSend(statePacket()); }
    if (net.tPing >= 2) { net.tPing = 0; netSend({ t: 'ping' }); }
    const mn = paused || invOpen; if (mn !== net.menuSent) { net.menuSent = mn; netSend({ t: 'menu', open: mn }); }
  } else if (net.state === 'waiting') {
    net.waitLeft -= dt; net.tRetry += dt;
    if (net.tRetry >= 3) { net.tRetry = 0; guestConnect(); }
    if (net.waitLeft <= 0) leaveToHome('The host did not come back. Your progress is saved on their game - rejoin with the same code later.');
  }
}
function netUpdate(dt) { if (net.role === 'none') return; net.t += dt; if (net.role === 'host') hostUpdate(dt); else guestUpdate(dt); }
function netResume() {   // the app came back to the foreground
  net.lastHost = net.t; for (const pl of net.players.values()) pl.last = net.t;
  if (net.role !== 'none') { netWake(true); if (net.tp) try { net.tp.resume(); } catch (e) {} if (net.role === 'guest' && net.state === 'joined') netSend({ t: 'ping' }); }
}
// guest actions: ask the host to change the world, and apply the item side effects when the host confirms
function consumeId(id) { let i = (slots[active] && slots[active].id === id) ? active : slots.findIndex(s => s && s.id === id); if (i < 0) return; slots[i].n -= 1; if (slots[i].n <= 0) slots[i] = null; }
function giveItem(id, n, q) { const left = addItem(id, n, q); if (left > 0) netReq('dropitem', { id, n: left, q }); }
function guestAct(a, it) {
  const at = { tx: a.tx, ty: a.ty };
  switch (a.kind) {
    case 'hit': netReq('hit', { i: a.o.i, tool: it.id }); break;
    case 'till': netReq('till', at); break;
    case 'water': if (canWater <= 0) { toast('The watering can is empty. Refill it at water.'); break; } netReq('water', at, r => { if (r.ok) canWater = Math.max(0, canWater - 1); }); break;
    case 'refill': canWater = CAN_CAP[canTier]; toast('Watering can refilled'); break;
    case 'plant': netReq('plant', { ...at, seed: it.id }, r => { if (r.ok) consumeId(it.id); else if (r.msg) toast(r.msg); }); break;
    case 'fert': netReq('fert', { ...at, item: it.id }, r => { if (r.ok) consumeId(it.id); else if (r.msg) toast(r.msg); }); break;
    case 'harvest': netReq('harvest', at, r => { if (r.ok) giveItem(r.id, 1, r.q); }); break;
    case 'clear': netReq('clear', at); break;
    case 'bin': openBin(); break;
    case 'soon': if (toastT <= 0) toast(`${ITEMS[it.id].n}: coming in a later update`); break;
  }
}
function ownerLook(o) { if (o === myPid()) return character.look; const r = net.remote.get(o); return r ? r.pl.look : null; }

// ---------- menus ----------
let resetArm = false;
function cancelMenus() { dragReturn(); selSlot = -1; hotTipT = 0; resetArm = false; Input.reset(); }
function pauseGame() { if (scene === 'play' && !paused) { paused = true; pauseView = 'main'; if (binOpen) closeBin(); invOpen = false; cancelMenus(); saveGame(); } }
function toggleInv() { if (paused) return; if (binOpen) closeBin(); else invOpen = !invOpen; cancelMenus(); }
function openView(v) { pauseView = v; clScroll = 0; resetArm = false; delArm = ''; }
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (net.role === 'none') pauseGame(); } else netResume(); });
addEventListener('blur', () => { if (net.role === 'none') pauseGame(); });
addEventListener('pagehide', saveGame);
Input.attach(canvas, () => ui, () => scene !== 'play' || paused || invOpen || (net.role === 'guest' && net.state !== 'joined'));
Input.onScroll = dy => { if (scene !== 'play' ? scene !== 'title' && scene !== 'home' && scene !== 'create' && scene !== 'join' : (paused && pauseView !== 'main')) clScroll += dy; };
Input.onWheel = d => { if (!paused && !invOpen) { active = (active + d + HOTBAR) % HOTBAR; hotTipT = 0; } };
Input.onKey = code => {
  if (scene !== 'play') { menuKey(code); return; }
  if (code === 'Backquote' || code === 'F3') { if (devMode) debug = !debug; }
  else if (code === 'KeyP') { paused ? (paused = false) : pauseGame(); }
  else if (code === 'Escape') {
    if (paused) { pauseView !== 'main' ? openView('main') : (paused = false); } else if (invOpen) toggleInv(); else pauseGame();
  } else if (code === 'KeyI' || code === 'Tab') toggleInv();
  else if (/^Digit[0-9]$/.test(code) && !paused && !invOpen) { active = (+code[5] + 9) % 10; hotTipT = 0; }
};

function update(dt) {
  const frozen = paused || invOpen;   // only co-op keeps the world running behind a menu
  if (!frozen) playSeconds += dt;
  player.update(dt, frozen ? { x: 0, y: 0 } : Input.vector());
  actionCd = Math.max(0, actionCd - dt); swingT = Math.max(0, swingT - dt); toastT = Math.max(0, toastT - dt);
  if (!frozen && actionCd <= 0 && Input.consumeAction()) doAction();
  updateWorld(dt); if (net.role !== 'guest' && !(net.role === 'host' && allInMenu())) updateClock(dt);
  netSmooth(dt);
  const c = camTarget(), k = 1 - Math.pow(0.001, dt);
  cam.x += (c.x - cam.x) * k; cam.y += (c.y - cam.y) * k;
  hint = Math.max(0, hint - dt);
}

// ---------- time and calendar ----------
const MONTH_NAMES = ['Month 1', 'Month 2', 'Month 3', 'Month 4', 'Month 5', 'Month 6', 'Month 7', 'Month 8', 'Month 9', 'Month 10', 'Month 11', 'Month 12']; // PLACEHOLDERS - replace with the final island month names
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'], WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SEASON_COLORS = ['#9be89b', '#ffd75e', '#ff9a4d', '#9fd3ff'];   // 3 months per season: months 1-3 spring ... 10-12 winter
const GRASS = [['#82c24a', '#6fae3c', '#a0d65e'], ['#3a8530', '#2e7126', '#4a9b3a'], ['#a8923f', '#8f7a33', '#c2a84f'], ['#dfe8ef', '#c8d6e0', '#f4f8fb']];
const CANOPY = [['#5aa84a', '#f2a7c3'], ['#1f6a28', '#2f8a34'], ['#c4622a', '#e08a35'], ['#58807a', '#a9c8c2']];
const SEASON_TINT = [[210, 240, 255, 0.05], [255, 205, 80, 0.13], [255, 140, 50, 0.12], [190, 215, 255, 0.16]];
const LIGHT = [[360, 255, 170, 120, 0.22], [480, 255, 255, 255, 0], [1020, 255, 255, 255, 0], [1140, 255, 140, 70, 0.28], [1260, 20, 30, 80, 0.55], [1320, 10, 15, 60, 0.72], [1560, 5, 8, 40, 0.78]];
const TIME_SPEEDS = [1, 5, 20, 60];
let timeSpeed = 1, timeFrozen = false, lateNotified = false, fadeT = 0;
const seasonIdx = () => Math.floor((clock.month - 1) / 3);
function fmtTime(m) { const h = Math.floor(m / 60) % 24, mm = Math.floor((m % 60) / 10) * 10; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }
function updateClock(dt) {
  if (timeFrozen || clock.min >= DAY_END) return;
  clock.min = Math.min(DAY_END, clock.min + dt * timeSpeed);
  if (clock.min >= DAY_END && !lateNotified) { lateNotified = true; toast('It is very late. Sleep from the pause menu (temporary).'); }
}
function overlapsPlayer(o) { const h = player.hb, b = o.hb; return h.x < b.x + b.w + 2 && h.x + h.w > b.x - 2 && h.y < b.y + b.h + 2 && h.y + h.h > b.y - 2; }
function startNewDay() {   // advance the calendar; growth and regrowth tick once per new day
  clock.day++; if (clock.day > 28) { clock.day = 1; clock.month++; if (clock.month > 12) { clock.month = 1; clock.year++; } }
  clock.min = DAY_START; lateNotified = false; growFarm(); payShipping(); netAfterNewDay();
  for (const o of World.objs) if (o.gone) { o.rg -= 1; if (o.rg <= 0) { if (overlapsPlayer(o)) o.rg = 1; else { o.gone = false; o.hp = undefined; } } }
  fadeT = 1.2; saveGame();
}
function sleepUntilMorning() { paused = false; Input.reset(); startNewDay(); }   // temporary stand-in for a bed
function setDate(y, m, d) {   // season always follows the month
  if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
  Object.assign(clock, { year: Math.max(0, y), month: m, day: Math.max(1, Math.min(28, d)) });
}
function setTimeStep(d) { clock.min = Math.max(DAY_START, Math.min(DAY_END, Math.round(clock.min / 60) * 60 + d)); lateNotified = clock.min >= DAY_END; }
function lightAt(m) {
  for (let i = 1; i < LIGHT.length; i++) if (m <= LIGHT[i][0]) { const a = LIGHT[i - 1], b = LIGHT[i], t = (m - a[0]) / (b[0] - a[0]); return [1, 2, 3, 4].map(k => a[k] + (b[k] - a[k]) * t); }
  return LIGHT[LIGHT.length - 1].slice(1);
}
function drawLight() {   // season tint + day/night overlay, with a soft glow around the player at night
  const W = canvas.width, H = canvas.height, st = SEASON_TINT[seasonIdx()];
  if (st) { ctx.fillStyle = `rgba(${st[0]},${st[1]},${st[2]},${st[3]})`; ctx.fillRect(0, 0, W, H); }
  const [r, g, b, a] = lightAt(clock.min); if (a <= 0.005) return;
  const gl = Math.max(0, Math.min(1, (a - 0.3) / 0.4)), c = `${Math.round(r)},${Math.round(g)},${Math.round(b)}`;
  if (gl > 0) {
    const cx = (player.x - Math.round(cam.x)) * scale, cy = (player.y - 10 - Math.round(cam.y)) * scale, R = 4.5 * TILE * scale;
    const gr = ctx.createRadialGradient(cx, cy, R * 0.08, cx, cy, R);
    gr.addColorStop(0, `rgba(${c},${a * (1 - 0.8 * gl)})`); gr.addColorStop(0.5, `rgba(${c},${a * (1 - 0.4 * gl)})`); gr.addColorStop(1, `rgba(${c},${a})`);
    ctx.fillStyle = gr;
  } else ctx.fillStyle = `rgba(${c},${a})`;
  ctx.fillRect(0, 0, W, H);
}
function drawClock() {
  const x = safe.l + 8 * dpr, y = safe.t + 8 * dpr, w = 170 * dpr, h = 62 * dpr, late = clock.min >= DAY_END;
  ctx.fillStyle = 'rgba(14,24,38,.82)'; ctx.fillRect(x, y, w, h); ctx.lineWidth = 2 * dpr; ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.strokeRect(x, y, w, h);
  txt(fmtTime(clock.min), x + 10 * dpr, y + 17 * dpr, 18 * dpr, late ? '#ff8a80' : '#fff', 'left', true);
  txt(`${WEEKDAYS[(clock.day - 1) % 7]} ${clock.day}  ${MONTH_NAMES[clock.month - 1]}`, x + 10 * dpr, y + 37 * dpr, 12 * dpr, '#fff');
  txt(`${SEASONS[seasonIdx()]}, Year ${clock.year}`, x + 10 * dpr, y + 52 * dpr, 11 * dpr, SEASON_COLORS[seasonIdx()]);
  const gy = y + h + 6 * dpr; ctx.fillStyle = 'rgba(14,24,38,.82)'; ctx.fillRect(x, gy, w, 26 * dpr); ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.strokeRect(x, gy, w, 26 * dpr);
  drawStar(x + 14 * dpr, gy + 13 * dpr, 7 * dpr, '#ffd75e'); txt(`${gold}${CURRENCY}${net.wallet === 'individual' && net.role !== 'none' ? ' (yours)' : ''}${binTotal() + pendingGold ? `   (+${binTotal() + pendingGold} tomorrow)` : ''}`, x + 28 * dpr, gy + 13 * dpr, 12 * dpr, '#ffd75e', 'left', true);
  if (net.role !== 'none') {
    const ny2 = gy + 32 * dpr, sc = sleepCounts(), online = net.role === 'host' ? onlinePids().length : net.remote.size + 1;
    ctx.fillStyle = 'rgba(14,24,38,.82)'; ctx.fillRect(x, ny2, w, 24 * dpr); ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.strokeRect(x, ny2, w, 24 * dpr);
    const st = net.role === 'host' ? (net.state === 'open' ? `Code ${net.code}  ${online}/${MAX_PLAYERS}` : net.state === 'starting' ? 'Starting co-op...' : 'Co-op offline') : `Co-op ${net.code}  ${online}/${MAX_PLAYERS}`;
    txt(st + (sc.ready > 0 ? `   zZ ${sc.ready}/${sc.total}` : ''), x + 10 * dpr, ny2 + 12 * dpr, 11 * dpr, net.state === 'offline' ? '#ff8a80' : '#9be89b', 'left', true);
  }
}

// ---------- tools, resources, ground items ----------
// REGROW values are in in-game days
const SWING = 0.28, ACT_CD = 0.4, REGROW = { tree: 5, rock: 3 }, MAXHP = { tree: 4, rock: 3 }, REGROW_STEPS = [1, 10, 60];
const TOOLS = { axe: { hits: 'tree' }, pickaxe: { hits: 'rock' }, shovel: {}, hoe: {}, watering_can: {} };
let regrowMul = 1, instaBreak = false, actionCd = 0, swingT = 0, toastMsg = '', toastT = 0;
function toast(m) { toastMsg = m; toastT = 1.6; }
function facePoint(d) { return { tx: Math.floor((player.x + player.fx * d) / TILE), ty: Math.floor((player.y - 4 + player.fy * d) / TILE) }; }
function findTarget(kind) {   // tree/rock on the tile the player is facing
  for (const d of [10, 16, 22]) { const { tx, ty } = facePoint(d); for (const o of World.objs) if (o.k === kind && !o.gone && o.x === tx && o.y === ty) return o; }
  return null;
}
function breakObj(o) {
  o.gone = true; o.rg = REGROW[o.k]; o.shake = 0; netDirty('gone');
  const id = o.k === 'tree' ? 'wood' : 'stone', n = o.k === 'tree' ? 3 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = 6 + Math.random() * 8; addDrop({ k: 'drop', id, n: 1, x: o.x * TILE + 8 + Math.cos(a) * r, y: o.y * TILE + 10 + Math.sin(a) * r * 0.6, age: 0, sy: 0 }); }
}
function hitObj(o) {
  if (o.hp === undefined) o.hp = MAXHP[o.k];
  o.hp -= instaBreak ? 99 : 1; o.shake = 0.25; if (net.role === 'host') (net.dirty.hits = net.dirty.hits || []).push(o.i);
  if (o.hp <= 0) breakObj(o);
}
// ---- farming ----
const CROPS = {   // seasons: 0 spring, 1 summer, 2 autumn, 3 winter; days = watered days needed to ripen
  turnip: { name: 'Turnip', seed: 'turnip_seeds', seasons: [0], days: 4 },
  tomato: { name: 'Tomato', seed: 'tomato_seeds', seasons: [1], days: 6 },
  pumpkin: { name: 'Pumpkin', seed: 'pumpkin_seeds', seasons: [2], days: 8 }
};
const SEED = {}; for (const k in CROPS) SEED[CROPS[k].seed] = k;
const FERT = { fert_basic: 1, fert_quality: 2, fert_deluxe: 3, fert_perfect: 4 };
const LUCKS = [0, 0.25, 0.5, 1]; let luck = 0.25;   // chance of the "lucky" extra star
const rev35 = () => 3 + Math.floor(Math.random() * 3);   // soil fades back after 3-5 days
const soilAt = (tx, ty) => soil.get(ty * MW + tx);
const cropRipe = c => c.age >= CROPS[c.id].days;
function tileBlocked(tx, ty) { for (const o of World.objs) if (!o.gone && tx >= o.x && tx < o.x + o.w && ty >= o.y && ty < o.y + o.h) return true; return false; }
function canTill(tx, ty) { const t = World.at(tx, ty); return (t === T.GRASS || t === T.DIRT) && !soilAt(tx, ty) && !tileBlocked(tx, ty); }   // future: dirt only
function findCropTile() { for (const d of [16, 10, 22]) { const p = facePoint(d), s = soilAt(p.tx, p.ty); if (s && s.crop && (s.crop.withered || cropRipe(s.crop))) return p; } return null; }
function findBin() { for (const d of [10, 16, 22]) { const p = facePoint(d), o = World.objs.find(q => q.k === 'bin' && p.tx >= q.x && p.tx < q.x + q.w && p.ty >= q.y && p.ty < q.y + q.h); if (o) return { tx: o.x, ty: o.y }; } return null; }
function resolveAction(it) {   // what would USE do right now?
  const cp = findCropTile(); if (cp) return { kind: soilAt(cp.tx, cp.ty).crop.withered ? 'clear' : 'harvest', tx: cp.tx, ty: cp.ty };
  const bn = findBin(); if (bn) return { kind: 'bin', tx: bn.tx, ty: bn.ty };
  const id = it && it.id, p = facePoint(16), tx = p.tx, ty = p.ty, s = soilAt(tx, ty), none = { kind: 'none', tx, ty };
  if (id === 'axe' || id === 'pickaxe') { const o = findTarget(TOOLS[id].hits); return o ? { kind: 'hit', o, tx: o.x, ty: o.y, swing: true } : none; }
  if (id === 'hoe') return canTill(tx, ty) ? { kind: 'till', tx, ty, swing: true } : none;
  if (id === 'watering_can') {
    if (s) return { kind: 'water', tx, ty, swing: true };
    for (const d of [16, 10, 22]) { const q = facePoint(d); if (World.at(q.tx, q.ty) <= T.SHALLOW) return { kind: 'refill', tx: q.tx, ty: q.ty, swing: true }; }
    return none;
  }
  if (id && SEED[id]) return (s && !s.crop) ? { kind: 'plant', tx, ty, swing: true } : none;
  if (id && FERT[id]) return (s && !s.crop) ? { kind: 'fert', tx, ty } : none;
  if (id === 'shovel') return { kind: 'soon', tx, ty, swing: true };
  return none;
}
function consumeHeld() { const it = slots[active]; it.n -= 1; if (it.n <= 0) slots[active] = null; }
function tillTile(tx, ty) { soil.set(ty * MW + tx, { rev: rev35(), water: false, fert: 0 }); netDirty('soil'); }
function worldWater(tx, ty) { const s = soilAt(tx, ty); if (!s || s.water) return false; s.water = true; netDirty('soil'); return true; }
function waterTile(tx, ty) {
  if (!soilAt(tx, ty) || soilAt(tx, ty).water) return;
  if (canWater <= 0) { toast('The watering can is empty. Refill it at water.'); return; }
  if (worldWater(tx, ty)) canWater--;
}
function worldPlant(tx, ty, seedId) {   // world side of planting; returns an error message or null
  const id = SEED[seedId], def = CROPS[id];
  if (!def.seasons.includes(seasonIdx())) return `${def.name} can't be planted in ${SEASONS[seasonIdx()]}.`;
  soilAt(tx, ty).crop = { id, age: 0, withered: false }; netDirty('soil'); return null;
}
function plantSeed(tx, ty, it) { const msg = worldPlant(tx, ty, it.id); if (msg) toast(msg); else consumeHeld(); }
function worldFert(tx, ty, itemId) { const s = soilAt(tx, ty); if (s.fert) return 'This soil is already fertilised.'; s.fert = FERT[itemId]; netDirty('soil'); return null; }
function fertilise(tx, ty, it) { const msg = worldFert(tx, ty, it.id); if (msg) toast(msg); else consumeHeld(); }
function rollQuality(t) { if (t <= 0) return 1; if (t >= 4) return 5; return t + 1 + (Math.random() < luck ? 1 : 0); }   // never worse than the tier below
function clearCrop(tx, ty) { const s = soilAt(tx, ty); s.crop = null; s.fert = 0; s.rev = rev35(); netDirty('soil'); }
function worldHarvest(tx, ty) { const s = soilAt(tx, ty), id = s.crop.id, q = rollQuality(s.fert); clearCrop(tx, ty); return { id, q }; }
function harvestCrop(tx, ty) {
  const r = worldHarvest(tx, ty);
  if (addItem(r.id, 1, r.q) > 0) addDrop({ k: 'drop', id: r.id, q: r.q, n: 1, x: tx * TILE + 8, y: ty * TILE + 12, age: 0, sy: 0 });   // no room: left on the floor
}
function growFarm() {   // runs each new morning: wither out-of-season crops, grow watered ones, dry the soil, fade unplanted soil
  const si = seasonIdx();
  for (const [k, s] of [...soil]) {
    const c = s.crop;
    if (c) {
      const def = CROPS[c.id];
      if (!c.withered && !def.seasons.includes(si)) c.withered = true;
      else if (!c.withered && c.age < def.days && s.water) c.age++;
    } else if (--s.rev <= 0) { soil.delete(k); continue; }
    s.water = false;
  }
}
function payShipping() {   // the bin sells when the day changes; with individual wallets each owner is paid
  const per = {}; for (const b of binItems) { const o = b.owner || 'host'; per[o] = (per[o] || 0) + stackValue(b); }
  const sum = Object.values(per).reduce((a, b) => a + b, 0) + pendingGold;
  if (net.role === 'host' && net.wallet === 'individual') {
    const mine = (per.host || 0) + pendingGold; if (mine > 0) { gold += mine; toast(`Shipping bin: +${mine}${CURRENCY}`); }
    for (const [pid, v] of Object.entries(per)) if (pid !== 'host' && net.records[pid]) { net.records[pid].gold = (net.records[pid].gold || 0) + v; const pl = net.players.get(pid); if (pl && pl.online) net.tp.send(pl.cid, { t: 'paid', amount: v, gold: net.records[pid].gold }); }
  } else if (sum > 0) { gold += sum; toast(`Shipping bin: +${sum}${CURRENCY}`); }
  binItems.length = 0; pendingGold = 0; binSel = -1;
}
function soilInfo() {
  const p = facePoint(16), s = soilAt(p.tx, p.ty), c = s && s.crop;
  return `(${p.tx},${p.ty}) ` + (!s ? 'untilled' : `tilled${s.water ? ' wet' : ''} fert${s.fert}` + (c ? ` ${CROPS[c.id].name} ${c.age}/${CROPS[c.id].days}${c.withered ? ' WITHERED' : ''}` : ` revert ${s.rev}d`));
}
// ---- shipping bin ----
function openBin() { cancelMenus(); invOpen = true; binOpen = true; }
function closeBin() { dragReturn(); binOpen = false; invOpen = false; binSel = -1; }   // items stay in the bin until the day ends
function binTotal() { let t = 0; for (const b of binItems) t += stackValue(b); return t; }
function binAdd(h) {   // put a stack (back) into the bin
  if (net.role === 'guest') { const it = { id: h.id, n: h.n, q: h.q }; netReq('binadd', it, r => { if (!r.ok) { giveItem(it.id, it.n, it.q); if (r.msg) toast(r.msg); } }); return; }
  const o = h.owner || 'host', ex = binItems.find(b => b.id === h.id && b.q === h.q && (b.owner || 'host') === o);
  if (ex) ex.n += h.n; else binItems.push({ id: h.id, n: h.n, q: h.q, owner: o });
}
function binGuestTake(idx, half) {   // guests ask the host for a stack from the bin
  drag.waitBin = true; drag.mode = 'binwait';
  netReq('binget', { idx, half }, r => {
    if (!r.ok) { toast(r.msg || 'Could not take that.'); drag.waitBin = false; if (drag.mode === 'binwait') { drag.mode = ''; drag.down = false; } return; }
    const item = { id: r.id, n: r.n, q: r.q };
    if (drag.down && drag.waitBin) { drag.held = item; drag.mode = half ? 'binsplit' : 'bin'; drag.waitBin = false; } else giveItem(item.id, item.n, item.q);
  });
}

function binCellAt(x, y) { const r = binHit.find(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h); return r ? r.idx : -1; }
function placeFromBin(i) {   // a stack dragged out of the bin: only into an empty slot or onto the same item
  const h = drag.held; if (i < 0) { dragReturn(); return; }
  const t = slots[i], max = ITEMS[h.id].max;
  if (!t) slots[i] = ITEMS[h.id].quality ? { id: h.id, n: h.n, q: h.q } : { id: h.id, n: h.n };
  else if (t.id === h.id && t.q === h.q && max > 1) { const m = Math.min(max - t.n, h.n); t.n += m; if (h.n - m > 0) { drag.held = { id: h.id, n: h.n - m, q: h.q }; dragReturn(); return; } }
  else { dragReturn(); return; }
  drag.held = null; drag.mode = ''; drag.down = false;
}
function shipHeld() {
  const h = drag.held;
  if (ITEMS[h.id].v == null) { toast("That can't be sold."); dragReturn(); return; }
  if (net.role === 'guest') { const it = { id: h.id, n: h.n, q: h.q }; drag.held = null; drag.mode = ''; drag.down = false; netReq('binadd', it, r => { if (!r.ok) { giveItem(it.id, it.n, it.q); toast(r.msg || 'The bin is full.'); } }); return; }
  const ex = binItems.find(b => b.id === h.id && b.q === h.q && (b.owner || 'host') === 'host');
  if (!ex && binItems.length >= 10) { toast('The bin is full.'); dragReturn(); return; }
  if (ex) ex.n += h.n; else binItems.push({ id: h.id, n: h.n, q: h.q, owner: 'host' });
  drag.held = null; drag.mode = ''; drag.down = false;
}
function returnBinItem(i) {
  const b = binItems[i]; if (!b) return;
  const left = addItem(b.id, b.n, b.q);
  if (left > 0) { b.n = left; toast('Backpack full'); } else binItems.splice(i, 1);
}
function drawBin(bx, by0, bw, bh, size, gap, pad, hdr) {
  binRect = { x: bx, y: by0, w: bw, h: bh }; binHit = [];
  panel(bx, by0, bw, bh);
  txt('Shipping Bin  (sold when the day ends)', bx + pad, by0 + hdr / 2 + 2 * dpr, 13 * dpr, '#fff', 'left', true);
  for (let i = 0; i < 10; i++) {
    const x = bx + pad + i * (size + gap), y = by0 + hdr, b = binItems[i] || null;
    drawSlot(-1, x, y, size, { item: b, sel: !!b && i === binSel });
    if (b) { binHit.push({ x, y, w: size, h: size, idx: i }); const ol = net.role !== 'none' ? ownerLook(b.owner || 'host') : null; if (ol) { ctx.fillStyle = lookColors(ol).shirt; ctx.fillRect(x + size - 9 * dpr, y + 2 * dpr, 7 * dpr, 7 * dpr); } }
  }
  txt(`Total: ${binTotal()}${CURRENCY}   |   take items back out any time today`, bx + pad, by0 + hdr + size + gap + 14 * dpr, 11 * dpr, '#9be89b', 'left', true);
}
function doAction() {   // use the held hotbar item on the tile in front
  const it = slots[active], a = resolveAction(it);
  if (a.kind === 'none') { if (it && TOOLS[it.id]) { actionCd = ACT_CD; swingT = SWING; } return; }
  actionCd = ACT_CD; if (a.swing) swingT = SWING;
  if (net.role === 'guest') { guestAct(a, it); return; }
  switch (a.kind) {
    case 'hit': hitObj(a.o); break;
    case 'till': tillTile(a.tx, a.ty); break;
    case 'water': waterTile(a.tx, a.ty); break;
    case 'refill': canWater = CAN_CAP[canTier]; toast('Watering can refilled'); break;
    case 'plant': plantSeed(a.tx, a.ty, it); break;
    case 'fert': fertilise(a.tx, a.ty, it); break;
    case 'harvest': harvestCrop(a.tx, a.ty); break;
    case 'clear': clearCrop(a.tx, a.ty); break;
    case 'bin': openBin(); break;
    case 'soon': if (toastT <= 0) toast(`${ITEMS[it.id].n}: coming in a later update`); break;
  }
}
function updateWorld(dt) {
  for (const o of World.objs) {
    if (o.shake > 0) o.shake = Math.max(0, o.shake - dt);
  }
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i]; d.age += dt; d.sy = d.y;
    if (d.age < 0.35) continue;
    const dx = player.x - d.x, dy = (player.y - 4) - d.y, dist = Math.hypot(dx, dy);
    if (dist < 28 && dist > 0.1) { const m = Math.min(dist, 140 * dt); d.x += dx / dist * m; d.y += dy / dist * m; }
    if (dist < 10) {
      if (net.role === 'guest') { if (!d.req) { d.req = true; netReq('pickup', { u: d.uid }, r => { d.req = false; if (r.ok) giveItem(r.id, r.n, r.q); }); } }
      else { const left = addItem(d.id, d.n, d.q); if (left <= 0) { drops.splice(i, 1); netDirty('drops'); } else { d.n = left; d.age = -2; toast('Backpack full'); } }
    }
  }
}
function regrowAll() { for (const o of World.objs) if (o.gone) { o.gone = false; o.hp = undefined; } netDirty('gone'); }
function resetMap() { regrowAll(); drops.length = 0; netDirty('drops'); }
function drawTarget() {   // highlight the tile USE would act on (green = something will happen)
  if (paused || invOpen) return;
  const it = slots[active], a = resolveAction(it), usable = it && (TOOLS[it.id] || SEED[it.id] || FERT[it.id]);
  if (a.kind === 'none' && !usable) return;
  const ok = a.kind !== 'none' && a.kind !== 'soon';
  ctx.fillStyle = ok ? 'rgba(124,252,138,.22)' : 'rgba(255,255,255,.08)'; ctx.fillRect(a.tx * TILE, a.ty * TILE, TILE, TILE);
  ctx.lineWidth = 1; ctx.strokeStyle = ok ? '#7CFC8A' : 'rgba(255,255,255,.4)'; ctx.strokeRect(a.tx * TILE + 0.5, a.ty * TILE + 0.5, TILE - 1, TILE - 1);
}
function drawSoil(x0, y0, x1, y1) {   // tilled / watered soil, fertiliser pip
  for (const [k, s] of soil) {
    const tx = k % MW, ty = (k / MW) | 0; if (tx < x0 || tx > x1 || ty < y0 || ty > y1) continue;
    const px = tx * TILE, py = ty * TILE;
    ctx.fillStyle = s.water ? '#4a2b17' : '#7a4b2a'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = s.water ? '#3a2111' : '#63391d'; ctx.fillRect(px, py + 3, TILE, 2); ctx.fillRect(px, py + 8, TILE, 2); ctx.fillRect(px, py + 13, TILE, 2);
    if (s.fert) { ctx.fillStyle = ['', '#cfd8e3', '#7fd0e6', '#ffd75e', '#ff7ae0'][s.fert]; ctx.fillRect(px + 1, py + 1, 2, 2); }
  }
}
function drawCrop(e) {   // placeholder crop sprites: growth stages, ripe fruit, withered
  const c = e.crop, cx = e.tx * TILE + 8, by0 = e.ty * TILE + 14;
  if (c.withered) { ctx.fillStyle = '#7a5a34'; ctx.fillRect(cx - 1, by0 - 7, 2, 7); ctx.fillRect(cx - 3, by0 - 8, 2, 2); ctx.fillRect(cx + 1, by0 - 6, 3, 2); return; }
  const r = c.age / CROPS[c.id].days, ripe = r >= 1;
  ctx.fillStyle = '#3f9a45';
  if (r <= 0) { ctx.fillRect(cx - 1, by0 - 2, 2, 2); return; }
  if (r < 0.34) { ctx.fillRect(cx - 1, by0 - 4, 2, 4); ctx.fillStyle = '#58b94f'; ctx.fillRect(cx - 3, by0 - 4, 2, 2); ctx.fillRect(cx + 1, by0 - 3, 2, 2); return; }
  const h = r < 0.67 ? 7 : 9;
  ctx.fillRect(cx - 1, by0 - h, 2, h); ctx.fillStyle = '#58b94f'; ctx.fillRect(cx - 4, by0 - h, 3, 2); ctx.fillRect(cx + 1, by0 - h + 2, 3, 2); if (h > 7) ctx.fillRect(cx - 4, by0 - 4, 3, 2);
  if (!ripe) return;
  if (c.id === 'turnip') { ctx.fillStyle = '#c04fa0'; ctx.fillRect(cx - 3, by0 - 5, 6, 3); ctx.fillStyle = '#f0e6e6'; ctx.fillRect(cx - 3, by0 - 2, 6, 2); }
  else if (c.id === 'tomato') { ctx.fillStyle = '#d94a3a'; ctx.fillRect(cx - 5, by0 - 9, 3, 3); ctx.fillRect(cx + 2, by0 - 6, 3, 3); ctx.fillRect(cx - 4, by0 - 4, 3, 3); }
  else { ctx.fillStyle = '#e8883a'; ctx.fillRect(cx - 4, by0 - 6, 8, 6); ctx.fillStyle = '#c9692a'; ctx.fillRect(cx - 1, by0 - 6, 1, 6); ctx.fillStyle = '#3f9a45'; ctx.fillRect(cx - 1, by0 - 8, 2, 2); }
}
function drawDrop(d) {
  const ic = ICONS[d.id]; if (!ic) return;
  const bob = Math.round(Math.sin(performance.now() / 250 + d.x)), hx = Math.round(d.x) - 4, hy = Math.round(d.y) - 8 + bob;
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(Math.round(d.x) - 3, Math.round(d.y) - 1, 6, 2);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const ch = ic.m[r][c]; if (ch !== '.') { ctx.fillStyle = ic.p[ch]; ctx.fillRect(hx + c, hy + r, 1, 1); } }
}

// ---------- world drawing ----------
const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
function drawTile(t, x, y, time) {
  const px = x * TILE, py = y * TILE, h = hash(x, y);
  const gp = GRASS[seasonIdx()];
  ctx.fillStyle = ['#25608a', '#4aa3c7', '#e3cf8f', gp[0], '#8a5a35'][t]; ctx.fillRect(px, py, TILE, TILE);
  if (t === T.GRASS) {
    if (h % 5 === 0) { ctx.fillStyle = gp[1]; ctx.fillRect(px + (h >> 3) % 12 + 2, py + (h >> 6) % 12 + 2, 2, 1); }
    if (h % 11 === 0) { ctx.fillStyle = gp[2]; ctx.fillRect(px + (h >> 4) % 12 + 2, py + (h >> 7) % 12 + 2, 1, 2); }
  } else if (t === T.SAND) {
    if (h % 4 === 0) { ctx.fillStyle = '#d1bb78'; ctx.fillRect(px + (h >> 3) % 13 + 1, py + (h >> 6) % 13 + 1, 2, 1); }
  } else if (t === T.DIRT) {
    ctx.fillStyle = '#7d5532'; if (h % 3 === 0) ctx.fillRect(px + (h >> 3) % 12 + 2, py + (h >> 6) % 12 + 2, 2, 1);
  } else if (t === T.SHALLOW) {
    if (Math.sin(time * 2 + x * 0.8 + y * 0.5) > 0.6) { ctx.fillStyle = '#7fd0e6'; ctx.fillRect(px + 4, py + 6, 6, 1); }
  } else if (h % 7 === 0) { ctx.fillStyle = '#2d6e9c'; ctx.fillRect(px + (h >> 3) % 10 + 2, py + (h >> 6) % 12 + 2, 4, 1); }
}
function drawObj(o) {
  const sh = o.shake > 0 ? (Math.floor(o.shake * 50) % 2 ? 1 : -1) : 0, px = o.x * TILE + sh, bottom = (o.y + o.h) * TILE;
  if (o.gone) { if (o.k === 'tree') { ctx.fillStyle = '#6b4423'; ctx.fillRect(px + 4, bottom - 5, 8, 5); ctx.fillStyle = '#8a5a35'; ctx.fillRect(px + 5, bottom - 6, 6, 2); } return; }
  if (o.k === 'tree') {
    const cx = px + 8, cp = CANOPY[seasonIdx()];
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(cx - 7, bottom - 3, 14, 3);
    ctx.fillStyle = '#6b4423'; ctx.fillRect(cx - 2, bottom - 9, 4, 9);
    ctx.fillStyle = cp[0]; ctx.fillRect(cx - 7, bottom - 21, 14, 10); ctx.fillRect(cx - 5, bottom - 25, 10, 4); ctx.fillRect(cx - 5, bottom - 12, 10, 3);
    ctx.fillStyle = cp[1]; ctx.fillRect(cx - 5, bottom - 22, 5, 4); ctx.fillRect(cx - 3, bottom - 25, 4, 2);
  } else if (o.k === 'rock') {
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(px + 1, bottom - 2, 14, 2);
    ctx.fillStyle = '#7d7f85'; ctx.fillRect(px + 2, bottom - 9, 12, 8); ctx.fillRect(px + 4, bottom - 11, 8, 2);
    ctx.fillStyle = '#a3a5ab'; ctx.fillRect(px + 4, bottom - 10, 4, 2); ctx.fillStyle = '#5f6167'; ctx.fillRect(px + 2, bottom - 3, 12, 2);
  } else if (o.k === 'fence') {
    ctx.fillStyle = '#9b7648'; ctx.fillRect(px, bottom - 9, TILE, 2); ctx.fillRect(px, bottom - 5, TILE, 2);
    ctx.fillStyle = '#7a5a34'; ctx.fillRect(px + 6, bottom - 12, 4, 12);
  } else if (o.k === 'bin') {
    const w = o.w * TILE;
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(px, bottom - 3, w, 3);
    ctx.fillStyle = '#8a5a35'; ctx.fillRect(px + 1, bottom - 13, w - 2, 12);
    ctx.fillStyle = '#6b4423'; ctx.fillRect(px + 1, bottom - 13, w - 2, 3);
    ctx.fillStyle = '#c9a26b'; ctx.fillRect(px + 3, bottom - 9, w - 6, 2); ctx.fillRect(px + 3, bottom - 5, w - 6, 2);
  } else if (o.k === 'house') {
    const w = o.w * TILE;
    ctx.fillStyle = '#c9a26b'; ctx.fillRect(px, bottom - 32, w, 32);
    ctx.fillStyle = '#b08850'; ctx.fillRect(px, bottom - 4, w, 4);
    ctx.fillStyle = '#a0452e'; ctx.fillRect(px - 4, bottom - 52, w + 8, 22);
    ctx.fillStyle = '#85371f'; ctx.fillRect(px - 4, bottom - 34, w + 8, 4);
    ctx.fillStyle = '#5b3a20'; ctx.fillRect(px + 26, bottom - 18, 12, 18);
    ctx.fillStyle = '#9fd3e6'; ctx.fillRect(px + 8, bottom - 22, 10, 10); ctx.fillRect(px + 46, bottom - 22, 10, 10);
  }
}
function drawDebugWorld() {
  const cx = Math.round(cam.x), cy = Math.round(cam.y);
  const x0 = Math.max(0, Math.floor(cx / TILE)), x1 = Math.min(MW, Math.ceil((cx + vw) / TILE));
  const y0 = Math.max(0, Math.floor(cy / TILE)), y1 = Math.min(MH, Math.ceil((cy + vh) / TILE));
  ctx.lineWidth = 1 / scale; ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.beginPath();
  for (let x = x0; x <= x1; x++) { ctx.moveTo(x * TILE, y0 * TILE); ctx.lineTo(x * TILE, y1 * TILE); }
  for (let y = y0; y <= y1; y++) { ctx.moveTo(x0 * TILE, y * TILE); ctx.lineTo(x1 * TILE, y * TILE); }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,60,60,.35)';
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (World.at(x, y) <= T.SHALLOW) ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
  ctx.strokeStyle = '#ffe14d';
  for (const o of World.objs) if (!o.gone) ctx.strokeRect(o.hb.x, o.hb.y, o.hb.w, o.hb.h);
  const h = player.hb; ctx.strokeStyle = '#4dff88'; ctx.strokeRect(h.x, h.y, h.w, h.h);
  ctx.fillStyle = '#fff'; ctx.font = '6px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('FARM (placeholder)', World.FARM.x * TILE, World.FARM.y * TILE - 20);
  ctx.fillText('TOWN (future)', World.TOWN.x * TILE, World.TOWN.y * TILE - 3);
  ctx.fillText('SPAWN', World.spawn.x - 10, World.spawn.y + 10);
}

// ---------- screen-space UI helpers ----------
function txt(s, x, y, size, color, align = 'left', bold = false) {
  ctx.font = `${bold ? 'bold ' : ''}${Math.round(size)}px monospace`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
function btn(x, y, w, h, label, fn, o = {}) {
  ui.push({ x, y, w, h, fn, tap: o.tap, hold: o.hold });
  ctx.fillStyle = o.bg || 'rgba(20,30,45,.88)'; ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 2 * dpr; ctx.strokeStyle = o.bd || 'rgba(255,255,255,.5)'; ctx.strokeRect(x, y, w, h);
  if (label) txt(label, x + w / 2, y + h / 2, o.fs || 14 * dpr, '#fff', 'center', true);
}
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(14,24,38,.96)'; ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 2 * dpr; ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.strokeRect(x, y, w, h);
}
const dim = () => { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, canvas.width, canvas.height); };
function drawIcon(id, x, y, size) {
  const ic = ICONS[id]; if (!ic) return;
  const ps = Math.max(1, Math.floor(size * 0.7 / 8)), ox = x + (size - 8 * ps) / 2, oy = y + (size - 8 * ps) / 2;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const ch = ic.m[r][c]; if (ch !== '.') { ctx.fillStyle = ic.p[ch]; ctx.fillRect(ox + c * ps, oy + r * ps, ps, ps); } }
}
function slotMetrics() {
  const gap = Math.max(2, Math.round(2 * dpr)), availW = canvas.width - safe.l - safe.r - 20 * dpr;
  return { gap, size: Math.floor(Math.min(56 * dpr, (availW - 12 * gap) / 11)) };
}
function drawSlot(i, x, y, s, o = {}) {
  ctx.fillStyle = 'rgba(20,30,45,.82)'; ctx.fillRect(x, y, s, s);
  const lw = Math.max(2, s * 0.06); ctx.lineWidth = lw;
  ctx.strokeStyle = o.sel ? '#ffd75e' : o.act ? '#ffffff' : 'rgba(255,255,255,.35)'; ctx.strokeRect(x + lw / 2, y + lw / 2, s - lw, s - lw);
  const it = o.item !== undefined ? o.item : slots[i];
  if (it) {
    drawIcon(it.id, x, y, s);
    if (it.n > 1) txt(String(it.n), x + s - 3 * dpr, y + s * 0.8, s * 0.26, '#fff', 'right', true);
    if (it.q) { drawStar(x + s * 0.2, y + s * 0.78, s * 0.13, '#ffd75e'); txt(String(it.q), x + s * 0.36, y + s * 0.8, s * 0.22, '#ffd75e', 'left', true); }
    if (it.id === 'watering_can') { const wx = x + s * 0.12, ww = s * 0.76, wy = y + s * 0.88; ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(wx, wy, ww, s * 0.07); ctx.fillStyle = '#4aa3c7'; ctx.fillRect(wx, wy, ww * canWater / CAN_CAP[canTier], s * 0.07); }
  }
  if (o.num != null) txt(String(o.num), x + 3 * dpr, y + s * 0.17, s * 0.24, 'rgba(255,255,255,.7)');
}

const QMULT = [1, 1, 1.25, 1.5, 1.75, 2];   // value multiplier by star quality
const stackValue = it => Math.round(ITEMS[it.id].v * it.n * QMULT[it.q || 1]);
function drawStar(cx, cy, r, color) {
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}
function tipLines(it) {
  const d = ITEMS[it.id], L = [{ t: d.n + (it.n > 1 ? `  x${it.n}` : ''), c: '#ffd75e', b: true }];
  if (d.quality) L.push({ t: `Quality: ${it.q || 1}/5 stars`, c: '#ffd75e' });
  L.push({ t: d.d, c: '#fff' });
  const cr = SEED[it.id]; if (cr) L.push({ t: `Season: ${CROPS[cr].seasons.map(i => SEASONS[i]).join(', ')}`, c: '#9fd3ff' });
  if (it.id === 'watering_can') L.push({ t: `Water: ${canWater}/${CAN_CAP[canTier]}`, c: '#7fd0e6' });
  if (d.v != null) L.push({ t: `Value: ${stackValue(it)}${CURRENCY}`, c: '#9be89b' });
  return L;
}
const by = (hy, size, f) => hy + size * f;
function drawHUD() {
  const W = canvas.width, H = canvas.height, s = 44 * dpr, y = safe.t + 28 * dpr;
  const xD = W - safe.r - s - 12 * dpr, xP = xD - s - 8 * dpr;
  if (devMode && net.role !== 'guest') btn(xD, y, s, s, 'DBG', () => { debug = !debug; }, { bg: debug ? 'rgba(77,255,136,.55)' : 'rgba(0,0,0,.4)', fs: 12 * dpr });
  btn(xP, y, s, s, '', pauseGame, { bg: 'rgba(0,0,0,.4)' });
  ctx.fillStyle = '#fff'; ctx.fillRect(xP + s * 0.32, y + s * 0.27, s * 0.12, s * 0.46); ctx.fillRect(xP + s * 0.56, y + s * 0.27, s * 0.12, s * 0.46);

  const { size, gap } = slotMetrics(), groupW = 11 * size + 12 * gap;
  const x0 = safe.l + (W - safe.l - safe.r - groupW) / 2, hy = H - safe.b - 10 * dpr - size;
  for (let i = 0; i < HOTBAR; i++) {
    const x = x0 + i * (size + gap);
    drawSlot(i, x, hy, size, { act: i === active, num: (i + 1) % 10 });
    ui.push({ x, y: hy, w: size, h: size, fn: () => { if (i === active && slots[i]) hotTipT = hotTipT > 0 ? 0 : 3; else { active = i; hotTipT = 0; } } });
  }
  const bx = x0 + 10 * size + 9 * gap + 3 * gap;
  btn(bx, hy, size, size, '', toggleInv, { bg: 'rgba(110,70,30,.9)' });
  ctx.fillStyle = '#c9a26b'; ctx.fillRect(bx + size * 0.22, by(hy, size, 0.3), size * 0.56, size * 0.46);
  ctx.fillStyle = '#8a5a35'; ctx.fillRect(bx + size * 0.22, by(hy, size, 0.3), size * 0.56, size * 0.12); ctx.fillRect(bx + size * 0.4, by(hy, size, 0.52), size * 0.2, size * 0.14);
  const A = 76 * dpr;
  btn(W - safe.r - A - 14 * dpr, hy - A - 16 * dpr, A, A, 'USE', () => {}, { hold: true, bg: 'rgba(180,90,30,.8)', fs: 15 * dpr });
  const hot = slots[active];
  if (hot && hotTipT > 0) {   // floating tooltip for the active hotbar item
    const L = tipLines(hot); ctx.font = `bold ${12 * dpr}px monospace`;
    const w = Math.min(W - 20 * dpr, Math.max(...L.map(l => ctx.measureText(l.t).width)) + 20 * dpr), lh = 16 * dpr, h = L.length * lh + 10 * dpr;
    const tx = Math.max(8 * dpr, Math.min(W - w - 8 * dpr, x0 + active * (size + gap) + size / 2 - w / 2)), ty = hy - h - 8 * dpr;
    panel(tx, ty, w, h); L.forEach((l, i) => txt(l.t, tx + 10 * dpr, ty + 5 * dpr + (i + 0.5) * lh, 12 * dpr, l.c, 'left', l.b));
  } else if (hot) txt(ITEMS[hot.id].n, W / 2, hy - 12 * dpr, 12 * dpr, '#fff', 'center', true);

  if (toastT > 0) {
    ctx.globalAlpha = Math.min(1, toastT); ctx.font = `bold ${13 * dpr}px monospace`;
    const w = ctx.measureText(toastMsg).width + 24 * dpr, h = 28 * dpr, tx = (W - w) / 2, ty = canvas.height * 0.3;
    ctx.fillStyle = 'rgba(14,24,38,.9)'; ctx.fillRect(tx, ty, w, h); txt(toastMsg, W / 2, ty + h / 2, 13 * dpr, '#fff', 'center', true); ctx.globalAlpha = 1;
  }
  txt(`${GAME} v${VERSION}`, W - safe.r - 12 * dpr, safe.t + 14 * dpr, 11 * dpr, 'rgba(255,255,255,.7)', 'right');
  drawClock();
  if (debug) {
    const lines = [`fps ${fps}`, `pos ${player.x.toFixed(1)}, ${player.y.toFixed(1)}`, `tile ${Math.floor(player.x / TILE)}, ${Math.floor(player.y / TILE)}`, `scale ${scale}x  slots ${unlocked()}  speed ${speedMul}x`, `facing ${soilInfo()}`, `net ${net.role} ${net.state} peers ${net.players.size + net.remote.size} code ${net.code}`];
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(safe.l + 8 * dpr, safe.t + 146 * dpr, 330 * dpr, (lines.length * 15 + 8) * dpr);
    lines.forEach((l, i) => txt(l, safe.l + 14 * dpr, safe.t + (160 + i * 15) * dpr, 11 * dpr, '#fff'));
  }
  if (hint > 0) { ctx.globalAlpha = Math.min(1, hint); txt('Touch and drag to move  |  WASD / arrows', W / 2, hy - (hot ? 32 : 14) * dpr, 12 * dpr, '#fff', 'center'); ctx.globalAlpha = 1; }
}

function drawInventory() {
  dim();
  const { size, gap } = slotMetrics(), rows = unlocked() / 10, pad = 12 * dpr, hdr = 36 * dpr, ftr = 66 * dpr;
  const pw = 10 * size + 9 * gap + 2 * pad, ph = hdr + rows * (size + gap) - gap + ftr + pad;
  const binH = hdr + size + gap + 26 * dpr, blockH = ph + (binOpen ? binH + 8 * dpr : 0);
  const top = Math.max(safe.t + 8 * dpr, (canvas.height - blockH) / 2), px = (canvas.width - pw) / 2, py = top + (binOpen ? binH + 8 * dpr : 0);
  if (binOpen) drawBin(px, top, pw, binH, size, gap, pad, hdr);
  invLayout = { px, py, pad, hdr, size, gap, rows };
  panel(px, py, pw, ph);
  txt(`Backpack  ${unlocked()}/${MAXSLOTS} slots`, px + pad, py + hdr / 2 + 2 * dpr, 14 * dpr, '#fff', 'left', true);
  btn(px + pw - pad - 32 * dpr, py + 4 * dpr, 32 * dpr, 30 * dpr, 'X', toggleInv);
  for (let i = 0; i < unlocked(); i++) { const r = slotRect(i); drawSlot(i, r.x, r.y, size, { sel: i === selSlot, num: i < HOTBAR ? (i + 1) % 10 : null }); }
  const fy = py + hdr + rows * (size + gap) - gap + 10 * dpr, it = slots[selSlot] || (binOpen ? binItems[binSel] : null);
  if (it && !drag.held) tipLines(it).forEach((l, i) => txt(l.t, px + pad, fy + (i + 0.5) * 15 * dpr, 11 * dpr, l.c, 'left', l.b));
  else txt(binOpen ? 'Drag items up into the bin, or back down' : 'Tap: info  |  Drag: move  |  Hold: split a stack', px + pad, fy + 8 * dpr, 11 * dpr, '#cfd8e3');
  if (drag.held) {   // carried item follows the pointer; target slot highlighted
    const ti = slotAt(drag.x, drag.y);
    if (ti >= 0) { const r = slotRect(ti); ctx.lineWidth = 3 * dpr; ctx.strokeStyle = '#ffd75e'; ctx.strokeRect(r.x, r.y, r.s, r.s); }
    const s2 = size * 1.1, hx = drag.x - s2 / 2, hy2 = drag.y - s2 / 2 - (drag.touch ? size * 0.9 : 0);
    ctx.globalAlpha = 0.92; ctx.fillStyle = 'rgba(20,30,45,.9)'; ctx.fillRect(hx, hy2, s2, s2); ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2 * dpr; ctx.strokeRect(hx, hy2, s2, s2);
    drawIcon(drag.held.id, hx, hy2, s2);
    if (drag.held.n > 1) txt(String(drag.held.n), hx + s2 - 3 * dpr, hy2 + s2 * 0.8, s2 * 0.26, '#fff', 'right', true);
    ctx.globalAlpha = 1;
  }
}

function wrap(s, maxW) {
  const words = s.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
function changelogContent(x, y, w, draw) {
  const fs = 13 * dpr, lh = fs * 1.4; let cy = y;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  for (const e of CHANGELOG) {
    ctx.font = `bold ${Math.round(fs * 1.1)}px monospace`;
    if (draw) { ctx.fillStyle = '#ffd75e'; ctx.fillText(`v${e.v} - ${e.t}`, x, cy); }
    cy += lh * 1.3;
    ctx.font = `${Math.round(fs)}px monospace`;
    for (const c of e.c) for (const [i, l] of wrap('- ' + c, w).entries()) { if (draw) { ctx.fillStyle = '#fff'; ctx.fillText((i ? '  ' : '') + l, x, cy); } cy += lh; }
    cy += lh * 0.7;
  }
  return cy - y;
}

function drawSubScreen(view, back) {   // scrollable panels shared by the pause menu and the Home screen
  const W = canvas.width, H = canvas.height, m = 12 * dpr, availW = W - safe.l - safe.r - 2 * m;
  const pw = Math.min(availW, 460 * dpr), ph = Math.min(H - safe.t - safe.b - 2 * m, 560 * dpr), px = (W - pw) / 2, py = (H - ph) / 2;
  panel(px, py, pw, ph);
  txt({ log: 'CHANGELOG', dev: 'DEV KIT', settings: 'SETTINGS' }[view], px + 14 * dpr, py + 26 * dpr, 16 * dpr, '#fff', 'left', true);
  btn(px + pw - 84 * dpr - 12 * dpr, py + 8 * dpr, 84 * dpr, 36 * dpr, 'Back', back);
  const vx = px + 14 * dpr, vy = py + 56 * dpr, cw = pw - 28 * dpr, chh = ph - 56 * dpr - 12 * dpr;
  if (view === 'log') {
    const total = changelogContent(0, 0, cw, false), maxS = Math.max(0, total - chh);
    clScroll = Math.min(0, Math.max(-maxS, clScroll));
    ctx.save(); ctx.beginPath(); ctx.rect(vx, vy, cw, chh); ctx.clip();
    changelogContent(vx, vy + clScroll, cw, true); ctx.restore();
    if (maxS > 0) txt('drag or scroll for more', px + pw / 2, py + ph - 8 * dpr, 10 * dpr, 'rgba(255,255,255,.5)', 'center');
  } else if (view === 'settings') drawSettings(vx, vy, cw);
  else drawDev(vx, vy, cw, chh);
}
function drawSettings(vx, vy, cw) {
  const bh = 42 * dpr, g = 10 * dpr; let y = vy;
  btn(vx, y, bh, bh, '-', () => setZoom(-1)); btn(vx + cw - bh, y, bh, bh, '+', () => setZoom(1));
  txt(`Zoom ${zoomIdx + 1}/${ZOOMS.length}`, vx + cw / 2, y + bh / 2, 14 * dpr, '#fff', 'center', true); y += bh + g + 6 * dpr;
  btn(vx, y, cw, bh, `Developer mode: ${devMode ? 'ON' : 'OFF'}`, () => { devMode = !devMode; if (!devMode) debug = false; saveSettings(); }, { bg: devMode ? 'rgba(40,110,60,.95)' : undefined }); y += bh + 6 * dpr;
  txt('Shows the Dev Kit and the DBG button in the game.', vx, y + 8 * dpr, 10 * dpr, 'rgba(255,255,255,.55)'); y += 30 * dpr;
  btn(vx, y, cw, bh, delArm === 'all' ? 'Tap again to delete ALL data' : 'Delete all data', () => { if (delArm === 'all') deleteAllData(); else delArm = 'all'; }, { bg: delArm === 'all' ? 'rgba(150,40,40,.95)' : undefined }); y += bh + 6 * dpr;
  txt('Removes every save and setting on this device.', vx, y + 8 * dpr, 10 * dpr, 'rgba(255,255,255,.55)');
}
function rosterLines() {   // everyone in the session, for the pause menu
  const L = [{ name: character.name + ' (you)', look: character.look, st: net.myReady ? 'ready to sleep' : '' }];
  for (const r of net.remote.values()) L.push({ name: r.name || 'Player', look: r.pl.look, st: r.rdy ? 'ready to sleep' : '' });
  return L;
}
function drawPause() {
  dim();
  if (pauseView !== 'main') { drawSubScreen(pauseView, () => openView('main')); return; }
  const W = canvas.width, H = canvas.height, m = 12 * dpr, availW = W - safe.l - safe.r - 2 * m, short = H < 520 * dpr, mp = net.role !== 'none';
  const sc = sleepCounts();
  const sleepLabel = !mp ? 'Sleep until morning (temp)' : (net.myReady ? `Ready to sleep ${sc.ready}/${sc.total} (tap to cancel)` : `Ready to sleep (${sc.ready}/${sc.total})`);
  const items = [['Resume', () => { paused = false; }, 'rgba(40,110,60,.95)'], ['Settings', () => openView('settings')], ['Changelog', () => openView('log')]];
  if (devMode && net.role !== 'guest') items.push(['Dev Kit', () => openView('dev'), 'rgba(60,90,60,.9)']);
  items.push([sleepLabel, sleepPressed, 'rgba(50,60,120,.95)'], [net.role === 'guest' ? 'Leave game' : 'Save and exit to menu', exitToMenu, 'rgba(110,50,50,.95)']);
  const roster = mp ? rosterLines() : [];
  const pw = Math.min(availW, 360 * dpr), bh = (short ? 30 : 36) * dpr, g = (short ? 6 : 8) * dpr, rh = 15 * dpr;
  const ph = 46 * dpr + items.length * (bh + g) + (mp ? 22 * dpr + roster.length * rh : 0) + 24 * dpr;
  const px = (W - pw) / 2, py = Math.max(safe.t + 4 * dpr, (H - ph) / 2); let y = py + 42 * dpr;
  panel(px, py, pw, ph);
  txt('PAUSED', W / 2, py + 24 * dpr, 20 * dpr, '#fff', 'center', true);
  for (const [l, f, bg] of items) { btn(px + g, y, pw - 2 * g, bh, l, f, { bg }); y += bh + g; }
  if (mp) {
    txt(net.role === 'host' ? `Join code: ${net.code}   (${net.state === 'open' ? 'open' : net.state})` : `Co-op code: ${net.code}`, px + g + 2 * dpr, y + 8 * dpr, 12 * dpr, '#ffd75e', 'left', true); y += 22 * dpr;
    for (const r of roster) { ctx.fillStyle = lookColors(r.look).shirt; ctx.fillRect(px + g + 2 * dpr, y + 2 * dpr, 9 * dpr, 9 * dpr); txt(r.name + (r.st ? `  -  ${r.st}` : ''), px + g + 16 * dpr, y + 7 * dpr, 11 * dpr, '#fff'); y += rh; }
  } else txt(`${GAME} v${VERSION}`, W / 2, y + 8 * dpr, 11 * dpr, 'rgba(255,255,255,.6)', 'center');
}
function drawWaiting() {   // guests: the host went quiet; keep trying to reconnect
  dim(); ui = [];
  const W = canvas.width, H = canvas.height, pw = Math.min(W - safe.l - safe.r - 24 * dpr, 400 * dpr), px = (W - pw) / 2, ph = 200 * dpr, py = (H - ph) / 2;
  panel(px, py, pw, ph);
  txt(net.state === 'waiting' ? 'Waiting for the host...' : 'Connecting...', W / 2, py + 34 * dpr, 20 * dpr, '#fff', 'center', true);
  const left = Math.max(0, Math.ceil(net.waitLeft));
  txt('The host may have locked their screen or lost signal.', W / 2, py + 68 * dpr, 11 * dpr, '#cfd8e3', 'center');
  txt('Trying to reconnect automatically', W / 2, py + 86 * dpr, 11 * dpr, '#cfd8e3', 'center');
  if (net.state === 'waiting') txt(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, W / 2, py + 120 * dpr, 24 * dpr, '#ffd75e', 'center', true);
  btn(px + 20 * dpr, py + ph - 56 * dpr, pw - 40 * dpr, 40 * dpr, 'Leave game', () => leaveToHome('You left the game. Your progress is saved on the host - rejoin with the same code.'), { bg: 'rgba(110,50,50,.95)' });
}

// Dev kit: test tools (to be hidden before release). Buttons fire on release so scrolling the list won't trigger them.
function drawDev(vx, vy, cw, chh) {
  const bh = 42 * dpr, g = 8 * dpr, rows = 25, total = rows * (bh + g);
  clScroll = Math.min(0, Math.max(-Math.max(0, total - chh), clScroll));
  ctx.save(); ctx.beginPath(); ctx.rect(vx, vy, cw, chh); ctx.clip();
  let cy = vy + clScroll;
  const o = { tap: true, fs: 13 * dpr }, half = (cw - g) / 2, third = (cw - 2 * g) / 3, sq = bh;
  const reg = () => { if (!(cy + bh / 2 > vy && cy + bh / 2 < vy + chh)) ui.pop(); };   // only tappable while visible
  const B = (x, w, label, fn, extra = {}) => { btn(x, cy, w, bh, label, () => { fn(); netDirtyAll(); }, { ...o, ...extra }); reg(); };
  const stepper = (label, minus, plus) => { B(vx, sq, '-', minus); B(vx + cw - sq, sq, '+', plus); txt(label, vx + cw / 2, cy + bh / 2, 13 * dpr, '#fff', 'center', true); };
  B(vx, cw, `Debug overlay: ${debug ? 'ON' : 'OFF'}`, () => { debug = !debug; }, { bg: debug ? 'rgba(40,110,60,.95)' : undefined }); cy += bh + g;
  B(vx, half, 'Add test items', addTestItems); B(vx + half + g, half, 'Clear items', clearItems); cy += bh + g;
  stepper(`Backpack: ${unlocked()} slots`, () => setTier(tier - 1), () => setTier(tier + 1)); cy += bh + g;
  stepper(`Walk speed: ${speedMul}x`, () => { speedMul = SPEEDS[Math.max(0, SPEEDS.indexOf(speedMul) - 1)]; }, () => { speedMul = SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(speedMul) + 1)]; }); cy += bh + g;
  B(vx, cw, `Instant break: ${instaBreak ? 'ON' : 'OFF'}`, () => { instaBreak = !instaBreak; }, { bg: instaBreak ? 'rgba(40,110,60,.95)' : undefined }); cy += bh + g;
  txt('Time and date', vx, cy + bh / 2, 13 * dpr, '#cfd8e3', 'left', true); cy += bh + g;
  stepper(`Time: ${fmtTime(clock.min)}`, () => setTimeStep(-60), () => setTimeStep(60)); cy += bh + g;
  stepper(`Month: ${clock.month} (${SEASONS[seasonIdx()]})`, () => setDate(clock.year, clock.month - 1, clock.day), () => setDate(clock.year, clock.month + 1, clock.day)); cy += bh + g;
  stepper(`Day: ${clock.day} (${WEEKDAYS[(clock.day - 1) % 7]})`, () => setDate(clock.year, clock.month, clock.day - 1), () => setDate(clock.year, clock.month, clock.day + 1)); cy += bh + g;
  stepper(`Year: ${clock.year}`, () => setDate(clock.year - 1, clock.month, clock.day), () => setDate(clock.year + 1, clock.month, clock.day)); cy += bh + g;
  const q4 = (cw - 3 * g) / 4; SEASONS.forEach((nm, i) => B(vx + i * (q4 + g), q4, nm, () => setDate(clock.year, i * 3 + 1, 1), { fs: 11 * dpr, bg: seasonIdx() === i ? 'rgba(40,110,60,.95)' : undefined })); cy += bh + g;
  stepper(`Time speed: ${timeSpeed}x`, () => { timeSpeed = TIME_SPEEDS[Math.max(0, TIME_SPEEDS.indexOf(timeSpeed) - 1)]; }, () => { timeSpeed = TIME_SPEEDS[Math.min(TIME_SPEEDS.length - 1, TIME_SPEEDS.indexOf(timeSpeed) + 1)]; }); cy += bh + g;
  B(vx, half, `Freeze time: ${timeFrozen ? 'ON' : 'OFF'}`, () => { timeFrozen = !timeFrozen; }, { bg: timeFrozen ? 'rgba(40,110,60,.95)' : undefined }); B(vx + half + g, half, 'Skip to next day', startNewDay); cy += bh + g;
  B(vx, half, 'Regrow all now', regrowAll); B(vx + half + g, half, 'Reset map', resetMap); cy += bh + g;
  txt('Farming', vx, cy + bh / 2, 13 * dpr, '#cfd8e3', 'left', true); cy += bh + g;
  stepper(`Watering can: ${CAN_CAP[canTier]} tiles`, () => { canTier = Math.max(0, canTier - 1); canWater = Math.min(canWater, CAN_CAP[canTier]); }, () => { canTier = Math.min(CAN_CAP.length - 1, canTier + 1); canWater = CAN_CAP[canTier]; }); cy += bh + g;
  B(vx, half, 'Fill can', () => { canWater = CAN_CAP[canTier]; }); B(vx + half + g, half, 'Water all tilled', () => { for (const sl of soil.values()) sl.water = true; }); cy += bh + g;
  stepper(`Crop luck: ${Math.round(luck * 100)}%`, () => { luck = LUCKS[Math.max(0, LUCKS.indexOf(luck) - 1)]; }, () => { luck = LUCKS[Math.min(LUCKS.length - 1, LUCKS.indexOf(luck) + 1)]; }); cy += bh + g;
  B(vx, half, 'Add 100 gold', () => { gold += 100; }); B(vx + half + g, half, 'Clear farmland', () => { soil.clear(); }); cy += bh + g;
  txt('Teleport', vx, cy + bh / 2, 13 * dpr, '#cfd8e3', 'left', true); cy += bh + g;
  B(vx, third, 'Spawn', () => teleport(World.spawn.x, World.spawn.y)); B(vx + third + g, third, 'Farm', () => teleport((World.FARM.x + World.FARM.w / 2) * TILE, (World.FARM.y + World.FARM.h / 2) * TILE)); B(vx + 2 * (third + g), third, 'Town', () => teleport((World.TOWN.x + World.TOWN.w / 2) * TILE, (World.TOWN.y + 1.5) * TILE)); cy += bh + g;
  B(vx, cw, resetArm ? 'Tap again to confirm reset' : 'Reset this save', () => { if (resetArm) { resetGame(); resetArm = false; } else resetArm = true; }, { bg: resetArm ? 'rgba(150,40,40,.95)' : undefined }); cy += bh + g;
  txt(`Save: ${currentSave ? slotKey(currentSave.mode, currentSave.id) : '-'}`, vx, cy + 8 * dpr, 10 * dpr, 'rgba(255,255,255,.45)');
  ctx.restore();
  if (total > chh) txt('drag or scroll for more', vx + cw / 2, vy + chh + 4 * dpr, 10 * dpr, 'rgba(255,255,255,.5)', 'center');
}

// ---------- menus: title, home, save slots, character creator ----------
const IMG = {};
function loadImg(k, src) { if (typeof Image === 'undefined') return; const im = new Image(); IMG[k] = { im, ok: false }; im.onload = () => { IMG[k].ok = im.naturalWidth > 0; }; im.src = src; }
loadImg('title', 'assets/ui/title.png'); loadImg('logo', 'assets/ui/logo.png');   // placeholder art; swap the files for the real thing
const nameInput = document.createElement('input');   // a real text box so phones show their keyboard
nameInput.type = 'text'; nameInput.maxLength = 20; nameInput.placeholder = 'Character name'; nameInput.autocomplete = 'off'; nameInput.spellcheck = false;
Object.assign(nameInput.style, { position: 'fixed', display: 'none', zIndex: '5', font: 'bold 18px monospace', padding: '0 10px', border: '2px solid rgba(255,255,255,.6)', background: 'rgba(14,24,38,.95)', color: '#fff', boxSizing: 'border-box', outline: 'none', borderRadius: '0' });
document.body.appendChild(nameInput);
const codeInput = document.createElement('input');   // join code box
codeInput.type = 'text'; codeInput.maxLength = 6; codeInput.placeholder = 'ABC123'; codeInput.autocomplete = 'off'; codeInput.spellcheck = false; codeInput.autocapitalize = 'characters';
Object.assign(codeInput.style, { position: 'fixed', display: 'none', zIndex: '5', font: 'bold 24px monospace', letterSpacing: '6px', textTransform: 'uppercase', textAlign: 'center', padding: '0 10px', border: '2px solid rgba(255,255,255,.6)', background: 'rgba(14,24,38,.95)', color: '#fff', boxSizing: 'border-box', outline: 'none', borderRadius: '0' });
document.body.appendChild(codeInput);
function placeInput(el, x, y, w, h) { const st = el.style; st.display = 'block'; st.left = (x / dpr) + 'px'; st.top = (y / dpr) + 'px'; st.width = (w / dpr) + 'px'; st.height = (h / dpr) + 'px'; }
function txtWrap(str, x, y, w, size, color) { ctx.font = `${Math.round(size)}px monospace`; wrap(str, w).forEach((l, i) => txt(l, x, y + i * size * 1.3, size, color)); }
const slotCache = { solo: [], multi: [] }; let latestSave = null, draft = { skin: 1, hair: 1, shirt: 0, pants: 0, wallet: 'shared' };
const previewPlayer = new Player(0, 0);
function refreshSlots() {
  latestSave = null;
  for (const mode of ['solo', 'multi']) {
    slotCache[mode] = [];
    for (let i = 1; i <= SLOTS_PER_MODE; i++) { const d = readSlot(mode, i); slotCache[mode].push(d); if (d && !d.bad && (!latestSave || (d.savedAt || 0) > latestSave.at)) latestSave = { mode, id: i, at: d.savedAt || 0 }; }
  }
}
function setScene(sc) { scene = sc; clScroll = 0; delArm = ''; if (sc !== 'home') homeNote = ''; if (sc === 'home' || sc === 'solo' || sc === 'multi') refreshSlots(); Input.reset(); }
function menuKey(code) {
  if (scene === 'title' && (code === 'Enter' || code === 'Space')) setScene('home');
  else if (code === 'Escape') { if (scene === 'create') { if (pendingSlot.mode === 'join') { netSend({ t: 'bye' }); netStop(false); setScene('multi'); } else setScene(pendingSlot.mode); } else if (scene === 'join') { netStop(false); setScene('multi'); } else if (scene !== 'title' && scene !== 'home') setScene('home'); }
}
function continueGame() { if (latestSave) loadSlot(latestSave.mode, latestSave.id); }
function openSlot(mode, id) {
  const d = slotCache[mode][id - 1];
  if (!d) { pendingSlot = { mode, id }; draft = { skin: 1, hair: 1, shirt: 0, pants: 0, wallet: 'shared' }; nameInput.value = ''; setScene('create'); }
  else if (!d.bad) loadSlot(mode, id);
}
function confirmCreate() {
  const name = nameInput.value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20) || 'Farmer';
  nameInput.blur();
  if (pendingSlot.mode === 'join') { net.status = 'Joining...'; netSend({ t: 'char', name, look: { skin: draft.skin, hair: draft.hair, shirt: draft.shirt, pants: draft.pants } }); return; }
  startNewSave(pendingSlot.mode, pendingSlot.id, name, { skin: draft.skin, hair: draft.hair, shirt: draft.shirt, pants: draft.pants }, draft.wallet);
}
function slotInfo(d) {
  const c = d.clock || {}, mo = c.month || 12, mins = Math.floor((d.play || 0) / 60);
  return { wallet: d.wallet, name: (d.char && d.char.name) || 'Farmer', date: `${SEASONS[Math.floor((mo - 1) / 3)]}, Year ${c.year || 0}  -  ${MONTH_NAMES[mo - 1]}, Day ${c.day || 26}`, time: `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`, gold: Math.floor(d.gold || 0) };
}
function drawBackdrop(time) {
  const W = canvas.width, H = canvas.height, t = IMG.title;
  if (t && t.ok) {
    const iw = t.im.naturalWidth, ih = t.im.naturalHeight, k = Math.max(W / iw, H / ih) * (1.04 + 0.02 * Math.sin(time * 0.25)), dw = iw * k, dh = ih * k;
    ctx.imageSmoothingEnabled = false; ctx.drawImage(t.im, (W - dw) / 2, (H - dh) / 2, dw, dh); return;
  }
  const g = ctx.createLinearGradient(0, 0, 0, H);   // code fallback if the title image is missing: sunset bay
  g.addColorStop(0, '#2b3a6b'); g.addColorStop(0.55, '#f0a060'); g.addColorStop(0.56, '#25608a'); g.addColorStop(1, '#10304a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(W * 0.68, H * 0.52, Math.min(W, H) * 0.09, 0, 7); ctx.fill();
  ctx.fillStyle = '#173a2e'; ctx.fillRect(W * 0.05, H * 0.5, W * 0.4, H * 0.06); ctx.fillRect(W * 0.1, H * 0.46, W * 0.25, H * 0.05); ctx.fillRect(W * 0.16, H * 0.43, W * 0.1, H * 0.04);
}
function drawLogo(cy, k = 1) {
  const W = canvas.width, L = IMG.logo;
  if (L && L.ok) { const f = Math.min(W * 0.8, 520 * dpr) * k / L.im.naturalWidth, w = L.im.naturalWidth * f, h = L.im.naturalHeight * f; ctx.imageSmoothingEnabled = false; ctx.drawImage(L.im, (W - w) / 2, cy - h / 2, w, h); return; }
  const sz = Math.min(W * 0.12, 44 * dpr) * k;
  for (const [t, dy] of [['WINDHAVEN', -0.55], ['COVE', 0.6]]) { txt(t, W / 2 + 3 * dpr, cy + dy * sz + 3 * dpr, sz, 'rgba(0,0,0,.6)', 'center', true); txt(t, W / 2, cy + dy * sz, sz, '#fff3c4', 'center', true); }
}
function drawTitle(time) {
  const W = canvas.width, H = canvas.height;
  drawLogo(H * 0.32);
  if (Math.sin(time * 3) > -0.3) txt('Tap to start', W / 2, H * 0.78, 17 * dpr, '#fff', 'center', true);
  txt(`${GAME} v${VERSION}`, W / 2, H - safe.b - 16 * dpr, 11 * dpr, 'rgba(255,255,255,.7)', 'center');
  ui.push({ x: 0, y: 0, w: W, h: H, fn: () => setScene('home') });
}
function drawHome() {
  const W = canvas.width, H = canvas.height, short = H < 520 * dpr; ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, W, H);
  drawLogo(Math.max(safe.t + 60 * dpr, H * 0.2), short ? 0.55 : 0.8);
  const bw = Math.min(320 * dpr, W - 48 * dpr), bh = (short ? 38 : 48) * dpr, g = (short ? 8 : 12) * dpr, x = (W - bw) / 2;
  const items = []; if (latestSave) items.push(['Continue', continueGame, 'rgba(40,110,60,.95)']);
  items.push(['Single Player', () => setScene('solo')], ['Multiplayer', () => setScene('multi')], ['Settings', () => setScene('settings')]);
  let y = Math.min(Math.max(H * 0.42, safe.t + 130 * dpr), H - safe.b - 56 * dpr - items.length * (bh + g));
  for (const [l, f, bg] of items) { btn(x, y, bw, bh, l, f, { bg, fs: 16 * dpr }); y += bh + g; }
  if (homeNote) txtWrap(homeNote, 20 * dpr, Math.max(safe.t + 14 * dpr, 12 * dpr), W - 40 * dpr, 12 * dpr, '#ffd75e');
  btn(W - safe.r - 12 * dpr - 108 * dpr, H - safe.b - 12 * dpr - 34 * dpr, 108 * dpr, 34 * dpr, 'Changelog', () => setScene('changelog'), { fs: 12 * dpr });
  txt(`${GAME} v${VERSION}`, safe.l + 12 * dpr, H - safe.b - 28 * dpr, 11 * dpr, 'rgba(255,255,255,.7)');
}
function drawSlotList(mode) {
  dim();
  const W = canvas.width, H = canvas.height, pw = Math.min(W - safe.l - safe.r - 24 * dpr, 480 * dpr), px = (W - pw) / 2, top = safe.t + 16 * dpr;
  btn(px, top, 84 * dpr, 36 * dpr, 'Back', () => setScene('home'));
  txt(mode === 'solo' ? 'Single Player' : 'Multiplayer - host a world', px + 96 * dpr, top + 18 * dpr, 16 * dpr, '#fff', 'left', true);
  const vy = top + 52 * dpr, extra = mode === 'multi' ? 52 * dpr : 0, vh = H - safe.b - 12 * dpr - vy - extra;
  const ch = 76 * dpr, g = 8 * dpr, total = SLOTS_PER_MODE * (ch + g);
  clScroll = Math.min(0, Math.max(-Math.max(0, total - vh), clScroll));
  ctx.save(); ctx.beginPath(); ctx.rect(px - 2 * dpr, vy, pw + 4 * dpr, vh); ctx.clip();
  for (let i = 0; i < SLOTS_PER_MODE; i++) {
    const y = vy + clScroll + i * (ch + g), d = slotCache[mode][i], vis = y + ch / 2 > vy && y + ch / 2 < vy + vh, dk = mode + i;
    ctx.fillStyle = 'rgba(14,24,38,.92)'; ctx.fillRect(px, y, pw, ch); ctx.lineWidth = 2 * dpr; ctx.strokeStyle = d && !d.bad ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.25)'; ctx.strokeRect(px, y, pw, ch);
    txt(`Slot ${i + 1}`, px + 10 * dpr, y + 12 * dpr, 10 * dpr, 'rgba(255,255,255,.5)');
    if (!d) txt('Empty - tap to start a new farm', px + 10 * dpr, y + ch / 2 + 8 * dpr, 14 * dpr, '#9be89b', 'left', true);
    else if (d.bad) txt('Damaged save', px + 10 * dpr, y + ch / 2 + 8 * dpr, 14 * dpr, '#ff8a80', 'left', true);
    else { const f = slotInfo(d); txt(f.name, px + 10 * dpr, y + 30 * dpr, 16 * dpr, '#ffd75e', 'left', true); txt(f.date, px + 10 * dpr, y + 48 * dpr, 11 * dpr, '#fff'); txt(`Play time ${f.time}     Gold ${f.gold}${CURRENCY}${mode === 'multi' ? '     ' + (f.wallet === 'individual' ? 'Individual wallets' : 'Shared wallet') : ''}`, px + 10 * dpr, y + 64 * dpr, 11 * dpr, '#cfd8e3'); }
    if (d) {
      btn(px + pw - 92 * dpr, y + 8 * dpr, 84 * dpr, 28 * dpr, delArm === dk ? 'Sure?' : 'Delete', () => { if (delArm === dk) deleteSlot(mode, i + 1); else delArm = dk; }, { tap: true, fs: 11 * dpr, bg: delArm === dk ? 'rgba(150,40,40,.95)' : undefined });
      if (!vis) ui.pop();
    }
    if (!d || !d.bad) { ui.push({ x: px, y, w: pw, h: ch, tap: true, fn: () => openSlot(mode, i + 1) }); if (!vis) ui.pop(); }
  }
  ctx.restore();
  if (mode === 'multi') { const jy = H - safe.b - 12 * dpr - 40 * dpr; btn(px, jy, pw, 40 * dpr, "Join a friend's world", () => { net.status = ''; net.state = 'idle'; codeInput.value = ''; setScene('join'); }, { bg: 'rgba(40,90,130,.95)', fs: 14 * dpr }); }
}
function drawJoin() {
  dim();
  const W = canvas.width, H = canvas.height, pw = Math.min(W - safe.l - safe.r - 24 * dpr, 440 * dpr), px = (W - pw) / 2, top = Math.max(safe.t + 16 * dpr, H * 0.12), ph = 290 * dpr;
  panel(px, top, pw, ph);
  txt("Join a friend's world", px + 14 * dpr, top + 24 * dpr, 17 * dpr, '#fff', 'left', true);
  txt('Ask the host for the 6-character code.', px + 14 * dpr, top + 52 * dpr, 12 * dpr, '#cfd8e3');
  placeInput(codeInput, px + 14 * dpr, top + 70 * dpr, pw - 28 * dpr, 46 * dpr);
  const busy = net.state === 'connecting';
  if (net.status) txtWrap(net.status, px + 14 * dpr, top + 138 * dpr, pw - 28 * dpr, 12 * dpr, net.state === 'failed' ? '#ff8a80' : '#ffd75e');
  const bw = (pw - 28 * dpr - 8 * dpr) / 2, by1 = top + ph - 56 * dpr;
  btn(px + 14 * dpr, by1, bw, 42 * dpr, 'Back', () => { codeInput.blur(); netStop(false); setScene('multi'); });
  btn(px + 14 * dpr + bw + 8 * dpr, by1, bw, 42 * dpr, busy ? 'Connecting...' : 'Join', () => { if (!busy) { codeInput.blur(); netJoin(codeInput.value); } }, { bg: 'rgba(40,110,60,.95)', fs: 16 * dpr });
}
function drawCreate() {
  dim();
  const W = canvas.width, H = canvas.height, land = W / H > 1.25, pw = Math.min(W - safe.l - safe.r - 24 * dpr, land ? 720 * dpr : 440 * dpr), px = (W - pw) / 2, top = safe.t + 12 * dpr;
  panel(px, top, pw, H - safe.b - 12 * dpr - top);
  txt(pendingSlot.mode === 'join' ? 'Create your character for this world' : 'New character', px + 14 * dpr, top + 22 * dpr, 17 * dpr, '#fff', 'left', true);
  const colL = px + 14 * dpr, leftW = land ? pw * 0.36 : pw - 28 * dpr, rightX = land ? px + pw * 0.36 + 28 * dpr : colL, rightW = land ? pw - pw * 0.36 - 42 * dpr : pw - 28 * dpr;
  const prevH = (land ? 130 : 140) * dpr, py0 = top + 40 * dpr;
  ctx.fillStyle = 'rgba(40,70,100,.55)'; ctx.fillRect(colL, py0, leftW, prevH);
  for (const k of Object.keys(LOOK_LEN)) character.look[k] = draft[k];   // live preview uses the draft look
  const sc = Math.max(3, Math.floor((prevH - 16 * dpr) / 22));
  ctx.setTransform(sc, 0, 0, sc, Math.round(colL + leftW / 2), Math.round(py0 + prevH - 10 * dpr));
  Object.assign(previewPlayer, { x: 0, y: 0, fx: 0, fy: 1, moving: false }); previewPlayer.draw(ctx);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const ny = py0 + prevH + 24 * dpr, nh = 38 * dpr;
  txt('Name', colL, ny - 10 * dpr, 12 * dpr, '#cfd8e3', 'left', true);
  const st = nameInput.style; st.display = 'block'; st.left = (colL / dpr) + 'px'; st.top = (ny / dpr) + 'px'; st.width = (leftW / dpr) + 'px'; st.height = (nh / dpr) + 'px';
  let wExtra = 0;
  if (pendingSlot.mode === 'multi') {
    const wy = ny + nh + 14 * dpr, hw = (leftW - 6 * dpr) / 2; wExtra = 56 * dpr;
    txt('Wallets (cannot be changed later)', colL, wy + 4 * dpr, 11 * dpr, '#cfd8e3', 'left', true);
    btn(colL, wy + 14 * dpr, hw, 34 * dpr, 'Shared', () => { draft.wallet = 'shared'; }, { bg: draft.wallet === 'shared' ? 'rgba(40,110,60,.95)' : undefined, fs: 12 * dpr });
    btn(colL + hw + 6 * dpr, wy + 14 * dpr, hw, 34 * dpr, 'Individual', () => { draft.wallet = 'individual'; }, { bg: draft.wallet === 'individual' ? 'rgba(40,110,60,.95)' : undefined, fs: 12 * dpr });
  }
  let ry = land ? top + 40 * dpr : ny + nh + 14 * dpr + wExtra;
  for (const [label, cols, key] of [['Skin tone', SKIN_TONES, 'skin'], ['Hair colour', HAIR_COLORS, 'hair'], ['Shirt colour', SHIRT_COLORS, 'shirt'], ['Trousers colour', PANTS_COLORS, 'pants']]) {
    txt(label, rightX, ry + 6 * dpr, 12 * dpr, '#cfd8e3', 'left', true);
    const n = cols.length, sw = Math.min(34 * dpr, (rightW - (n - 1) * 6 * dpr) / n);
    for (let i = 0; i < n; i++) {
      const x = rightX + i * (sw + 6 * dpr), y = ry + 16 * dpr, sel = draft[key] === i;
      ctx.fillStyle = cols[i]; ctx.fillRect(x, y, sw, sw); ctx.lineWidth = (sel ? 3 : 1) * dpr; ctx.strokeStyle = sel ? '#fff' : 'rgba(255,255,255,.4)'; ctx.strokeRect(x, y, sw, sw);
      ui.push({ x, y, w: sw, h: sw, fn: () => { draft[key] = i; } });
    }
    ry += 16 * dpr + sw + 14 * dpr;
  }
  const bw = (pw - 28 * dpr - 8 * dpr) / 2, by1 = H - safe.b - 12 * dpr - 14 * dpr - 42 * dpr;
  btn(px + 14 * dpr, by1, bw, 42 * dpr, 'Back', () => { nameInput.blur(); if (pendingSlot.mode === 'join') { netSend({ t: 'bye' }); netStop(false); setScene('multi'); } else setScene(pendingSlot.mode); });
  btn(px + 14 * dpr + bw + 8 * dpr, by1, bw, 42 * dpr, pendingSlot.mode === 'join' ? 'Join' : 'Start', confirmCreate, { bg: 'rgba(40,110,60,.95)', fs: 16 * dpr });
}
function renderMenu(time) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ui = []; ctx.imageSmoothingEnabled = false;
  drawBackdrop(time);
  if (scene === 'title') drawTitle(time);
  else if (scene === 'home') drawHome();
  else if (scene === 'solo' || scene === 'multi') drawSlotList(scene);
  else if (scene === 'create') drawCreate();
  else if (scene === 'join') drawJoin();
  else { dim(); drawSubScreen(scene === 'settings' ? 'settings' : 'log', () => setScene('home')); }
  if (scene !== 'create') nameInput.style.display = 'none';
  if (scene !== 'join') codeInput.style.display = 'none';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}

// ---------- render ----------
function drawHeld(pl = player) {   // held item shown in a player's hands (1 icon pixel = 1 world pixel)
  const loc = pl === player, it = loc ? slots[active] : (pl.heldId ? { id: pl.heldId } : null), ic = it && ICONS[it.id]; if (!ic) return;
  const side = pl.fx < 0 ? -1 : 1, bob = pl.moving && Math.floor(pl.anim * 8) % 2 ? 1 : 0;
  const sw = loc && swingT > 0 ? Math.sin((1 - swingT / SWING) * Math.PI) * 5 : 0, len = Math.hypot(pl.fx, pl.fy) || 1;
  const hx = Math.round(pl.x) + (pl.fx === 0 ? 5 : side * 6) - 4 + Math.round(sw * pl.fx / len), hy = Math.round(pl.y) - 12 + bob + Math.round(sw * pl.fy / len);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const ch = ic.m[r][c]; if (ch !== '.') { ctx.fillStyle = ic.p[ch]; ctx.fillRect(hx + c, hy + r, 1, 1); } }
}

function render(time) {
  if (scene !== 'play') { renderMenu(time); return; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#10304a'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const cx = Math.round(cam.x), cy = Math.round(cam.y);
  ctx.setTransform(scale, 0, 0, scale, -cx * scale, -cy * scale);
  const x0 = Math.max(0, Math.floor(cx / TILE)), x1 = Math.min(MW - 1, Math.floor((cx + vw) / TILE));
  const y0 = Math.max(0, Math.floor(cy / TILE)), y1 = Math.min(MH - 1, Math.floor((cy + vh) / TILE));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) drawTile(World.at(x, y), x, y, time);
  drawSoil(x0, y0, x1, y1);
  drawTarget();
  const list = [player];  // depth sort: drawn in order of bottom edge
  for (const o of World.objs) if (o.x + o.w + 2 >= x0 && o.x - 2 <= x1 && o.y + o.h + 4 >= y0 && o.y - 2 <= y1) list.push(o);
  for (const d of drops) list.push(d);
  for (const r of net.remote.values()) list.push(r.pl);
  for (const [k, sl] of soil) if (sl.crop) { const tx = k % MW, ty = (k / MW) | 0; if (tx >= x0 - 1 && tx <= x1 + 1 && ty >= y0 - 1 && ty <= y1 + 1) list.push({ k: 'crop', tx, ty, crop: sl.crop, sy: (ty + 1) * TILE - 2 }); }
  list.sort((a, b) => a.sy - b.sy);
  for (const e of list) { if (e === player || e instanceof Player) { e.draw(ctx); drawHeld(e); } else if (e.k === 'drop') drawDrop(e); else if (e.k === 'crop') drawCrop(e); else drawObj(e); }
  if (debug) drawDebugWorld();

  ctx.setTransform(1, 0, 0, 1, 0, 0); ui = [];
  drawLight();
  const j = Input.joy;
  if (j.active) {
    const R = Input.radius();
    ctx.lineWidth = 3 * dpr; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(j.ox, j.oy, R, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.arc(j.x, j.y, R * 0.4, 0, 7); ctx.fill();
  }
  if (net.role === 'guest' && net.state !== 'joined') drawWaiting(); else if (paused) drawPause(); else if (invOpen) drawInventory(); else drawHUD();
  if (fadeT > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, fadeT / 1.2)})`; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}

// ---------- fixed-timestep loop ----------
const STEP = 1 / 60; let last = performance.now(), acc = 0, saveT = 0;
function frame(now) {
  const dtr = Math.min(0.25, (now - last) / 1000); last = now; acc += dtr;
  if (scene !== 'play' || (net.role === 'none' && (paused || invOpen))) acc = 0;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  if (net.role !== 'none') netUpdate(dtr);
  if (scene === 'play') { tickDrag(); hotTipT = Math.max(0, hotTipT - dtr); fadeT = Math.max(0, fadeT - dtr); if (!paused) { saveT += dtr; if (saveT >= 3) { saveT = 0; saveGame(); } } }
  render(now / 1000);
  frames++; if (now - fpsT >= 1000) { fps = frames; frames = 0; fpsT = now; }
  requestAnimationFrame(frame);
}
World.objs.forEach((o, i) => { o.i = i; });
loadSettings(); migrateOldSave(); resize();
requestAnimationFrame(frame);
