// Windhaven Cove - game.js (single file). Sections: INPUT, WORLD, PLAYER, MAIN
// ===================== INPUT =====================
// Keyboard + floating touch joystick (8 directions). When a menu is open, pointer events go to menus instead.
const Input = (() => {
  const keys = {};
  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };
  const KEYMAP = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'a', KeyE: 'a', Enter: 'a' };
  const api = { dpr: 1, joy, onKey: () => {}, onScroll: () => {}, onWheel: () => {}, onPress: () => {}, onMove: () => {}, onRelease: () => {}, actionLatch: false, btnHeld: false };

  addEventListener('keydown', e => {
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
    const x = Math.round(this.x), y = Math.round(this.y), step = this.moving && Math.floor(this.anim * 8) % 2;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x - 5, y - 2, 10, 3);
    ctx.fillStyle = '#3b3b5c';
    ctx.fillRect(x - 4, y - 5, 3, step ? 4 : 5); ctx.fillRect(x + 1, y - 5, 3, step ? 5 : 4);
    ctx.fillStyle = '#d9534f'; ctx.fillRect(x - 5, y - 12, 10, 8);
    ctx.fillStyle = '#f0c9a0'; ctx.fillRect(x - 4, y - 19, 8, 7);
    ctx.fillStyle = '#4a2f1b'; ctx.fillRect(x - 4, y - 19, 8, this.fy < 0 ? 6 : 3);
    if (this.fy >= 0) { ctx.fillStyle = '#222'; ctx.fillRect(x - 2 + this.fx, y - 15, 1, 2); ctx.fillRect(x + 1 + this.fx, y - 15, 1, 2); }
  }
}


// ===================== MAIN =====================
const VERSION = '0.1.5', GAME = 'Windhaven Cove';

// Add a new entry at the TOP for every release (shown in the pause menu)
const CHANGELOG = [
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
  try { localStorage.setItem('wc_zoom', zoomIdx); } catch (e) {}
  resize();
}
addEventListener('resize', resize); resize();

