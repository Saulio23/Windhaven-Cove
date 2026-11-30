// Windhaven Cove - game.js (single file). Sections: INPUT, WORLD, PLAYER, MAIN
// ===================== INPUT =====================
const Input = (() => {
  const keys = {};
  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };
  const KEYMAP = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  const api = { dpr: 1, joy, onDebug: () => {}, onAnyInput: () => {} };

  addEventListener('keydown', e => {
    if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; api.onAnyInput(); e.preventDefault(); }
    if (e.code === 'Backquote' || e.code === 'F3') { e.preventDefault(); api.onDebug(); }
  });
  addEventListener('keyup', e => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; joy.active = false; });

  api.radius = () => 50 * api.dpr;

  api.attach = (canvas, getButtons) => {
    const pos = e => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
    };
    canvas.addEventListener('pointerdown', e => {
      const p = pos(e);
      for (const b of getButtons()) {
        if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.fn(); return; }
      }
      if (joy.active) return;
      canvas.setPointerCapture(e.pointerId);
      Object.assign(joy, { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y, active: true });
      api.onAnyInput();
    });
    canvas.addEventListener('pointermove', e => {
      if (!joy.active || e.pointerId !== joy.id) return;
      const p = pos(e), R = api.radius();
      let dx = p.x - joy.ox, dy = p.y - joy.oy; const len = Math.hypot(dx, dy);
      if (len > R) { dx *= R / len; dy *= R / len; }
      joy.x = joy.ox + dx; joy.y = joy.oy + dy;
    });
    const end = e => { if (e.pointerId === joy.id) { joy.active = false; joy.id = null; } };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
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
const VERSION = '0.1.1', GAME = 'Windhaven Cove';
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
let dpr = 1, scale = 4, vw = 0, vh = 0, debug = false, fps = 0, frames = 0, fpsT = 0, hint = 8, buttons = [];
const cam = { x: 0, y: 0 };
const player = new Player(World.spawn.x, World.spawn.y);

function resize() {
  dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(innerWidth * dpr); canvas.height = Math.floor(innerHeight * dpr);
  scale = Math.max(2, Math.floor(Math.min(canvas.width, canvas.height) / (TILE * 14)));
  vw = canvas.width / scale; vh = canvas.height / scale;
  Input.dpr = dpr;
  const s = 44 * dpr;
  buttons = [{ x: canvas.width - s - 12 * dpr, y: 16 * dpr, w: s, h: s, label: 'DBG', fn: () => { debug = !debug; } }];
}
addEventListener('resize', resize); resize();
Input.attach(canvas, () => buttons);
Input.onDebug = () => { debug = !debug; };
Input.onAnyInput = () => { hint = Math.min(hint, 1.5); };

const camTarget = () => {
  const mw = MW * TILE, mh = MH * TILE;
  return {
    x: mw <= vw ? (mw - vw) / 2 : Math.min(Math.max(player.x - vw / 2, 0), mw - vw),
    y: mh <= vh ? (mh - vh) / 2 : Math.min(Math.max(player.y - 10 - vh / 2, 0), mh - vh)
  };
};
{ const c = camTarget(); cam.x = c.x; cam.y = c.y; }

function update(dt) {
  player.update(dt, Input.vector());
  const c = camTarget(), k = 1 - Math.pow(0.001, dt);
  cam.x += (c.x - cam.x) * k; cam.y += (c.y - cam.y) * k;
  hint = Math.max(0, hint - dt);
}

// ---------- drawing ----------
const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
function drawTile(t, x, y, time) {
  const px = x * TILE, py = y * TILE, h = hash(x, y);
  const base = ['#25608a', '#4aa3c7', '#e3cf8f', '#5a9e3f', '#8a5a35'][t];
  ctx.fillStyle = base; ctx.fillRect(px, py, TILE, TILE);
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

function drawDebug() {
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
  ctx.fillStyle = '#fff'; ctx.font = '6px monospace';
  ctx.fillText('FARM (placeholder)', World.FARM.x * TILE, World.FARM.y * TILE - 20);
  ctx.fillText('TOWN (future)', World.TOWN.x * TILE, World.TOWN.y * TILE - 3);
  ctx.fillText('SPAWN', World.spawn.x - 10, World.spawn.y + 10);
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

  // depth sort: everything is drawn in order of its bottom edge
  const list = [player];
  for (const o of World.objs) if (o.x + o.w + 2 >= x0 && o.x - 2 <= x1 && o.y + o.h + 4 >= y0 && o.y - 2 <= y1) list.push(o);
  list.sort((a, b) => a.sy - b.sy);
  for (const e of list) e === player ? player.draw(ctx) : drawObj(e);
  if (debug) drawDebug();

  // screen-space UI
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const j = Input.joy;
  if (j.active) {
    const R = Input.radius();
    ctx.lineWidth = 3 * dpr; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(j.ox, j.oy, R, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.arc(j.x, j.y, R * 0.4, 0, 7); ctx.fill();
  }
  const b = buttons[0];
  ctx.fillStyle = debug ? 'rgba(77,255,136,.55)' : 'rgba(0,0,0,.4)'; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#fff'; ctx.font = `bold ${12 * dpr}px monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = `${11 * dpr}px monospace`; ctx.fillStyle = 'rgba(255,255,255,.65)';
  ctx.fillText(`${GAME} v${VERSION}`, 12 * dpr, canvas.height - 12 * dpr);
  if (debug) {
    const lines = [`fps ${fps}`, `pos ${player.x.toFixed(1)}, ${player.y.toFixed(1)}`, `tile ${Math.floor(player.x / TILE)}, ${Math.floor(player.y / TILE)}`, `scale ${scale}x  view ${vw.toFixed(1)}x${vh.toFixed(1)}px`];
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(8 * dpr, 8 * dpr, 230 * dpr, (lines.length * 15 + 8) * dpr);
    ctx.fillStyle = '#fff'; lines.forEach((l, i) => ctx.fillText(l, 14 * dpr, (24 + i * 15) * dpr));
  }
  if (hint > 0) {
    ctx.globalAlpha = Math.min(1, hint); ctx.textAlign = 'center'; ctx.font = `${13 * dpr}px monospace`; ctx.fillStyle = '#fff';
    ctx.fillText('Touch and drag to move  |  WASD / arrow keys', canvas.width / 2, canvas.height - 48 * dpr);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }
}

// ---------- fixed-timestep loop ----------
const STEP = 1 / 60; let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(0.25, (now - last) / 1000); last = now;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  render(now / 1000);
  frames++; if (now - fpsT >= 1000) { fps = frames; frames = 0; fpsT = now; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
