# Windhaven Cove

A pixel-art farm / life-sim RPG set on an archipelago. HTML5 canvas + vanilla JavaScript, built for GitHub Pages and phone-first touch play.

## Run
Open `index.html` in a browser, or host this folder on GitHub Pages. On iPhone: Safari > Share > Add to Home Screen. Note: Safari tabs and home screen apps keep separate saves.

## Controls
- Touch: drag anywhere to move (floating joystick, 8 directions); tap hotbar slots; bag button opens the inventory
- Keyboard/mouse: WASD / arrows move, 1-0 or mouse wheel for the hotbar, I inventory, P or Esc pause
- Inventory: tap an item for its tooltip, tap another slot to move it; drag and drop; hold a stack (touch or left click) to pick up half
- Debug overlay: DBG button or ` / F3. Dev Kit: pause menu

## Files
`index.html`, `game.js`, `style.css`, `manifest.json`, `README.md`, `assets/`

## Changelog
### v0.1.3 - Controls, tooltips, saving, dev kit
- Mouse wheel cycles the hotbar; drag and drop in the inventory; hold a stack to pick up half
- Tooltips (description and value), selected item shown in the player's hands
- Automatic save/load (inventory, backpack tier, position, zoom)
- Dev Kit in the pause menu: debug overlay, test items, backpack tier, walk speed, teleports, reset game
- Zoom shows as 1/4 to 4/4
### v0.1.2 - Inventory, pause menu, iPhone fixes
- 10-slot hotbar and bag button; backpack tiers (10/20/30/40), stacks to 99, tap to move/swap
- Pause button and menu with zoom and in-game changelog; auto-pause; iPhone fixes and icons
### v0.1.1 - First real iteration
- Single game.js, manifest.json, placeholder icons
### v0.1.0 - Foundation
- Game loop, pixel scaling, touch + keyboard input, test island, collision, depth sorting, camera, debug overlay