// ---------- items and inventory ----------
const CURRENCY = 'g'; // placeholder currency symbol
const ITEMS = {
  axe: { n: 'Axe', max: 1, d: 'Chops trees for wood.' },
  pickaxe: { n: 'Pickaxe', max: 1, d: 'Breaks rocks for stone.' },
  shovel: { n: 'Shovel', max: 1, d: 'Digs up treasure. (Coming later)' },
  hoe: { n: 'Hoe', max: 1, d: 'Tills soil for planting. (Coming soon)' },
  watering_can: { n: 'Watering Can', max: 1, d: 'Waters your crops. (Coming soon)' },
  wood: { n: 'Wood', max: 99, d: 'Basic building material.', v: 2 },
  stone: { n: 'Stone', max: 99, d: 'Good for building and crafting.', v: 2 },
  seeds: { n: 'Turnip Seeds', max: 99, d: 'Plant in tilled soil.', v: 5 },
  turnip: { n: 'Turnip', max: 99, d: 'A crisp, fresh root vegetable.', v: 35 },
  fish: { n: 'Fish', max: 99, d: 'Caught fresh from the sea.', v: 30 }
};
// placeholder 8x8 pixel icons (swap for real art later)
const ICONS = {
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
const slots = new Array(MAXSLOTS).fill(null);   // slots 0-9 = hotbar, 10+ = backpack rows
let tier = 0, active = 0, selSlot = -1, speedMul = 1, hotTipT = 0;   // tier 0 = hotbar only ... tier 3 = 40 slots
const SPEEDS = [0.5, 1, 1.5, 2, 3];
const unlocked = () => HOTBAR * (tier + 1);

function addItem(id, n) {
  const max = ITEMS[id].max, u = unlocked();
  for (let i = 0; i < u && n > 0; i++) { const s = slots[i]; if (s && s.id === id && s.n < max) { const a = Math.min(max - s.n, n); s.n += a; n -= a; } }
  for (let i = 0; i < u && n > 0; i++) { if (!slots[i]) { const a = Math.min(max, n); slots[i] = { id, n: a }; n -= a; } }
  return n; // leftover that didn't fit
}
function slotTap(i) {   // tap-to-move: select an item, then tap another slot
  if (selSlot < 0) { if (slots[i]) selSlot = i; return; }
  if (selSlot === i) { selSlot = -1; return; }
  const a = slots[selSlot], b = slots[i];
  if (a && b && a.id === b.id && ITEMS[a.id].max > 1) {
    const m = Math.min(ITEMS[a.id].max - b.n, a.n); b.n += m; a.n -= m; if (a.n <= 0) slots[selSlot] = null;
  } else { slots[selSlot] = b; slots[i] = a; }
  selSlot = -1;
}
function setTier(t) {
  tier = Math.max(0, Math.min(3, t)); selSlot = -1;
  for (let i = unlocked(); i < MAXSLOTS; i++) if (slots[i]) { const it = slots[i]; slots[i] = null; const left = addItem(it.id, it.n); if (left) slots[i] = { id: it.id, n: left }; }
}
function addTestItems() { [['axe', 1], ['pickaxe', 1], ['shovel', 1], ['hoe', 1], ['watering_can', 1], ['wood', 60], ['stone', 60], ['seeds', 30], ['turnip', 20], ['fish', 5]].forEach(([id, n]) => addItem(id, n)); }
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
    if (drag.mode === 'split') { if (slots[drag.from]) slots[drag.from].n += drag.held.n; else slots[drag.from] = { ...drag.held }; }
    else slots[drag.from] = drag.held;
  }
  drag.held = null; drag.down = false; drag.mode = '';
}
function dropHeld(i) {
  const h = drag.held, f = drag.from; if (!h) return;
  const max = ITEMS[h.id].max;
  if (i < 0 || i === f) { dragReturn(); return; }
  const t = slots[i];
  if (!t) slots[i] = h;
  else if (t.id === h.id && max > 1) {
    const m = Math.min(max - t.n, h.n); t.n += m;
    if (h.n - m > 0) { drag.held = { id: h.id, n: h.n - m }; dragReturn(); return; }
  } else if (drag.mode === 'drag') { slots[f] = t; slots[i] = h; }
  else { dragReturn(); return; }
  drag.held = null; drag.mode = ''; drag.down = false;
}
function tickDrag() {   // hold a stack for HOLD_MS to pick up half
  if (!drag.down || drag.held || drag.moved || drag.from < 0) return;
  const it = slots[drag.from];
  if (it && it.n >= 2 && performance.now() - drag.t >= HOLD_MS) {
    const take = Math.floor(it.n / 2); it.n -= take; drag.held = { id: it.id, n: take }; drag.mode = 'split'; selSlot = -1;
  }
}
Input.onPress = (x, y, type) => {
  if (!invOpen || paused) return;
  Object.assign(drag, { down: true, from: slotAt(x, y), x, y, sx: x, sy: y, t: performance.now(), moved: false, held: null, mode: '', touch: type === 'touch' });
};
Input.onMove = (x, y) => {
  if (!drag.down) return;
  drag.x = x; drag.y = y;
  if (!drag.moved && Math.hypot(x - drag.sx, y - drag.sy) > 8 * dpr) {
    drag.moved = true;
    if (!drag.held && drag.from >= 0 && slots[drag.from]) { drag.held = slots[drag.from]; slots[drag.from] = null; drag.mode = 'drag'; selSlot = -1; }
  }
};
Input.onRelease = (x, y) => {
  if (!drag.down) return;
  drag.down = false;
  if (drag.held) { dropHeld(slotAt(x, y)); return; }
  if (!drag.moved) { const i = slotAt(x, y); if (i >= 0 && i === drag.from) slotTap(i); else selSlot = -1; }
};

