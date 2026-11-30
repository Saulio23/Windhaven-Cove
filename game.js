// Windhaven Cove - game.js (single file). Sections: INPUT, WORLD, PLAYER, MAIN
// ===================== INPUT =====================
// Keyboard + floating touch joystick (snapped to 8 directions). Menus can block the joystick.
const Input = (() => {
  const keys = {};
  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };
  const KEYMAP = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  const api = { dpr: 1, joy, onKey: () => {}, onScroll: () => {} };

  addEventListener('keydown', e => {
    if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); return; }
    if (!e.repeat) api.onKey(e.code);
    if (['Backquote', 'F3', 'Escape', 'Tab'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
  api.reset = () => { for (const k in keys) keys[k] = false; joy.active = false; joy.id = null; };
  addEventListener('blur', api.reset);
  api.radius = () => 50 * api.dpr;

  api.attach = (canvas, getButtons, isBlocked) => {
    let scrollId = null, lastY = 0;
    const pos = e => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
    };
    canvas.addEventListener('pointerdown', e => {
      const p = pos(e);
      for (const b of getButtons()) {
        if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.fn(); return; }
      }
      canvas.setPointerCapture(e.pointerId);
      if (isBlocked()) { scrollId = e.pointerId; lastY = p.y; return; }
      if (joy.active) return;
      Object.assign(joy, { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y, active: true });
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId === scrollId) { const p = pos(e); api.onScroll(p.y - lastY); lastY = p.y; return; }
      if (!joy.active || e.pointerId !== joy.id) return;
      const p = pos(e), R = api.radius();
      let dx = p.x - joy.ox, dy = p.y - joy.oy; const len = Math.hypot(dx, dy);
      if (len > R) { dx *= R / len; dy *= R / len; }
      joy.x = joy.ox + dx; joy.y = joy.oy + dy;
    });
    const end = e => { if (e.pointerId === scrollId) scrollId = null; if (e.pointerId === joy.id) { joy.active = false; joy.id = null; } };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', e => { e.preventDefault(); api.onScroll(-e.deltaY * api.dpr); }, { passive: false });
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
    for (const o of objs) if (overlap(r, o.hb)) return true;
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
      const s = SPEED * dt;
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
const VERSION = '0.1.2', GAME = 'Windhaven Cove';

// Add a new entry at the TOP for every release (shown in the pause menu)
const CHANGELOG = [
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
const ITEMS = {
  axe: { n: 'Axe', max: 1 }, pickaxe: { n: 'Pickaxe', max: 1 }, watering_can: { n: 'Watering Can', max: 1 },
  wood: { n: 'Wood', max: 99 }, stone: { n: 'Stone', max: 99 }, seeds: { n: 'Turnip Seeds', max: 99 },
  turnip: { n: 'Turnip', max: 99 }, fish: { n: 'Fish', max: 99 }
};
// placeholder 8x8 pixel icons (swap for real art later)
const ICONS = {
  axe: { p: { c: '#b8c4cc', h: '#8a5a35' }, m: ['..ccc...', '.cccch..', '.ccch...', '..ch....', '...h....', '...h....', '..h.....', '..h.....'] },
  pickaxe: { p: { c: '#b8c4cc', h: '#8a5a35' }, m: ['.cccc...', 'c....c..', '....h...', '....h...', '...h....', '...h....', '..h.....', '..h.....'] },
  watering_can: { p: { b: '#4aa3c7', d: '#2d6e9c' }, m: ['......d.', '.bbbb.dd', 'bbbbbbd.', 'bbbbbb..', 'bbbbbb..', 'bbbbbb..', '.dddd...', '........'] },
  wood: { p: { w: '#9b7648', W: '#6b4423' }, m: ['........', '..WWWW..', '.WwwwwW.', '.WwWWwW.', '.WwwwwW.', '..WWWW..', '........', '........'] },
  stone: { p: { g: '#a3a5ab', G: '#7d7f85' }, m: ['........', '...gg...', '..gggg..', '.gggGgg.', '.gggggg.', '..GGGG..', '........', '........'] },
  seeds: { p: { g: '#3f9a45', y: '#c9a26b', Y: '#85371f' }, m: ['...gg...', '..g.g...', '..yyyy..', '.yyyyyy.', '.yyYYyy.', '.yyyyyy.', '..yyyy..', '........'] },
  turnip: { p: { g: '#3f9a45', p: '#c04fa0', w: '#f0e6e6' }, m: ['..g.g...', '...g....', '..pppp..', '.pppppp.', '.wwwwww.', '..wwww..', '...ww...', '........'] },
  fish: { p: { f: '#7fd0e6', e: '#111111' }, m: ['........', '...ff..f', '.fffffff', 'fefffff.', '.fffffff', '...ff..f', '........', '........'] }
};
const MAXSLOTS = 40, HOTBAR = 10;
const slots = new Array(MAXSLOTS).fill(null);   // slots 0-9 = hotbar, 10+ = backpack rows
let tier = 0, active = 0, selSlot = -1;          // tier 0 = hotbar only ... tier 3 = 40 slots
const unlocked = () => HOTBAR * (tier + 1);

function addItem(id, n) {
  const max = ITEMS[id].max, u = unlocked();
  for (let i = 0; i < u && n > 0; i++) { const s = slots[i]; if (s && s.id === id && s.n < max) { const a = Math.min(max - s.n, n); s.n += a; n -= a; } }
  for (let i = 0; i < u && n > 0; i++) { if (!slots[i]) { const a = Math.min(max, n); slots[i] = { id, n: a }; n -= a; } }
  return n; // leftover that didn't fit
}
function slotTap(i) {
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
function addTestItems() { [['axe', 1], ['pickaxe', 1], ['watering_can', 1], ['wood', 60], ['stone', 60], ['seeds', 30], ['turnip', 20], ['fish', 5]].forEach(([id, n]) => addItem(id, n)); }
function clearItems() { slots.fill(null); selSlot = -1; }

// ---------- menus ----------
function pauseGame() { if (!paused) { paused = true; pauseView = 'main'; invOpen = false; selSlot = -1; Input.reset(); } }
function toggleInv() { if (paused) return; invOpen = !invOpen; selSlot = -1; Input.reset(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
addEventListener('blur', pauseGame);
Input.attach(canvas, () => ui, () => paused || invOpen);
Input.onScroll = dy => { if (paused && pauseView === 'log') clScroll += dy; };
Input.onKey = code => {
  if (code === 'Backquote' || code === 'F3') debug = !debug;
  else if (code === 'KeyP') { paused ? (paused = false) : pauseGame(); }
  else if (code === 'Escape') {
    if (paused) { pauseView === 'log' ? (pauseView = 'main') : (paused = false); } else if (invOpen) toggleInv(); else pauseGame();
  } else if (code === 'KeyI' || code === 'Tab') toggleInv();
  else if (/^Digit[0-9]$/.test(code) && !paused && !invOpen) active = (+code[5] + 9) % 10;
};

function update(dt) {
  player.update(dt, Input.vector());
  const c = camTarget(), k = 1 - Math.pow(0.001, dt);
  cam.x += (c.x - cam.x) * k; cam.y += (c.y - cam.y) * k;
  hint = Math.max(0, hint - dt);
}

// ---------- world drawing ----------
const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
function drawTile(t, x, y, time) {
  const px = x * TILE, py = y * TILE, h = hash(x, y);
  ctx.fillStyle = ['#25608a', '#4aa3c7', '#e3cf8f', '#5a9e3f', '#8a5a35'][t]; ctx.fillRect(px, py, TILE, TILE);
  if (t === T.GRASS) {
    if (h % 5 === 0) { ctx.fillStyle = '#4c8a35'; ctx.fillRect(px + (h >> 3) % 12 + 2, py + (h >> 6) % 12 + 2, 2, 1); }
    if (h % 11 === 0) { ctx.fillStyle = '#6fb44a'; ctx.fillRect(px + (h >> 4) % 12 + 2, py + (h >> 7) % 12 + 2, 1, 2); }
  } else if (t === T.SAND) {
    if (h % 4 === 0) { ctx.fillStyle = '#d1bb78'; ctx.fillRect(px + (h >> 3) % 13 + 1, py + (h >> 6) % 13 + 1, 2, 1); }
  } else if (t === T.DIRT) {
    ctx.fillStyle = '#744a2a'; ctx.fillRect(px, py + 3, TILE, 1); ctx.fillRect(px, py + 11, TILE, 1);
  } else if (t === T.SHALLOW) {
    if (Math.sin(time * 2 + x * 0.8 + y * 0.5) > 0.6) { ctx.fillStyle = '#7fd0e6'; ctx.fillRect(px + 4, py + 6, 6, 1); }
  } else if (h % 7 === 0) { ctx.fillStyle = '#2d6e9c'; ctx.fillRect(px + (h >> 3) % 10 + 2, py + (h >> 6) % 12 + 2, 4, 1); }
}
function drawObj(o) {
  const px = o.x * TILE, bottom = (o.y + o.h) * TILE;
  if (o.k === 'tree') {
    const cx = px + 8;
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(cx - 7, bottom - 3, 14, 3);
    ctx.fillStyle = '#6b4423'; ctx.fillRect(cx - 2, bottom - 9, 4, 9);
    ctx.fillStyle = '#2f7a34'; ctx.fillRect(cx - 7, bottom - 21, 14, 10); ctx.fillRect(cx - 5, bottom - 25, 10, 4); ctx.fillRect(cx - 5, bottom - 12, 10, 3);
    ctx.fillStyle = '#3f9a45'; ctx.fillRect(cx - 5, bottom - 22, 5, 4); ctx.fillRect(cx - 3, bottom - 25, 4, 2);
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
  for (const o of World.objs) ctx.strokeRect(o.hb.x, o.hb.y, o.hb.w, o.hb.h);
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
  ui.push({ x, y, w, h, fn });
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

function drawHUD() {
  const W = canvas.width, H = canvas.height, s = 44 * dpr, y = safe.t + 12 * dpr;
  const xD = W - safe.r - s - 12 * dpr, xP = xD - s - 8 * dpr;
  btn(xD, y, s, s, 'DBG', () => { debug = !debug; }, { bg: debug ? 'rgba(77,255,136,.55)' : 'rgba(0,0,0,.4)', fs: 12 * dpr });
  btn(xP, y, s, s, '', pauseGame, { bg: 'rgba(0,0,0,.4)' });
  ctx.fillStyle = '#fff'; ctx.fillRect(xP + s * 0.32, y + s * 0.27, s * 0.12, s * 0.46); ctx.fillRect(xP + s * 0.56, y + s * 0.27, s * 0.12, s * 0.46);

  const { size, gap } = slotMetrics(), groupW = 11 * size + 12 * gap;
  const x0 = safe.l + (W - safe.l - safe.r - groupW) / 2, hy = H - safe.b - 10 * dpr - size;
  for (let i = 0; i < HOTBAR; i++) {
    const x = x0 + i * (size + gap);
    drawSlot(i, x, hy, size, { act: i === active, num: (i + 1) % 10 });
    ui.push({ x, y: hy, w: size, h: size, fn: () => { active = i; } });
  }
  const bx = x0 + 10 * size + 9 * gap + 3 * gap;
  btn(bx, hy, size, size, '', toggleInv, { bg: 'rgba(110,70,30,.9)' });
  ctx.fillStyle = '#c9a26b'; ctx.fillRect(bx + size * 0.22, by(hy, size, 0.3), size * 0.56, size * 0.46);
  ctx.fillStyle = '#8a5a35'; ctx.fillRect(bx + size * 0.22, by(hy, size, 0.3), size * 0.56, size * 0.12); ctx.fillRect(bx + size * 0.4, by(hy, size, 0.52), size * 0.2, size * 0.14);
  const hot = slots[active]; if (hot) txt(ITEMS[hot.id].n, W / 2, hy - 12 * dpr, 12 * dpr, '#fff', 'center', true);

  txt(`${GAME} v${VERSION}`, safe.l + 12 * dpr, safe.t + 16 * dpr, 11 * dpr, 'rgba(255,255,255,.7)');
  if (debug) {
    const lines = [`fps ${fps}`, `pos ${player.x.toFixed(1)}, ${player.y.toFixed(1)}`, `tile ${Math.floor(player.x / TILE)}, ${Math.floor(player.y / TILE)}`, `scale ${scale}x  slots ${unlocked()}`];
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(safe.l + 8 * dpr, safe.t + 30 * dpr, 210 * dpr, (lines.length * 15 + 8) * dpr);
    lines.forEach((l, i) => txt(l, safe.l + 14 * dpr, safe.t + (44 + i * 15) * dpr, 11 * dpr, '#fff'));
  }
  if (hint > 0) { ctx.globalAlpha = Math.min(1, hint); txt('Touch and drag to move  |  WASD / arrows', W / 2, hy - (hot ? 32 : 14) * dpr, 12 * dpr, '#fff', 'center'); ctx.globalAlpha = 1; }
}
const by = (hy, size, f) => hy + size * f;

function drawInventory() {
  dim();
  const { size, gap } = slotMetrics(), rows = unlocked() / 10, pad = 12 * dpr, hdr = 36 * dpr, ftr = (debug ? 62 : 34) * dpr;
  const pw = 10 * size + 9 * gap + 2 * pad, ph = hdr + rows * (size + gap) - gap + ftr + pad;
  const px = (canvas.width - pw) / 2, py = Math.max(safe.t + 8 * dpr, (canvas.height - ph) / 2);
  panel(px, py, pw, ph);
  txt(`Backpack  ${unlocked()}/${MAXSLOTS} slots`, px + pad, py + hdr / 2 + 2 * dpr, 14 * dpr, '#fff', 'left', true);
  btn(px + pw - pad - 32 * dpr, py + 4 * dpr, 32 * dpr, 30 * dpr, 'X', toggleInv);
  for (let r = 0; r < rows; r++) for (let c = 0; c < 10; c++) {
    const i = r * 10 + c, x = px + pad + c * (size + gap), y = py + hdr + r * (size + gap);
    drawSlot(i, x, y, size, { sel: i === selSlot, num: r === 0 ? (c + 1) % 10 : null });
    ui.push({ x, y, w: size, h: size, fn: () => slotTap(i) });
  }
  const fy = py + hdr + rows * (size + gap) - gap + 8 * dpr, it = slots[selSlot];
  txt(it ? `${ITEMS[it.id].n} x${it.n}  - tap another slot to move` : 'Tap an item, then another slot to move or swap', px + pad, fy + 8 * dpr, 11 * dpr, '#cfd8e3');
  if (debug) {
    const bw = (pw - 2 * pad - 3 * gap) / 4, by2 = fy + 22 * dpr;
    [['+Items', addTestItems], ['Tier -', () => setTier(tier - 1)], ['Tier +', () => setTier(tier + 1)], ['Clear', clearItems]]
      .forEach(([l, f], i) => btn(px + pad + i * (bw + gap), by2, bw, 28 * dpr, l, f, { fs: 12 * dpr, bg: 'rgba(60,90,60,.9)' }));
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
  if (pauseView === 'log') {
    const pw = Math.min(availW, 460 * dpr), ph = Math.min(H - safe.t - safe.b - 2 * m, 560 * dpr), px = (W - pw) / 2, py = (H - ph) / 2;
    panel(px, py, pw, ph);
    txt('CHANGELOG', px + 14 * dpr, py + 26 * dpr, 16 * dpr, '#fff', 'left', true);
    btn(px + pw - 84 * dpr - 12 * dpr, py + 8 * dpr, 84 * dpr, 36 * dpr, 'Back', () => { pauseView = 'main'; });
    const vx = px + 14 * dpr, vy = py + 56 * dpr, cw = pw - 28 * dpr, chh = ph - 56 * dpr - 12 * dpr;
    const total = changelogContent(0, 0, cw, false), maxS = Math.max(0, total - chh);
    clScroll = Math.min(0, Math.max(-maxS, clScroll));
    ctx.save(); ctx.beginPath(); ctx.rect(vx, vy, cw, chh); ctx.clip();
    changelogContent(vx, vy + clScroll, cw, true); ctx.restore();
    if (maxS > 0) txt('drag or scroll for more', px + pw / 2, py + ph - 8 * dpr, 10 * dpr, 'rgba(255,255,255,.5)', 'center');
    return;
  }
  const pw = Math.min(availW, 360 * dpr), bh = 46 * dpr, g = 12 * dpr, ph = 50 * dpr + 3 * (bh + g) + 34 * dpr;
  const px = (W - pw) / 2, py = (H - ph) / 2; let y = py + 50 * dpr;
  panel(px, py, pw, ph);
  txt('PAUSED', W / 2, py + 28 * dpr, 20 * dpr, '#fff', 'center', true);
  btn(px + g, y, pw - 2 * g, bh, 'Resume', () => { paused = false; }, { bg: 'rgba(40,110,60,.95)' }); y += bh + g;
  btn(px + g, y, bh, bh, '-', () => setZoom(-1)); btn(px + pw - g - bh, y, bh, bh, '+', () => setZoom(1));
  txt(`Zoom ${zoomIdx + 1}/${ZOOMS.length}  (${scale}x)`, W / 2, y + bh / 2, 14 * dpr, '#fff', 'center', true); y += bh + g;
  btn(px + g, y, pw - 2 * g, bh, 'Changelog', () => { pauseView = 'log'; clScroll = 0; }); y += bh + g;
  txt(`${GAME} v${VERSION}`, W / 2, y + 8 * dpr, 11 * dpr, 'rgba(255,255,255,.6)', 'center');
}

// ---------- render ----------
function render(time) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#10304a'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const cx = Math.round(cam.x), cy = Math.round(cam.y);
  ctx.setTransform(scale, 0, 0, scale, -cx * scale, -cy * scale);
  const x0 = Math.max(0, Math.floor(cx / TILE)), x1 = Math.min(MW - 1, Math.floor((cx + vw) / TILE));
  const y0 = Math.max(0, Math.floor(cy / TILE)), y1 = Math.min(MH - 1, Math.floor((cy + vh) / TILE));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) drawTile(World.at(x, y), x, y, time);
  const list = [player];  // depth sort: drawn in order of bottom edge
  for (const o of World.objs) if (o.x + o.w + 2 >= x0 && o.x - 2 <= x1 && o.y + o.h + 4 >= y0 && o.y - 2 <= y1) list.push(o);
  list.sort((a, b) => a.sy - b.sy);
  for (const e of list) e === player ? player.draw(ctx) : drawObj(e);
  if (debug) drawDebugWorld();

  ctx.setTransform(1, 0, 0, 1, 0, 0); ui = [];
  const j = Input.joy;
  if (j.active) {
    const R = Input.radius();
    ctx.lineWidth = 3 * dpr; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(j.ox, j.oy, R, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.arc(j.x, j.y, R * 0.4, 0, 7); ctx.fill();
  }
  if (paused) drawPause(); else if (invOpen) drawInventory(); else drawHUD();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}

// ---------- fixed-timestep loop ----------
const STEP = 1 / 60; let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(0.25, (now - last) / 1000); last = now;
  if (paused || invOpen) acc = 0;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  render(now / 1000);
  frames++; if (now - fpsT >= 1000) { fps = frames; frames = 0; fpsT = now; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
