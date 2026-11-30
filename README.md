# Windhaven Cove

A pixel-art farm / life-sim RPG set on an archipelago. HTML5 canvas + vanilla JavaScript, built for GitHub Pages and phone-first touch play.

## Run
Open `index.html` in a browser, or host this folder on GitHub Pages. On iPhone: Safari > Share > Add to Home Screen (delete any old shortcut first so the new icon is used).

## Controls
- Touch: drag anywhere to move (floating joystick, 8 directions); tap hotbar slots; bag button opens the inventory
- Keyboard: WASD / arrows move, 1-0 hotbar, I inventory, P or Esc pause
- Debug: DBG button or ` / F3 (in the inventory, debug adds test items and changes backpack tier)

## Files
`index.html`, `game.js`, `style.css`, `manifest.json`, `README.md`, `assets/`

## Changelog
### v0.1.2 - Inventory, pause menu, iPhone fixes
- 10-slot hotbar and bag button; inventory with backpack tiers (10/20/30/40 slots), stacks to 99, tap to move/swap
- Pause button, auto-pause when the app loses focus, pause menu with zoom setting and in-game changelog
- iPhone fixes: 180px icon, maskable icon, safe-area padding, no page zoom or pull-to-refresh
- Debug tools: add test items, change backpack tier
### v0.1.1 - First real iteration
- Single game.js, manifest.json, placeholder icons
### v0.1.0 - Foundation
- Game loop, pixel scaling, touch + keyboard input, test island, collision, depth sorting, camera, debug overlay