// ---- save / load ----
const SAVE_KEY = 'windhaven_cove_save';
function saveGame() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: VERSION, slots, tier, active, zoomIdx, x: Math.round(player.x), y: Math.round(player.y),
      clock: { ...clock },
      gone: World.objs.map((o, i) => o.gone ? [i, Math.round(o.rg)] : null).filter(Boolean),
      drops: drops.map(d => ({ id: d.id, n: d.n, x: Math.round(d.x), y: Math.round(d.y) })) })); } catch (e) {}
}
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY); if (!raw) return;
    const d = JSON.parse(raw);
    if (Array.isArray(d.slots)) for (let i = 0; i < MAXSLOTS; i++) {
      const s = d.slots[i];
      slots[i] = (s && ITEMS[s.id] && Number.isInteger(s.n) && s.n >= 1) ? { id: s.id, n: Math.min(s.n, ITEMS[s.id].max) } : null;
    }
    if (Number.isInteger(d.tier)) tier = Math.max(0, Math.min(3, d.tier));
    if (Number.isInteger(d.active) && d.active >= 0 && d.active < HOTBAR) active = d.active;
    if (Number.isInteger(d.zoomIdx) && d.zoomIdx >= 0 && d.zoomIdx < ZOOMS.length) zoomIdx = d.zoomIdx;
    const c = d.clock;
    if (c && Number.isInteger(c.year) && c.year >= 0 && Number.isInteger(c.month) && c.month >= 1 && c.month <= 12 && Number.isInteger(c.day) && c.day >= 1 && c.day <= 28 && Number.isFinite(c.min)) Object.assign(clock, { year: c.year, month: c.month, day: c.day, min: Math.max(DAY_START, Math.min(DAY_END, c.min)) });
    if (Array.isArray(d.gone)) for (const g of d.gone) { const o = Array.isArray(g) && World.objs[g[0]]; if (o && (o.k === 'tree' || o.k === 'rock') && Number.isFinite(g[1])) { o.gone = true; o.rg = Math.max(1, Math.min(5, g[1])); } }
    if (Array.isArray(d.drops)) for (const q of d.drops.slice(0, 200)) if (q && ITEMS[q.id] && Number.isInteger(q.n) && q.n >= 1 && Number.isFinite(q.x) && Number.isFinite(q.y)) drops.push({ k: 'drop', id: q.id, n: Math.min(q.n, ITEMS[q.id].max), x: q.x, y: q.y, age: 1, sy: q.y });
    if (Number.isFinite(d.x) && Number.isFinite(d.y) && !World.hits(d.x - 5, d.y - 6, 10, 6)) { player.x = d.x; player.y = d.y; }
  } catch (e) {}
}
function teleport(x, y) {
  if (World.hits(x - 5, y - 6, 10, 6)) { x = World.spawn.x; y = World.spawn.y; }
  player.x = x; player.y = y; snapCam();
}
function resetGame() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  slots.fill(null); tier = 0; active = 0; selSlot = -1; speedMul = 1; zoomIdx = 1; resetMap(); regrowMul = 1; instaBreak = false; Object.assign(clock, { year: 0, month: 12, day: 26, min: DAY_START }); timeSpeed = 1; timeFrozen = false; lateNotified = false;
  teleport(World.spawn.x, World.spawn.y); resize(); saveGame();
}
loadGame(); resize();

// ---------- menus ----------
let resetArm = false;
function cancelMenus() { dragReturn(); selSlot = -1; hotTipT = 0; resetArm = false; Input.reset(); }
function pauseGame() { if (!paused) { paused = true; pauseView = 'main'; invOpen = false; cancelMenus(); saveGame(); } }
function toggleInv() { if (paused) return; invOpen = !invOpen; cancelMenus(); }
function openView(v) { pauseView = v; clScroll = 0; resetArm = false; }
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
addEventListener('blur', pauseGame);
addEventListener('pagehide', saveGame);
Input.attach(canvas, () => ui, () => paused || invOpen);
Input.onScroll = dy => { if (paused && (pauseView === 'log' || pauseView === 'dev')) clScroll += dy; };
Input.onWheel = d => { if (!paused && !invOpen) { active = (active + d + HOTBAR) % HOTBAR; hotTipT = 0; } };
Input.onKey = code => {
  if (code === 'Backquote' || code === 'F3') debug = !debug;
  else if (code === 'KeyP') { paused ? (paused = false) : pauseGame(); }
  else if (code === 'Escape') {
    if (paused) { pauseView !== 'main' ? openView('main') : (paused = false); } else if (invOpen) toggleInv(); else pauseGame();
  } else if (code === 'KeyI' || code === 'Tab') toggleInv();
  else if (/^Digit[0-9]$/.test(code) && !paused && !invOpen) { active = (+code[5] + 9) % 10; hotTipT = 0; }
};

