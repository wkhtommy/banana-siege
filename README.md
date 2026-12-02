# 🍌 Banana Siege

A single-player survival game that runs in your browser. A jungle full of monkeys wants your bananas. Hold them off
wave after wave, collect what they drop, and spend it on bigger weapons, upgrades and barricades. Every fifth wave
brings a boss.

Plain HTML, CSS and JavaScript. No install, no build step, no downloads, no internet needed.

**▶ Play online:** https://wkhtommy.github.io/banana-siege/

**Source code:** https://github.com/wkhtommy/banana-siege

## Run it on your computer
Download or clone [this repository](https://github.com/wkhtommy/banana-siege), then double-click `index.html`. It opens
in your browser and works offline.

## Features
- **Endless waves** that grow bigger, tougher and faster, with up to 600 monkeys on screen at once
- **5 kinds of monkey**, including a boss, Grumbleback, every 5 waves
- **4 weapons**, from a trusty slingshot to an exploding Coconut Launcher
- **A shop between waves** with weapon upgrades, player upgrades, healing and barricades
- **Wooden barricades** you can place to block paths and funnel the horde
- **Day turns to night** as the waves go on, and your light shrinks to a glow around you
- **Sound effects made in code**, so there are no audio files
- **A new random jungle** every game
- **Your best wave is saved** in your browser

## Controls
| Key | Action |
| --- | --- |
| W A S D / arrow keys | Move |
| Shift | Sprint (uses stamina) |
| Mouse | Aim |
| Hold left click | Shoot |
| R | Reload |
| 1–4 / mouse wheel | Switch weapon |
| B or Tab | Open the shop (between waves) |
| F | Place a barricade (click to place) |
| Enter | Start the next wave early, or play again after game over |
| Esc | Pause (the volume slider is here) |
| F3 | Show frame rate and stats |
| K (with F3 on) | Defeat every monkey (testing only) |
| M (with F3 on) | +100 bananas (testing only) |

## The monkeys
| Monkey | From wave | What to watch for |
| --- | --- | --- |
| Scamp | 1 | Fast and weak, comes in swarms |
| Brute | 3 | Slow, tough, hits hard and shoves you |
| Flinger | 4 | Keeps its distance and lobs coconuts. Move off the red landing ring |
| Leaper | 6 | Crouches, shows a red dashed line, then dashes along it. Sidestep |
| Grumbleback (boss) | 5, 10, 15… | Slams the ground (get out of the red circle) and calls in Scamps. Walks straight through trees |

## Weapons
| Slot | Weapon | Price | Style |
| --- | --- | --- | --- |
| 1 | Slingshot | Free | Reliable single shots |
| 2 | Banana Blaster | 40 🍌 | Rapid fire. Hold the trigger |
| 3 | Peel Spreader | 90 🍌 | Shotgun blast of 7 peels, brutal up close |
| 4 | Coconut Launcher | 160 🍌 | Exploding coconuts that hit everything nearby |

## The shop
Open it with **B** or **Tab** between waves.
- **Weapon upgrades:** damage, fire rate and ammo, up to level 5 each
- **Player upgrades:** max health, move speed, stamina and banana magnet (pickup range)
- **Heal:** +50 health for 12 bananas
- **Barricade:** 10 bananas each, with up to 12 in total

You also get bonus bananas for clearing each wave.

## Tips
- Keep moving. Monkeys surround you fast when you stand still.
- Bananas vanish after 30 seconds, so grab them between fights.
- Buy the Banana Blaster early and upgrade it.
- Use trees, rocks and barricades to make the horde funnel into a line.
- Save some stamina so you can sprint out of a boss slam.

## Put it on GitHub Pages
1. Upload `index.html`, `style.css` and the `js` folder to a GitHub repository. Keep the `js` folder as a folder.
2. In the repository, go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, pick **main** and **/ (root)**, then **Save**.
4. After a minute or two the page shows the game's link, for this repository https://wkhtommy.github.io/banana-siege/.

## Changing the game
All the numbers are in `js/config.js`, including speeds, health, damage, prices, wave sizes and map density. Edit one,
save, and refresh the browser.

Balance as of the last test: a simple bot that kites, auto-aims and buys the Banana Blaster plus upgrades (but never
places barricades) reached waves 7–9 in 10 out of 10 runs (8.3 on average), taking 5–7 minutes. The first boss wave
took about a minute.

## Project layout
```
index.html        page, menus and HUD
style.css         look of the page, menus and HUD
js/
  config.js       every tunable number
  input.js        keyboard and mouse
  audio.js        sound effects, generated in code
  map.js          jungle generation, collisions and drawing
  player.js       player movement, stamina, health and drawing
  monkeys.js      the monkey horde (pathfinding, crowding, attacks, drawing)
  waves.js        wave sizes, breaks and spawning
  weapons.js      weapons and the shots they fire
  pickups.js      banana drops and collecting
  effects.js      particles, explosion rings and damage numbers
  barricades.js   placeable wooden walls
  lighting.js     day, dusk and night darkness and glowing lights
  shop.js         upgrades and the shop screen
  game.js         main loop, camera, HUD and menus
```

The scripts load in that order with plain `<script>` tags, which is why the game runs straight from a double-click
without a web server.
