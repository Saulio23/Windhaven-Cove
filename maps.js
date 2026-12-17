// Windhaven Cove - maps.js: placeholder area definitions. Edit freely; game.js builds the maps from this file.
// ops (applied in order): ['fill', tile, x, y, w, h] | ['ellipse', tile, cx, cy, rx, ry] | ['border', tile, thickness]
// tiles: deep shallow sand grass dirt floor wall stone path plank hedge cliff
// exits: ['n'|'s'|'w'|'e', start, length, targetArea, targetStart]  (edge strips)  or  { rect:[x,y,w,h], to, at:[x,y], face:[fx,fy] }  (doors)
// objects: ['tree',x,y] ['rock',x,y] ['house',x,y,w,h] ['bin',x,y,w,h] ['bed',x,y,w,h] ['mine',x,y,w,h] ['bld',x,y,w,h,color,label]
//          ['fenceRect',x,y,w,h,gapX,gapW] ['scatter',kind,count,x,y,w,h]
const START_AREA = 'beach_s';
const AREA_DEFS = {
  farm: { name: 'Farm', w: 56, h: 44, seed: 11, base: 'grass', spawn: [27, 12], avoid: [[28, 3, 12, 10]],
    ops: [['border', 'hedge', 1], ['fill', 'path', 26, 1, 4, 42], ['fill', 'path', 30, 8, 4, 3], ['fill', 'path', 30, 18, 25, 4], ['fill', 'dirt', 10, 14, 14, 12],
          ['ellipse', 'shallow', 44, 32, 5, 4], ['ellipse', 'deep', 44, 32, 3, 2]],
    exits: [['n', 26, 4, 'forest', 30], ['s', 26, 4, 'beach_s', 26], ['e', 18, 4, 'town', 36], { rect: [31, 8, 2, 1], to: 'farmhouse', at: [5, 6], face: [0, -1] }],
    objects: [['house', 30, 6, 4, 2], ['bin', 35, 7, 2, 1], ['fenceRect', 9, 13, 16, 14, 16, 2],
              ['scatter', 'tree', 24, 1, 1, 8, 40], ['scatter', 'tree', 14, 31, 28, 22, 14], ['scatter', 'tree', 10, 10, 28, 14, 14], ['scatter', 'tree', 10, 36, 1, 18, 12], ['scatter', 'rock', 16, 10, 28, 40, 14]] },
  farmhouse: { name: 'Farmhouse', w: 12, h: 9, seed: 2, base: 'floor', bg: '#17110c', spawn: [5, 6],
    ops: [['fill', 'wall', 0, 0, 12, 2], ['fill', 'wall', 0, 0, 1, 9], ['fill', 'wall', 11, 0, 1, 9], ['fill', 'wall', 0, 8, 12, 1]],
    exits: [{ rect: [5, 8, 2, 1], to: 'farm', at: [31, 10], face: [0, 1], tile: 'floor' }],
    objects: [['bed', 2, 2, 2, 2]] },
  beach_s: { name: 'South Beach', w: 56, h: 30, seed: 3, base: 'grass', spawn: [28, 15],
    ops: [['fill', 'sand', 0, 9, 56, 13], ['fill', 'shallow', 0, 22, 56, 4], ['fill', 'deep', 0, 26, 56, 4], ['fill', 'cliff', 0, 0, 2, 22], ['fill', 'cliff', 54, 0, 2, 22],
          ['fill', 'hedge', 0, 0, 56, 1], ['fill', 'path', 26, 1, 4, 8], ['fill', 'plank', 40, 16, 2, 10]],
    exits: [['n', 26, 4, 'farm', 26]],
    objects: [['scatter', 'tree', 10, 2, 1, 50, 7], ['scatter', 'rock', 10, 3, 10, 50, 10]] },
  forest: { name: 'Windhaven Forest', w: 64, h: 48, seed: 4, base: 'grass', spawn: [31, 24],
    ops: [['border', 'hedge', 1], ['fill', 'path', 30, 1, 4, 46], ['fill', 'path', 1, 20, 62, 4], ['ellipse', 'shallow', 14, 36, 6, 4], ['ellipse', 'deep', 14, 36, 3, 2]],
    exits: [['n', 30, 4, 'mountain', 20], ['s', 30, 4, 'farm', 26], ['w', 20, 4, 'beach_nw', 14], ['e', 20, 4, 'town', 16]],
    objects: [['scatter', 'tree', 150, 1, 1, 62, 46], ['scatter', 'rock', 14, 1, 1, 62, 46]] },
  mountain: { name: 'Mountain', w: 48, h: 40, seed: 5, base: 'stone', spawn: [21, 36],
    ops: [['fill', 'grass', 0, 30, 48, 10], ['fill', 'cliff', 0, 0, 48, 5], ['ellipse', 'cliff', 8, 18, 4, 3], ['ellipse', 'cliff', 38, 16, 5, 3], ['ellipse', 'cliff', 30, 26, 3, 2],
          ['border', 'cliff', 1], ['fill', 'path', 20, 5, 4, 35]],
    exits: [['s', 20, 4, 'forest', 30]],
    objects: [['mine', 19, 1, 6, 4], ['scatter', 'rock', 44, 1, 5, 46, 24], ['scatter', 'tree', 10, 1, 30, 46, 9]] },
  beach_nw: { name: 'North-West Beach', w: 44, h: 36, seed: 6, base: 'grass', spawn: [30, 15],
    ops: [['fill', 'sand', 0, 0, 26, 36], ['fill', 'shallow', 0, 0, 12, 36], ['fill', 'deep', 0, 0, 7, 36], ['fill', 'hedge', 0, 0, 44, 1], ['fill', 'hedge', 0, 35, 44, 1],
          ['fill', 'hedge', 43, 0, 1, 36], ['fill', 'path', 26, 14, 17, 4]],
    exits: [['e', 14, 4, 'forest', 20]],
    objects: [['scatter', 'tree', 22, 26, 1, 16, 34], ['scatter', 'rock', 14, 8, 1, 18, 34]] },
  town: { name: 'Windhaven Cove', w: 80, h: 60, seed: 7, base: 'grass', spawn: [30, 20], avoid: [[0, 0, 80, 12]],
    ops: [['border', 'hedge', 1], ['ellipse', 'sand', 40, 56, 30, 13], ['ellipse', 'shallow', 40, 58, 24, 10], ['ellipse', 'deep', 40, 60, 18, 6],
          ['fill', 'path', 1, 16, 78, 4], ['fill', 'path', 1, 36, 40, 4], ['fill', 'path', 28, 16, 24, 24], ['fill', 'path', 39, 40, 2, 6], ['fill', 'plank', 39, 45, 2, 14],
          ['fill', 'path', 11, 11, 2, 5], ['fill', 'path', 22, 11, 2, 5], ['fill', 'path', 35, 10, 4, 6], ['fill', 'path', 48, 11, 2, 5], ['fill', 'path', 61, 11, 2, 5]],
    exits: [['w', 16, 4, 'forest', 20], ['w', 36, 4, 'farm', 18]],
    objects: [['bld', 8, 6, 8, 5, '#a0452e', 'STORE'], ['bld', 20, 6, 7, 5, '#3a5a8a', 'SMITH'], ['bld', 32, 4, 10, 6, '#7a6a4a', 'TOWN HALL'], ['bld', 46, 6, 7, 5, '#4a6a4a', 'CLINIC'],
              ['bld', 58, 6, 8, 5, '#c07a30', 'CAFE'], ['bld', 8, 24, 6, 4, '#8a3a3a', 'HOUSE'], ['bld', 60, 24, 6, 4, '#6a3a8a', 'HOUSE'], ['bld', 66, 42, 6, 4, '#3a8a8a', 'HOUSE'],
              ['scatter', 'tree', 30, 1, 1, 78, 58], ['scatter', 'rock', 6, 1, 1, 78, 58]] }
};