function update(dt) {
  player.update(dt, Input.vector());
  actionCd = Math.max(0, actionCd - dt); swingT = Math.max(0, swingT - dt); toastT = Math.max(0, toastT - dt);
  if (actionCd <= 0 && Input.consumeAction()) doAction();
  updateWorld(dt); updateClock(dt);
  const c = camTarget(), k = 1 - Math.pow(0.001, dt);
  cam.x += (c.x - cam.x) * k; cam.y += (c.y - cam.y) * k;
  hint = Math.max(0, hint - dt);
}

// ---------- time and calendar ----------
const MONTH_NAMES = ['Month 1', 'Month 2', 'Month 3', 'Month 4', 'Month 5', 'Month 6', 'Month 7', 'Month 8', 'Month 9', 'Month 10', 'Month 11', 'Month 12']; // PLACEHOLDERS - replace with the final island month names
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'], WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SEASON_COLORS = ['#9be89b', '#ffd75e', '#ff9a4d', '#9fd3ff'];   // 3 months per season: months 1-3 spring ... 10-12 winter
const GRASS = [['#5a9e3f', '#4c8a35', '#6fb44a'], ['#6bab3a', '#5a9630', '#82c24a'], ['#a8923f', '#8f7a33', '#c2a84f'], ['#dfe8ef', '#c8d6e0', '#f4f8fb']];
const CANOPY = [['#2f7a34', '#3f9a45'], ['#2d8a32', '#45b04c'], ['#c4622a', '#e08a35'], ['#58807a', '#a9c8c2']];
const SEASON_TINT = [null, [255, 225, 120, 0.07], [255, 140, 50, 0.12], [190, 215, 255, 0.16]];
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
  clock.min = DAY_START; lateNotified = false;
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
    const cx = (player.x - Math.round(cam.x)) * scale, cy = (player.y - 10 - Math.round(cam.y)) * scale, R = 7 * TILE * scale;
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
  o.gone = true; o.rg = REGROW[o.k]; o.shake = 0;
  const id = o.k === 'tree' ? 'wood' : 'stone', n = o.k === 'tree' ? 3 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = 6 + Math.random() * 8; drops.push({ k: 'drop', id, n: 1, x: o.x * TILE + 8 + Math.cos(a) * r, y: o.y * TILE + 10 + Math.sin(a) * r * 0.6, age: 0, sy: 0 }); }
}
function hitObj(o) {
  if (o.hp === undefined) o.hp = MAXHP[o.k];
  o.hp -= instaBreak ? 99 : 1; o.shake = 0.25;
  if (o.hp <= 0) breakObj(o);
}
function doAction() {   // use the held hotbar item on the tile in front
  const it = slots[active], tool = it && TOOLS[it.id]; if (!tool) return;
  actionCd = ACT_CD; swingT = SWING;
  if (tool.hits) { const o = findTarget(tool.hits); if (o) hitObj(o); }
  else if (toastT <= 0) toast(`${ITEMS[it.id].n}: coming in a later update`);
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
    if (dist < 10) { const left = addItem(d.id, d.n); if (left <= 0) drops.splice(i, 1); else { d.n = left; d.age = -2; toast('Backpack full'); } }
  }
}
function regrowAll() { for (const o of World.objs) if (o.gone) { o.gone = false; o.hp = undefined; } }
function resetMap() { regrowAll(); drops.length = 0; }
function drawTarget() {   // highlight the tile in front when holding a tool
  const it = slots[active], tool = it && TOOLS[it.id]; if (!tool || paused || invOpen) return;
  const o = tool.hits ? findTarget(tool.hits) : null, p = facePoint(16), tx = o ? o.x : p.tx, ty = o ? o.y : p.ty;
  ctx.fillStyle = o ? 'rgba(124,252,138,.22)' : 'rgba(255,255,255,.08)'; ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
  ctx.lineWidth = 1; ctx.strokeStyle = o ? '#7CFC8A' : 'rgba(255,255,255,.4)'; ctx.strokeRect(tx * TILE + 0.5, ty * TILE + 0.5, TILE - 1, TILE - 1);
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
    ctx.fillStyle = '#744a2a'; ctx.fillRect(px, py + 3, TILE, 1); ctx.fillRect(px, py + 11, TILE, 1);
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
  const it = slots[i];
  if (it) { drawIcon(it.id, x, y, s); if (it.n > 1) txt(String(it.n), x + s - 3 * dpr, y + s * 0.8, s * 0.26, '#fff', 'right', true); }
  if (o.num != null) txt(String(o.num), x + 3 * dpr, y + s * 0.17, s * 0.24, 'rgba(255,255,255,.7)');
}

