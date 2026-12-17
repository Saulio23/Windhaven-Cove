# Windhaven Cove

A pixel-art farm / life-sim RPG set on an archipelago. HTML5 canvas + vanilla JavaScript, built for GitHub Pages and phone-first touch play, with up to 4-player co-op.

**Version notes: see the Changelog (Home screen, bottom right, or the pause menu).**

## Run
Host this folder on GitHub Pages (or any web server). On iPhone: Safari > Share > Add to Home Screen. Saves live in the browser, and Safari tabs and the home screen app keep separate saves.

## Files
`index.html`, `game.js`, `maps.js` (the area maps), `style.css`, `manifest.json`, `netconfig.json` (optional connection settings), `README.md`, `assets/`

## Controls
- Touch: drag to move, USE button to use the held item, tap hotbar slots, bag button for the inventory
- Keyboard and mouse: WASD / arrows move, Space / E / Enter or a mouse click = USE on the tile you face, 1-0 or the mouse wheel for the hotbar, I inventory, P / Esc pause
- Inventory: tap = info, hold a stack = split, drag = move

## Co-op
Home > Multiplayer > pick a world to host (the pause menu shows the 6-character join code). Friends use Join a friend's world. Free services only (GitHub Pages + PeerJS). Everyone needs the same game version.
Settings > Connection log shows how a connection is behaving (direct or relay, ping, drops) and can copy it.


## Farm Test integration build

This copy is a separate integration test based on Windhaven Cove v0.5.
- The original `maps.js` is preserved unchanged; `farm_test` and its start-area override are added by `maps_custom.js`.
- `index.html` loads `maps_custom.js` after `maps.js` and before `game.js`.
- The exported 100x100 tile grid is loaded directly, including `null` cells as invisible, solid VOID.
- The test build starts in `farm_test` so the editor export can be checked immediately.
- The existing v0.5 water collision rules are unchanged in this test build.

## Save-file note for this test

The test map is the starting area for **new save slots**. Existing saves deliberately remember the area and position where they were last saved, so opening an older save can return you to the original farm. This is expected save behaviour and protects existing progress; start a fresh Solo or Multiplayer save slot to enter `farm_test`. Existing saves have not been migrated, reset, or overwritten.
