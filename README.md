# Windhaven Cove

A pixel-art farm / life-sim RPG set on an archipelago. HTML5 canvas + vanilla JavaScript, built for GitHub Pages and phone-first touch play.

## Run
Open `index.html` in a browser, or host this folder on GitHub Pages. On iPhone: Safari > Share > Add to Home Screen. Note: Safari tabs and home screen apps keep separate saves.

## Controls
- Touch: drag anywhere to move (floating joystick, 8 directions); tap hotbar slots; bag button opens the inventory
- Mouse: no walking; click (or hold) = USE on the tile you are facing; WASD / arrows to move
- Keyboard/mouse: WASD / arrows move, 1-0 or mouse wheel for the hotbar, I inventory, P or Esc pause
- Farming: hoe, seeds, watering can, fertiliser and the shipping bin all work with USE on the tile you face
- Use: USE button, Space/E/Enter or click; hold to repeat
- Inventory: tap an item for its tooltip, tap another slot to move it; drag and drop; hold a stack (touch or left click) to pick up half
- Debug overlay: DBG button or ` / F3. Dev Kit: pause menu

## Files
`index.html`, `game.js`, `style.css`, `manifest.json`, `README.md`, `assets/` (icons, and `assets/ui/title.png` + `logo.png`, placeholder title art: replace the files to change the art)

## Co-op multiplayer (v0.4)
- Home > Multiplayer > pick a slot: starts your world and hosts it. The pause menu shows the 6-character join code.
- Friends: Home > Multiplayer > Join a friend's world > enter the code (first time: create a character for that world).
- Up to 4 players. Free: GitHub Pages + PeerJS (loaded from a CDN only when you host or join). Everyone must be on the same game version (refresh the page if joining is refused).
- Best results: host and guests on home Wi-Fi. Mobile data to mobile data can fail on some carriers.
- If the host's screen locks, guests see a waiting screen for up to 3 minutes and reconnect automatically.

## Changelog
### v0.4 - Co-op multiplayer
- Host-run world, join codes, up to 4 players, shared or individual wallets, shared shipping bin
- Sleep vote (day advances when all connected players are ready); time stops only when everyone is in a menu
- Waiting-for-host screen with automatic reconnect (3 minute limit); keeps the screen awake while playing co-op
### v0.3 - Main menu and save slots
- Title screen and Home screen (Continue, Single Player, Multiplayer, Settings, Changelog)
- 5 solo and 5 multiplayer save slots, each an independent farm; every world has its own character (name, skin, hair, shirt, trousers)
- Settings: zoom, Developer mode, delete all data; pause menu: Settings, Changelog, Save and exit to menu
- Shipping bin: no confirm button, items stay until the day ends and can be dragged back out
- Inventory: tap shows info, hold splits, drag moves; PC mouse no longer walks (click = USE on the facing tile)
- Saves from earlier versions become Solo slot 1
### v0.2 - Farming
- Hoe tills grass/dirt (fades back after 3-5 days if unplanted); seeds by season (turnip spring, tomato summer, pumpkin autumn)
- Watering can (25 tiles to start), refill at water; every tile needs water every day; crops grow overnight, ripen, harvest with USE
- Crops wither when their season ends; fertiliser sets 1-5 star quality; each quality stacks separately and is worth more
- Gold counter and placeholder shipping bin (drag items in, confirm, paid next morning)
- More distinct spring and summer colours; smaller night glow
- Dev Kit: watering can tier/fill, water all, crop luck, add gold, clear farmland
### v0.1.5 - Time, calendar and day/night
- Clock and calendar: 12 months of 28 days (placeholder names), 4 seasons, Year 0 start in the last days of winter
- 20-minute days (6:00 AM to 2:00 AM), day/night lighting, placeholder season colours
- Trees and rocks regrow by in-game days; temporary "Sleep until morning" in the pause menu
- Stack value tooltips; Dev Kit time tools (time, date, season, speed, freeze, skip day)
### v0.1.4 - Tools and resource gathering
- USE button (touch) / Space, E, Enter or mouse click (desktop); facing tile highlight
- Axe chops trees (wood), pickaxe breaks rocks (stone); drops are picked up by walking near them
- Trees and rocks regrow; new tool items: shovel, hoe, watering can (not usable yet)
- Dev Kit: instant break, regrow speed, regrow all, reset map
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