function tipLines(it) {
  const d = ITEMS[it.id], L = [{ t: d.n + (it.n > 1 ? `  x${it.n}` : ''), c: '#ffd75e', b: true }, { t: d.d, c: '#fff' }];
  if (d.v != null) L.push({ t: `Value: ${d.v * it.n}${CURRENCY}`, c: '#9be89b' });
  return L;
}
const by = (hy, size, f) => hy + size * f;
function drawHUD() {
  const W = canvas.width, H = canvas.height, s = 44 * dpr, y = safe.t + 28 * dpr;
  const xD = W - safe.r - s - 12 * dpr, xP = xD - s - 8 * dpr;
  btn(xD, y, s, s, 'DBG', () => { debug = !debug; }, { bg: debug ? 'rgba(77,255,136,.55)' : 'rgba(0,0,0,.4)', fs: 12 * dpr });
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
    const lines = [`fps ${fps}`, `pos ${player.x.toFixed(1)}, ${player.y.toFixed(1)}`, `tile ${Math.floor(player.x / TILE)}, ${Math.floor(player.y / TILE)}`, `scale ${scale}x  slots ${unlocked()}  speed ${speedMul}x`];
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(safe.l + 8 * dpr, safe.t + 78 * dpr, 230 * dpr, (lines.length * 15 + 8) * dpr);
    lines.forEach((l, i) => txt(l, safe.l + 14 * dpr, safe.t + (92 + i * 15) * dpr, 11 * dpr, '#fff'));
  }
  if (hint > 0) { ctx.globalAlpha = Math.min(1, hint); txt('Touch and drag to move  |  WASD / arrows', W / 2, hy - (hot ? 32 : 14) * dpr, 12 * dpr, '#fff', 'center'); ctx.globalAlpha = 1; }
}

function drawInventory() {
  dim();
  const { size, gap } = slotMetrics(), rows = unlocked() / 10, pad = 12 * dpr, hdr = 36 * dpr, ftr = 66 * dpr;
  const pw = 10 * size + 9 * gap + 2 * pad, ph = hdr + rows * (size + gap) - gap + ftr + pad;
  const px = (canvas.width - pw) / 2, py = Math.max(safe.t + 8 * dpr, (canvas.height - ph) / 2);
  invLayout = { px, py, pad, hdr, size, gap, rows };
  panel(px, py, pw, ph);
  txt(`Backpack  ${unlocked()}/${MAXSLOTS} slots`, px + pad, py + hdr / 2 + 2 * dpr, 14 * dpr, '#fff', 'left', true);
  btn(px + pw - pad - 32 * dpr, py + 4 * dpr, 32 * dpr, 30 * dpr, 'X', toggleInv);
  for (let i = 0; i < unlocked(); i++) { const r = slotRect(i); drawSlot(i, r.x, r.y, size, { sel: i === selSlot, num: i < HOTBAR ? (i + 1) % 10 : null }); }
  const fy = py + hdr + rows * (size + gap) - gap + 10 * dpr, it = slots[selSlot];
  if (it && !drag.held) tipLines(it).forEach((l, i) => txt(l.t, px + pad, fy + (i + 0.5) * 15 * dpr, 11 * dpr, l.c, 'left', l.b));
  else txt('Tap: select  |  Drag: move  |  Hold stack: split', px + pad, fy + 8 * dpr, 11 * dpr, '#cfd8e3');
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

function drawPause() {
  dim();
  const W = canvas.width, H = canvas.height, m = 12 * dpr, availW = W - safe.l - safe.r - 2 * m;
  if (pauseView !== 'main') {   // scrollable sub-screens: changelog and dev kit
    const pw = Math.min(availW, 460 * dpr), ph = Math.min(H - safe.t - safe.b - 2 * m, 560 * dpr), px = (W - pw) / 2, py = (H - ph) / 2;
    panel(px, py, pw, ph);
    txt(pauseView === 'log' ? 'CHANGELOG' : 'DEV KIT', px + 14 * dpr, py + 26 * dpr, 16 * dpr, '#fff', 'left', true);
    btn(px + pw - 84 * dpr - 12 * dpr, py + 8 * dpr, 84 * dpr, 36 * dpr, 'Back', () => openView('main'));
    const vx = px + 14 * dpr, vy = py + 56 * dpr, cw = pw - 28 * dpr, chh = ph - 56 * dpr - 12 * dpr;
    if (pauseView === 'log') {
      const total = changelogContent(0, 0, cw, false), maxS = Math.max(0, total - chh);
      clScroll = Math.min(0, Math.max(-maxS, clScroll));
      ctx.save(); ctx.beginPath(); ctx.rect(vx, vy, cw, chh); ctx.clip();
      changelogContent(vx, vy + clScroll, cw, true); ctx.restore();
      if (maxS > 0) txt('drag or scroll for more', px + pw / 2, py + ph - 8 * dpr, 10 * dpr, 'rgba(255,255,255,.5)', 'center');
      return;
    }
    drawDev(vx, vy, cw, chh); return;
  }
  const pw = Math.min(availW, 360 * dpr), bh = 40 * dpr, g = 10 * dpr, ph = 50 * dpr + 5 * (bh + g) + 30 * dpr;
  const px = (W - pw) / 2, py = (H - ph) / 2; let y = py + 50 * dpr;
  panel(px, py, pw, ph);
  txt('PAUSED', W / 2, py + 28 * dpr, 20 * dpr, '#fff', 'center', true);
  btn(px + g, y, pw - 2 * g, bh, 'Resume', () => { paused = false; }, { bg: 'rgba(40,110,60,.95)' }); y += bh + g;
  btn(px + g, y, bh, bh, '-', () => setZoom(-1)); btn(px + pw - g - bh, y, bh, bh, '+', () => setZoom(1));
  txt(`Zoom ${zoomIdx + 1}/${ZOOMS.length}`, W / 2, y + bh / 2, 14 * dpr, '#fff', 'center', true); y += bh + g;
  btn(px + g, y, pw - 2 * g, bh, 'Changelog', () => openView('log')); y += bh + g;
  btn(px + g, y, pw - 2 * g, bh, 'Dev Kit', () => openView('dev'), { bg: 'rgba(60,90,60,.9)' }); y += bh + g;
  btn(px + g, y, pw - 2 * g, bh, 'Sleep until morning (temp)', sleepUntilMorning, { bg: 'rgba(50,60,120,.95)' }); y += bh + g;
  txt(`${GAME} v${VERSION}`, W / 2, y + 8 * dpr, 11 * dpr, 'rgba(255,255,255,.6)', 'center');
}

// Dev kit: test tools (to be hidden before release). Buttons fire on release so scrolling the list won't trigger them.
function drawDev(vx, vy, cw, chh) {
  const bh = 42 * dpr, g = 8 * dpr, rows = 19, total = rows * (bh + g);
  clScroll = Math.min(0, Math.max(-Math.max(0, total - chh), clScroll));
  ctx.save(); ctx.beginPath(); ctx.rect(vx, vy, cw, chh); ctx.clip();
  let cy = vy + clScroll;
  const o = { tap: true, fs: 13 * dpr }, half = (cw - g) / 2, third = (cw - 2 * g) / 3, sq = bh;
  const reg = () => { if (!(cy + bh / 2 > vy && cy + bh / 2 < vy + chh)) ui.pop(); };   // only tappable while visible
  const B = (x, w, label, fn, extra = {}) => { btn(x, cy, w, bh, label, fn, { ...o, ...extra }); reg(); };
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
  txt('Teleport', vx, cy + bh / 2, 13 * dpr, '#cfd8e3', 'left', true); cy += bh + g;
  B(vx, third, 'Spawn', () => teleport(World.spawn.x, World.spawn.y)); B(vx + third + g, third, 'Farm', () => teleport((World.FARM.x + World.FARM.w / 2) * TILE, (World.FARM.y + World.FARM.h / 2) * TILE)); B(vx + 2 * (third + g), third, 'Town', () => teleport((World.TOWN.x + World.TOWN.w / 2) * TILE, (World.TOWN.y + 1.5) * TILE)); cy += bh + g;
  B(vx, cw, resetArm ? 'Tap again to confirm reset' : 'Reset game (deletes save)', () => { if (resetArm) { resetGame(); resetArm = false; } else resetArm = true; }, { bg: resetArm ? 'rgba(150,40,40,.95)' : undefined }); cy += bh + g;
  txt(`Save key: ${SAVE_KEY}`, vx, cy + 8 * dpr, 10 * dpr, 'rgba(255,255,255,.45)');
  ctx.restore();
  if (total > chh) txt('drag or scroll for more', vx + cw / 2, vy + chh + 4 * dpr, 10 * dpr, 'rgba(255,255,255,.5)', 'center');
}

// ---------- render ----------
function drawHeld() {   // selected hotbar item shown in the player's hands (1 icon pixel = 1 world pixel)
  const it = slots[active], ic = it && ICONS[it.id]; if (!ic) return;
  const side = player.fx < 0 ? -1 : 1, bob = player.moving && Math.floor(player.anim * 8) % 2 ? 1 : 0;
  const sw = swingT > 0 ? Math.sin((1 - swingT / SWING) * Math.PI) * 5 : 0, len = Math.hypot(player.fx, player.fy) || 1;
  const hx = Math.round(player.x) + (player.fx === 0 ? 5 : side * 6) - 4 + Math.round(sw * player.fx / len), hy = Math.round(player.y) - 12 + bob + Math.round(sw * player.fy / len);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const ch = ic.m[r][c]; if (ch !== '.') { ctx.fillStyle = ic.p[ch]; ctx.fillRect(hx + c, hy + r, 1, 1); } }
}

function render(time) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#10304a'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const cx = Math.round(cam.x), cy = Math.round(cam.y);
  ctx.setTransform(scale, 0, 0, scale, -cx * scale, -cy * scale);
  const x0 = Math.max(0, Math.floor(cx / TILE)), x1 = Math.min(MW - 1, Math.floor((cx + vw) / TILE));
  const y0 = Math.max(0, Math.floor(cy / TILE)), y1 = Math.min(MH - 1, Math.floor((cy + vh) / TILE));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) drawTile(World.at(x, y), x, y, time);
  drawTarget();
  const list = [player];  // depth sort: drawn in order of bottom edge
  for (const o of World.objs) if (o.x + o.w + 2 >= x0 && o.x - 2 <= x1 && o.y + o.h + 4 >= y0 && o.y - 2 <= y1) list.push(o);
  for (const d of drops) list.push(d);
  list.sort((a, b) => a.sy - b.sy);
  for (const e of list) { if (e === player) { player.draw(ctx); drawHeld(); } else if (e.k === 'drop') drawDrop(e); else drawObj(e); }
  if (debug) drawDebugWorld();

  ctx.setTransform(1, 0, 0, 1, 0, 0); ui = [];
  drawLight();
  const j = Input.joy;
  if (j.active) {
    const R = Input.radius();
    ctx.lineWidth = 3 * dpr; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(j.ox, j.oy, R, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.arc(j.x, j.y, R * 0.4, 0, 7); ctx.fill();
  }
  if (paused) drawPause(); else if (invOpen) drawInventory(); else drawHUD();
  if (fadeT > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, fadeT / 1.2)})`; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}

// ---------- fixed-timestep loop ----------
const STEP = 1 / 60; let last = performance.now(), acc = 0, saveT = 0;
function frame(now) {
  const dtr = Math.min(0.25, (now - last) / 1000); last = now; acc += dtr;
  if (paused || invOpen) acc = 0;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  tickDrag(); hotTipT = Math.max(0, hotTipT - dtr); fadeT = Math.max(0, fadeT - dtr);
  if (!paused) { saveT += dtr; if (saveT >= 3) { saveT = 0; saveGame(); } }
  render(now / 1000);
  frames++; if (now - fpsT >= 1000) { fps = frames; frames = 0; fpsT = now; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
