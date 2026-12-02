// Main loop, camera, game states and menus.
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);

  const ui = {
    menu: $('menu'),
    pause: $('pause'),
    gameover: $('gameover'),
    hud: $('hud'),
    hint: $('hint'),
    debug: $('debug'),
    best: $('best'),
    howto: $('howto'),
    hurtFlash: $('hurt-flash'),
    waveTitle: $('wave-title'),
    waveSub: $('wave-sub'),
    healthFill: $('health-fill'),
    healthLabel: $('health-label'),
    staminaBar: $('stamina-bar'),
    staminaFill: $('stamina-fill'),
    bananaCount: $('banana-count'),
    killCount: $('kill-count'),
    weaponName: $('weapon-name'),
    ammo: $('ammo'),
    ammoCur: $('ammo-cur'),
    ammoMax: $('ammo-max'),
    reloadBar: $('reload-bar'),
    reloadFill: $('reload-fill'),
    banner: $('banner'),
    bannerTitle: $('banner-title'),
    bannerSub: $('banner-sub'),
    deathFade: $('death-fade'),
    volume: $('volume'),
    volumeValue: $('volume-value'),
    shop: $('shop'),
    weaponSlots: $('weapon-slots'),
    buildHint: $('build-hint'),
    bossBar: $('boss-bar'),
    bossName: $('boss-name'),
    bossFill: $('boss-fill'),
    toast: $('toast'),
  };

  const DEATH_TIME = 1.8;   // seconds of slow motion before the game-over screen
  const DEATH_SLOWMO = 0.3;

  const game = {
    state: 'menu',          // 'menu' | 'playing' | 'shop' | 'paused' | 'dying' | 'dead'
    dyingTimer: 0,
    settings: loadSettings(),
    map: null,
    player: null,
    monkeys: null,
    waves: null,
    arsenal: null,
    projectiles: null,
    bananas: null,
    particles: null,
    numbers: null,
    rings: null,
    upgrades: null,
    barricades: null,
    barricadeStock: 0,      // walls bought but not placed yet
    buildMode: false,       // F: placing a barricade instead of shooting
    holdFire: false,        // ignore the mouse button until it's released
    bananaCount: 0,         // bananas in your pocket, spent in the shop
    bananasCollected: 0,    // total this run
    cam: { x: 0, y: 0, prevX: 0, prevY: 0 },
    mouseWorld: { x: 0, y: 0 },
    time: 0,                // seconds survived this run
    shake: 0,
    hurtFlash: 0,
    showDebug: false,
    updateMs: 0,
  };

  // ---------- Screen size ----------
  let viewW = 0;
  let viewH = 0;
  let dpr = 1;
  let vignette = null;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    vignette = ctx.createRadialGradient(
      viewW / 2, viewH / 2, Math.min(viewW, viewH) * 0.35,
      viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.75
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
  }

  // ---------- Setup ----------
  function newGame() {
    const seed = CONFIG.world.seed ?? Math.floor(Math.random() * 2 ** 31);
    game.map = new GameMap(seed);
    game.player = new Player(game.map.cx, game.map.cy);
    game.monkeys = new MonkeyManager(game.map);
    game.waves = new WaveDirector(game.map);
    game.upgrades = new Upgrades();
    game.arsenal = new Arsenal(game.upgrades);
    game.projectiles = new Projectiles();
    game.bananas = new Bananas();
    game.particles = new Particles();
    game.numbers = new DamageNumbers();
    game.rings = new Rings();
    game.enemyShots = new EnemyShots();
    game.barricades = new Barricades(game.map);
    game.barricadeStock = 0;
    game.buildMode = false;
    game.holdFire = false;
    game.bananaCount = 0;
    game.bananasCollected = 0;
    game.bananaStreak = 0;
    game.bananaStreakTimer = 0;
    game.bananaPop = false;
    game.lighting = new Lighting();
    game.cam.x = game.cam.prevX = game.map.cx;
    game.cam.y = game.cam.prevY = game.map.cy;
    game.time = 0;
    game.shake = 0;
    game.hurtFlash = 0;

    game.player.onHurt = () => {
      game.shake = Math.min(12, game.shake + 6);
      game.hurtFlash = 1;
      Sound.play('hurt');
    };

    game.waves.onWaveStart = (w) => {
      Sound.play('waveStart');
      if (WaveDirector.isBossWave(w)) {
        showBanner('BOSS WAVE', `Wave ${w} · something big is coming`, 'boss');
      } else {
        showBanner(`WAVE ${w}`, `${WaveDirector.countFor(w)} monkeys incoming`);
      }
    };
    game.waves.onWaveClear = (w) => {
      const bonus = waveBonus(w);
      game.bananaCount += bonus;
      game.bananasCollected += bonus;
      Sound.play('waveClear');
      showBanner(`WAVE ${w} CLEARED`, `+${bonus} banana bonus · press B to open the shop`, 'clear');
    };

    game.monkeys.onDash = () => Sound.play('dash');

    game.monkeys.onDeath = (m) => {
      Sound.play(m.r > 16 ? 'bruteDie' : 'monkeyDie');
      const big = m.r / 13;
      game.bananas.spawn(m.x, m.y, m.t.bananas);
      game.particles.burst(m.x, m.y, Math.round(12 * big), 60, 260 * Math.sqrt(big), 0.5, 5 * Math.sqrt(big), [m.t.body, m.t.head, m.t.face]);
      game.particles.burst(m.x, m.y, 6, 20, 90, 0.6, 8 * Math.sqrt(big), ['rgba(255, 255, 255, 0.6)']);
      if (m.t.isBoss) {
        game.rings.spawn(m.x, m.y, 220, '#ffd83d', 0.6);
        game.shake = 16;
        Sound.play('bossDefeated');
        showBanner('BOSS DEFEATED', `${m.t.name} is down · +${m.t.bananas} bananas`, 'clear');
      }
    };

    game.waves.onBossSpawn = (boss) => {
      game.shake = Math.min(14, game.shake + 8);
      Sound.play('bossRoar');
      showToast(`${boss.t.name} has arrived!`);
    };

    // A Flinger throws: aims a little ahead of where you're going, so moving dodges it.
    game.monkeys.onThrow = (m) => {
      const p = game.player;
      const t = m.t;
      const travel = Math.hypot(p.x - m.x, p.y - m.y) / t.throwSpeed;
      const tx = p.x + p.vx * travel * t.throwLead;
      const ty = p.y + p.vy * travel * t.throwLead;
      game.enemyShots.spawn(m.x, m.y, tx, ty, t, t.throwDamage * m.scale.damage);
      Sound.play('throw');
    };

    // The boss's ground slam lands.
    game.monkeys.onSlam = (m) => {
      const t = m.t;
      const p = game.player;
      game.rings.spawn(m.x, m.y, t.slamRadius, '#ef5b4b', 0.5);
      game.particles.burst(m.x, m.y, 30, 100, 420, 0.6, 7, ['#8a6a4a', '#6b5a40', '#c9b08a']);
      game.shake = Math.min(18, game.shake + 14);
      game.lighting.flash(m.x, m.y, t.slamRadius * 1.3, 0.35);
      Sound.play('slam');
      if (Math.hypot(p.x - m.x, p.y - m.y) < t.slamRadius + p.r) {
        p.invuln = 0;                       // the slam always lands if you're inside
        p.hurt(t.slamDamage * m.scale.damage, m.x, m.y, 3.5);
      }
      for (const wall of [...game.barricades.list]) {
        if (Math.hypot(wall.x - m.x, wall.y - m.y) < t.slamRadius + 40) game.monkeys.onWallHit(wall, t.slamDamage * 3, m);
      }
    };

    // The boss calls in a pack of Scamps around itself.
    game.monkeys.onSummon = (m) => {
      const n = m.t.summonCount + Math.floor(game.waves.wave / 5);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        game.monkeys.spawn('scamp', m.x + Math.cos(a) * (m.r + 30), m.y + Math.sin(a) * (m.r + 30), m.scale);
      }
      game.rings.spawn(m.x, m.y, m.r + 60, '#c9c9d1', 0.5);
      Sound.play('summon');
      showToast(`${m.t.name} calls for backup!`);
    };

    game.monkeys.onWallHit = (wall, damage) => {
      const broke = game.barricades.damage(wall, damage);
      game.particles.burst(wall.x, wall.y, broke ? 18 : 3, 40, broke ? 260 : 120, 0.5, broke ? 6 : 3, ['#9b6a3a', '#6b4423', '#c9a86b']);
      Sound.play(broke ? 'wallBreak' : 'wallHit');
      if (broke) {
        game.rings.spawn(wall.x, wall.y, 60, '#c9a86b');
        showToast('A barricade broke!');
      }
    };
  }

  // Extra bananas for clearing a wave, so there's always something to spend.
  function waveBonus(w) {
    return CONFIG.waves.clearBonusBase + CONFIG.waves.clearBonusPerWave * w;
  }

  let toastTimer = 0;
  function showToast(text) {
    ui.toast.textContent = text;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1600);
  }

  // ---------- Shop ----------
  const shop = new Shop(game);

  function openShop() {
    game.buildMode = false;
    setState('shop');
    shop.render();
  }

  function closeShop(startWave = false) {
    if (startWave) game.waves.skipBreak();
    setState('playing');
    game.holdFire = true;
  }

  $('shop-close').addEventListener('click', () => closeShop());
  $('shop-next').addEventListener('click', () => closeShop(true));

  // ---------- Barricade placing ----------
  function toggleBuildMode() {
    if (game.buildMode) {
      game.buildMode = false;
    } else if (game.barricadeStock <= 0) {
      showToast('No barricades — buy them in the shop between waves');
    } else {
      game.buildMode = true;
    }
  }

  function tryPlaceBarricade() {
    const spot = Barricades.placement(game.player, game.mouseWorld.x, game.mouseWorld.y);
    if (!game.barricades.canPlace(spot.x, spot.y, spot.angle, game.player)) {
      showToast("Can't place it there");
      return;
    }
    game.barricades.place(spot.x, spot.y, spot.angle);
    game.particles.burst(spot.x, spot.y, 10, 30, 120, 0.4, 4, ['#c9a86b', '#9b6a3a']);
    Sound.play('place');
    game.barricadeStock--;
    if (game.barricadeStock <= 0) game.buildMode = false;
    game.holdFire = true;
  }

  // Coconut blast: hurts every monkey in range, more near the middle.
  function explode(x, y, b) {
    const r = b.splashRadius;
    game.monkeys.forEachInRadius(x, y, r, (m, d) => {
      const falloff = 1 - 0.5 * Math.min(1, d / r);
      const dmg = b.splashDamage * falloff;
      const dx = (m.x - x) / (d || 1);
      const dy = (m.y - y) / (d || 1);
      const died = game.monkeys.damage(m, dmg, dx, dy, b.knockback);
      game.numbers.spawn(m.x, m.y - m.r - 8, Math.round(dmg), died ? '#ffd83d' : '#ffb35c');
    });
    game.rings.spawn(x, y, r, '#ffb35c');
    game.particles.burst(x, y, 26, 80, 420, 0.5, 6, ['#ffb35c', '#ff7a3d', '#fff3c4', '#7a5230']);
    game.particles.burst(x, y, 10, 20, 120, 0.9, 12, ['rgba(80, 70, 60, 0.5)']);
    game.shake = Math.min(12, game.shake + 5);
    game.lighting.flash(x, y, r * 2.6, 0.35);
    Sound.play('explosion');
  }

  function showBanner(title, sub, kind = '') {
    ui.bannerTitle.textContent = title;
    ui.bannerSub.textContent = sub;
    ui.banner.className = 'hidden';
    void ui.banner.offsetWidth;               // restart the CSS animation
    ui.banner.className = kind;
  }

  function hideBanner() {
    ui.banner.className = 'hidden';
  }

  // ---------- Settings ----------
  function loadSettings() {
    const defaults = { volume: 0.7 };
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem('bananaSiege.settings')) };
    } catch (e) {
      return defaults;
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem('bananaSiege.settings', JSON.stringify(game.settings));
    } catch (e) { /* ignore */ }
  }

  // A shot struck a monkey.
  function onProjectileHit(b, m) {
    const died = game.monkeys.damage(m, b.damage, b.dirX, b.dirY, b.knockback);
    game.numbers.spawn(m.x, m.y - m.r - 8, Math.round(b.damage), died ? '#ffd83d' : '#ffffff');
    if (!died) Sound.play('hit');
    if (b.splashRadius) {
      explode(b.x, b.y, b);
    } else if (!died) {
      game.particles.cone(b.x, b.y, Math.atan2(b.dirY, b.dirX), 1.2, 3, 60, 160, 0.3, 3, [m.t.body, m.t.face]);
    }
  }

  // A shot struck a tree or rock.
  function onProjectileWall(b) {
    if (b.splashRadius) {
      explode(b.x, b.y, b);
      return;
    }
    game.particles.cone(b.x, b.y, Math.atan2(-b.dirY, -b.dirX), 1.6, 5, 40, 160, 0.35, 3, ['#9a9a90', '#6b5a40', '#c9c3b0']);
  }

  // A Flinger's coconut hits the ground.
  function onCoconutLand(s) {
    const p = game.player;
    game.particles.burst(s.tx, s.ty, 8, 40, 160, 0.4, 4, ['#7a5230', '#f4f1e4', '#3b2612']);
    Sound.play('coconutLand');
    if (Math.hypot(p.x - s.tx, p.y - s.ty) < s.splash + p.r) p.hurt(s.damage, s.tx, s.ty, 1.5);
  }

  // A shot flew its full range without hitting anything (coconuts still go off).
  function onProjectileExpire(b) {
    if (b.splashRadius) explode(b.x, b.y, b);
  }

  function setState(state) {
    game.state = state;
    ui.menu.classList.toggle('hidden', state !== 'menu');
    ui.pause.classList.toggle('hidden', state !== 'paused');
    ui.shop.classList.toggle('hidden', state !== 'shop');
    ui.gameover.classList.toggle('hidden', state !== 'dead');
    ui.hud.classList.toggle('hidden', state === 'menu');
    canvas.classList.toggle('playing', state === 'playing' || state === 'dying');
    if (state === 'menu' || state === 'dead') hideBanner();
    if (state !== 'dying') ui.deathFade.style.opacity = 0;
    accumulator = 0;
    Input.clear();
  }

  function startDying() {
    game.dyingTimer = DEATH_TIME;
    game.shake = 14;
    hideBanner();
    setState('dying');
  }

  function startGame() {
    newGame();
    setState('playing');
    ui.hint.classList.remove('fade');
    clearTimeout(startGame.hintTimer);
    startGame.hintTimer = setTimeout(() => ui.hint.classList.add('fade'), 8000);
  }

  // ---------- Best scores ----------
  function loadBest() {
    try {
      return JSON.parse(localStorage.getItem('bananaSiege.best'));
    } catch (e) {
      return null;            // storage blocked or empty
    }
  }

  function saveBest(wave, kills) {
    const best = loadBest() || { wave: 0, kills: 0 };
    const isNew = wave > best.wave || (wave === best.wave && kills > best.kills);
    if (isNew) {
      try {
        localStorage.setItem('bananaSiege.best', JSON.stringify({ wave, kills }));
      } catch (e) { /* ignore */ }
    }
    return { best: isNew ? { wave, kills } : best, isNew };
  }

  function showBest() {
    const best = loadBest();
    ui.best.textContent = best ? `Best: wave ${best.wave} · ${best.kills} monkeys` : 'No best score yet';
  }

  function gameOver() {
    const wave = game.waves.wave;
    const kills = game.monkeys.kills;
    const { best, isNew } = saveBest(wave, kills);
    $('go-wave').textContent = wave;
    $('go-kills').textContent = kills;
    $('go-bananas').textContent = game.bananasCollected;
    $('go-time').textContent = formatTime(game.time);
    $('go-best').textContent = isNew ? 'New best!' : `Best: wave ${best.wave} · ${best.kills} monkeys`;
    Sound.play('gameOver');
    setState('dead');
  }

  // ---------- Update ----------
  function update(dt) {
    const p = game.player;
    const cam = game.cam;

    p.savePrev();
    cam.prevX = cam.x;
    cam.prevY = cam.y;

    game.mouseWorld.x = Input.mouse.x - viewW / 2 + cam.x;
    game.mouseWorld.y = Input.mouse.y - viewH / 2 + cam.y;

    let fired = false;
    if (!Input.mouse.down) game.holdFire = false;
    if (!p.dead) {
      p.update(dt, game.map, game.mouseWorld.x, game.mouseWorld.y);
      const wantFire = Input.mouse.down && !game.buildMode && !game.holdFire;
      const wasReloading = game.arsenal.reloading;
      fired = game.arsenal.update(dt, p, wantFire, Input.isDown('KeyR'), game.projectiles);
      if (!wasReloading && game.arsenal.reloading) Sound.play('reload');
      p.weaponKey = game.arsenal.current;
    }
    if (fired) {
      const mx = p.x + Math.cos(p.aim) * (p.r + 26);
      const my = p.y + Math.sin(p.aim) * (p.r + 26);
      game.particles.cone(mx, my, p.aim, 0.8, 3, 80, 200, 0.15, 3, ['#fff2c0', '#d9c9a3']);
      game.lighting.flash(mx, my, 110, 0.06);
      Sound.play(game.arsenal.current);
    }

    game.waves.update(dt, game.monkeys, p);
    game.monkeys.update(dt, p);
    // Shots check hits using the crowd grid the monkeys just rebuilt.
    game.projectiles.update(dt, game.map, game.monkeys, onProjectileHit, onProjectileWall, onProjectileExpire);
    game.enemyShots.update(dt, game.map, onCoconutLand);
    game.barricades.update(dt);
    game.rings.update(dt);

    const got = game.bananas.update(dt, p, game.map);
    game.bananaStreakTimer -= dt;
    if (got) {
      game.bananaCount += got;
      game.bananasCollected += got;
      game.bananaPop = true;
      // Pickups in quick succession climb in pitch.
      game.bananaStreak = game.bananaStreakTimer > 0 ? Math.min(game.bananaStreak + 1, 12) : 0;
      game.bananaStreakTimer = 0.5;
      Sound.play('banana', 1 + game.bananaStreak * 0.06);
    }
    game.particles.update(dt);
    game.numbers.update(dt);
    game.lighting.update(dt, game.waves.wave);
    updateCamera(dt);

    game.time += dt;
    game.shake = Math.max(0, game.shake - 40 * dt);
    game.hurtFlash = Math.max(0, game.hurtFlash - 3 * dt);
  }

  function updateCamera(dt) {
    const c = CONFIG.camera;
    const cam = game.cam;
    const p = game.player;

    // Lean toward the mouse so you can see where you're aiming.
    const targetX = p.x + (Input.mouse.x - viewW / 2) * c.lookAhead;
    const targetY = p.y + (Input.mouse.y - viewH / 2) * c.lookAhead;
    const k = 1 - Math.exp(-c.smoothing * dt);
    cam.x += (targetX - cam.x) * k;
    cam.y += (targetY - cam.y) * k;

    // Don't show too much of the area outside the map.
    const m = game.map;
    const over = c.edgeOverscroll;
    cam.x = clampAxis(cam.x, viewW, m.width, over);
    cam.y = clampAxis(cam.y, viewH, m.height, over);
  }

  function clampAxis(v, view, size, over) {
    const min = view / 2 - over;
    const max = size - view / 2 + over;
    if (min > max) return size / 2;     // screen bigger than the map
    return Math.max(min, Math.min(max, v));
  }

  // ---------- Render ----------
  function render(alpha) {
    const p = game.player;
    const cam = game.cam;
    let camX = lerp(cam.prevX, cam.x, alpha);
    let camY = lerp(cam.prevY, cam.y, alpha);
    if (game.shake > 0) {
      camX += (Math.random() - 0.5) * game.shake;
      camY += (Math.random() - 0.5) * game.shake;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#16301a';
    ctx.fillRect(0, 0, viewW, viewH);

    // Snap to whole device pixels so the ground doesn't shimmer.
    const ox = Math.round((viewW / 2 - camX) * dpr) / dpr;
    const oy = Math.round((viewH / 2 - camY) * dpr) / dpr;
    const view = { x0: camX - viewW / 2, y0: camY - viewH / 2, x1: camX + viewW / 2, y1: camY + viewH / 2 };

    ctx.save();
    ctx.translate(ox, oy);
    game.map.drawGround(ctx, view);
    game.map.drawUnder(ctx, view);
    game.bananas.draw(ctx, view, game.time);
    game.barricades.draw(ctx, view);
    if (game.buildMode && game.state === 'playing') {
      const spot = Barricades.placement(p, game.mouseWorld.x, game.mouseWorld.y);
      game.barricades.drawGhost(ctx, spot.x, spot.y, spot.angle, game.barricades.canPlace(spot.x, spot.y, spot.angle, p));
    }
    game.monkeys.drawTelegraphs(ctx, view);
    game.monkeys.draw(ctx, view, alpha, { dpr, ox, oy });
    game.projectiles.draw(ctx, view, alpha);
    game.enemyShots.draw(ctx, view, alpha);
    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);
    p.draw(ctx, px, py);
    game.particles.draw(ctx, view);
    game.rings.draw(ctx, view);
    game.map.drawOver(ctx, view, px, py, p.r);
    game.numbers.draw(ctx, view);
    ctx.restore();

    drawLighting(camX, camY, px, py, view);

    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, viewW, viewH);

    if (game.state === 'playing') {
      drawMonkeyArrows(camX, camY);
      drawCrosshair();
    }
    updateHud();
  }

  // Darkness for dusk and night, with light around you, bananas and danger.
  function drawLighting(camX, camY, px, py, view) {
    const c = CONFIG.lighting;
    const lights = [{ x: px, y: py, r: c.playerLight, i: 1 }];
    let n = 0;
    for (const b of game.bananas.list) {
      if (n++ > 60) break;
      if (visible(view, b.x, b.y, 40)) lights.push({ x: b.x, y: b.y, r: c.bananaGlow, i: 0.7 });
    }
    for (const s of game.enemyShots.list) lights.push({ x: s.tx, y: s.ty, r: s.splash * 2.2, i: 0.6 });
    for (const m of game.monkeys.active) {
      if (m.state === 'slam') lights.push({ x: m.x, y: m.y, r: m.t.slamRadius * 1.3, i: 0.7 });
    }
    game.lighting.draw(ctx, viewW, viewH, camX, camY, lights);
  }

  // Point at off-screen monkeys: always the boss, and everyone once only a few are left.
  function drawMonkeyArrows(camX, camY) {
    const w = game.waves;
    if (w.state !== 'active') return;
    const boss = game.monkeys.boss;
    if (boss) drawEdgeArrow(boss.x - camX + viewW / 2, boss.y - camY + viewH / 2, '#ef5b4b', 1.6);
    if (w.remaining(game.monkeys) > 10) return;
    for (const m of game.monkeys.active) {
      if (m.alive && m !== boss) drawEdgeArrow(m.x - camX + viewW / 2, m.y - camY + viewH / 2, '#f6c90e', 1);
    }
  }

  function drawEdgeArrow(sx, sy, color, size) {
    if (sx > 0 && sx < viewW && sy > 0 && sy < viewH) return;   // on screen already
    const margin = 34;
    // Push the arrow to the screen edge along the line from the centre.
    const dx = sx - viewW / 2;
    const dy = sy - viewH / 2;
    const scale = Math.min((viewW / 2 - margin) / Math.abs(dx || 1e-6), (viewH / 2 - margin) / Math.abs(dy || 1e-6));
    ctx.save();
    ctx.translate(viewW / 2 + dx * scale, viewH / 2 + dy * scale);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.scale(size, size);
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -10);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Aiming reticle at the mouse, with a ring that fills while reloading.
  function drawCrosshair() {
    const x = Input.mouse.x;
    const y = Input.mouse.y;
    const a = game.arsenal;
    const empty = a.ammo[a.current] === 0 && !a.reloading;
    ctx.lineCap = 'round';
    for (const [color, width] of [['rgba(0, 0, 0, 0.6)', 4], [empty ? '#ef5b4b' : '#ffffff', 2]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x - 14, y);
      ctx.lineTo(x - 6, y);
      ctx.moveTo(x + 6, y);
      ctx.lineTo(x + 14, y);
      ctx.moveTo(x, y - 14);
      ctx.lineTo(x, y - 6);
      ctx.moveTo(x, y + 6);
      ctx.lineTo(x, y + 14);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 1.5, 0, TAU);
    ctx.fill();

    if (a.reloading) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#f6c90e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + TAU * a.reloadProgress);
      ctx.stroke();
    }
  }

  function updateHud() {
    if (game.state === 'menu') return;
    const p = game.player;
    const w = game.waves;

    ui.healthFill.style.width = `${(p.health / p.maxHealth) * 100}%`;
    ui.healthLabel.textContent = `${Math.ceil(p.health)} / ${p.maxHealth}`;
    ui.staminaFill.style.width = `${(p.stamina / p.maxStamina) * 100}%`;
    ui.staminaBar.classList.toggle('exhausted', p.exhausted);
    // Red edges: flash on a hit, and a slow pulse when health is low.
    const low = p.health / p.maxHealth;
    const pulse = !p.dead && low < 0.3 ? 0.25 + 0.2 * Math.sin(performance.now() / 180) : 0;
    ui.hurtFlash.style.opacity = Math.max(game.hurtFlash, pulse).toFixed(2);
    if (game.state === 'dying') ui.deathFade.style.opacity = (1 - game.dyingTimer / DEATH_TIME).toFixed(2);
    ui.bananaCount.textContent = game.bananaCount;
    if (game.bananaPop) {
      game.bananaPop = false;
      ui.bananaCount.parentElement.classList.remove('pop');
      void ui.bananaCount.offsetWidth;          // restart the CSS animation
      ui.bananaCount.parentElement.classList.add('pop');
    }
    ui.killCount.textContent = game.monkeys.kills;

    const a = game.arsenal;
    const ammo = a.ammo[a.current];
    ui.weaponName.textContent = a.weapon.name.toUpperCase();
    ui.ammoCur.textContent = a.reloading ? '…' : ammo;
    ui.ammoMax.textContent = ` / ${a.weapon.magazine}`;
    ui.ammo.classList.toggle('empty', ammo === 0 && !a.reloading);
    ui.reloadBar.classList.toggle('hidden', !a.reloading);
    if (a.reloading) ui.reloadFill.style.width = `${a.reloadProgress * 100}%`;

    // Weapon slots 1-4: dim if not owned, highlighted if equipped.
    const slotsKey = Object.keys(CONFIG.weapons).map((k) => (a.owned.has(k) ? (k === a.current ? 'A' : 'O') : 'L')).join('');
    if (ui.weaponSlots.dataset.key !== slotsKey) {
      ui.weaponSlots.dataset.key = slotsKey;
      ui.weaponSlots.innerHTML = Object.keys(CONFIG.weapons).map((k) => {
        const cls = !a.owned.has(k) ? 'locked' : k === a.current ? 'active' : '';
        return `<div class="wslot ${cls}" title="${CONFIG.weapons[k].name}">${CONFIG.weapons[k].slot}</div>`;
      }).join('');
    }

    const boss = game.monkeys.boss;
    ui.bossBar.classList.toggle('hidden', !boss);
    if (boss) {
      ui.bossName.textContent = boss.t.name;
      ui.bossFill.style.width = `${Math.max(0, boss.hp / boss.maxHp) * 100}%`;
    }

    ui.buildHint.classList.toggle('hidden', !game.buildMode);
    if (game.buildMode) {
      ui.buildHint.textContent = `Placing barricade — click to place (${game.barricadeStock} left) · F to cancel`;
    }

    if (w.state === 'break') {
      ui.waveTitle.textContent = w.wave === 0 ? 'GET READY' : `WAVE ${w.wave} CLEARED`;
      ui.waveSub.textContent = `Next wave in ${Math.ceil(w.timer)} · B shop · Enter start now`;
    } else {
      const left = w.remaining(game.monkeys);
      ui.waveTitle.textContent = `WAVE ${w.wave}`;
      ui.waveSub.textContent = `${left} ${left === 1 ? 'monkey' : 'monkeys'} left`;
    }
  }

  // ---------- Debug overlay (F3) ----------
  let fpsFrames = 0;
  let fpsTime = 0;
  let fps = 0;

  function updateDebug(frameTime) {
    fpsFrames++;
    fpsTime += frameTime;
    if (fpsTime < 0.25) return;
    fps = Math.round(fpsFrames / fpsTime);
    fpsFrames = 0;
    fpsTime = 0;
    if (!game.showDebug) return;
    const p = game.player;
    ui.debug.textContent =
      `FPS      ${fps}\n` +
      `Update   ${game.updateMs.toFixed(2)} ms\n` +
      `Path     ${game.monkeys.flow.computeMs.toFixed(2)} ms\n` +
      `Player   ${Math.round(p.x)}, ${Math.round(p.y)}\n` +
      `Speed    ${Math.round(p.speedNow)}${p.sprinting ? ' (sprint)' : ''}${p.inBush ? ' (bush)' : ''}\n` +
      `Monkeys  ${game.monkeys.count} alive, ${game.waves.toSpawn} queued\n` +
      `Walls    ${game.barricades.list.length} placed, ${game.barricadeStock} in pocket\n` +
      `K        defeat all monkeys (test)\n` +
      `M        +100 bananas (test)`;
  }

  // ---------- Main loop (fixed timestep) ----------
  let lastTime = performance.now();
  let accumulator = 0;

  function frame(now) {
    let frameTime = (now - lastTime) / 1000;
    lastTime = now;
    if (frameTime > CONFIG.sim.maxFrameTime) frameTime = CONFIG.sim.maxFrameTime;

    // One-shot keys are read once per rendered frame.
    const enter = Input.wasPressed('Enter') || Input.wasPressed('NumpadEnter');
    const shopKey = Input.wasPressed('KeyB') || Input.wasPressed('Tab');
    if (Input.wasPressed('F3')) {
      game.showDebug = !game.showDebug;
      ui.debug.classList.toggle('hidden', !game.showDebug);
    }

    if (game.state === 'shop') {
      if (shopKey || Input.wasPressed('Escape')) closeShop();
      else if (enter) closeShop(true);
    } else if (game.state === 'playing') {
      if (Input.wasPressed('Escape')) {
        if (game.buildMode) game.buildMode = false;
        else setState('paused');
      } else {
        if (enter) game.waves.skipBreak();
        if (shopKey) {
          if (game.waves.state === 'break') openShop();
          else showToast('The shop opens between waves');
        }
        if (Input.wasPressed('KeyF')) toggleBuildMode();
        for (let n = 1; n <= 4; n++) if (Input.wasPressed(`Digit${n}`)) game.arsenal.selectSlot(n);
        if (Input.mouse.wheel) game.arsenal.cycle(Input.mouse.wheel > 0 ? 1 : -1);
        if (game.buildMode && Input.mouse.clicked) tryPlaceBarricade();
        if (game.showDebug && Input.wasPressed('KeyK')) game.monkeys.killAll();
        if (game.showDebug && Input.wasPressed('KeyM')) game.bananaCount += 100;
      }
    } else if (game.state === 'paused' && Input.wasPressed('Escape')) {
      setState('playing');
    } else if (game.state === 'dead' && enter) {
      startGame();
    }

    const dt = CONFIG.sim.dt;
    if (game.state === 'playing') {
      accumulator += frameTime;
      const t0 = performance.now();
      let steps = 0;
      while (accumulator >= dt) {
        update(dt);
        accumulator -= dt;
        steps++;
        if (game.player.dead) break;
      }
      if (steps) game.updateMs = (performance.now() - t0) / steps;
      if (game.player.dead) startDying();
    } else if (game.state === 'dying') {
      // The world keeps going in slow motion while the screen darkens.
      accumulator += frameTime * DEATH_SLOWMO;
      while (accumulator >= dt) {
        update(dt);
        accumulator -= dt;
      }
      game.dyingTimer -= frameTime;
      if (game.dyingTimer <= 0) gameOver();
    } else if (game.state === 'menu') {
      // Slow drift over the jungle behind the menu.
      game.cam.prevX = game.cam.x;
      game.cam.prevY = game.cam.y;
      game.time += frameTime;
      game.cam.x = game.map.cx + Math.cos(game.time * 0.12) * 260;
      game.cam.y = game.map.cy + Math.sin(game.time * 0.09) * 180;
    }

    const alpha = game.state === 'playing' || game.state === 'dying' ? accumulator / dt : 1;
    render(alpha);
    updateDebug(frameTime);
    Input.endFrame();
    requestAnimationFrame(frame);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function formatTime(s) {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, '0')}`;
  }

  function toMenu() {
    newGame();
    showBest();
    setState('menu');
  }

  // ---------- Events ----------
  $('btn-play').addEventListener('click', startGame);
  $('btn-howto').addEventListener('click', () => ui.howto.classList.toggle('hidden'));
  $('btn-resume').addEventListener('click', () => setState('playing'));
  $('btn-restart').addEventListener('click', startGame);
  $('btn-quit').addEventListener('click', toMenu);
  $('btn-again').addEventListener('click', startGame);
  $('btn-go-menu').addEventListener('click', toMenu);

  // Volume (saved between visits; sound effects arrive in a later step).
  const showVolume = () => {
    const pct = Math.round(game.settings.volume * 100);
    ui.volume.value = pct;
    ui.volumeValue.textContent = `${pct}%`;
  };
  ui.volume.addEventListener('input', () => {
    game.settings.volume = ui.volume.value / 100;
    Sound.setVolume(game.settings.volume);
    showVolume();
    saveSettings();
  });
  ui.volume.addEventListener('change', () => Sound.play('click'));
  showVolume();
  Sound.setVolume(game.settings.volume);

  // Browsers only allow sound after the first click or key press.
  window.addEventListener('pointerdown', Sound.unlock);
  window.addEventListener('keydown', Sound.unlock);
  // Little click on menu buttons (shop buttons make their own buy/deny sounds).
  document.addEventListener('click', (e) => {
    if (e.target.closest('.btn')) Sound.play('click');
  });

  // Pause automatically when the game loses focus.
  const autoPause = () => { if (game.state === 'playing') setState('paused'); };
  window.addEventListener('blur', autoPause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });

  window.addEventListener('resize', resize);

  // ---------- Boot ----------
  window.bananaSiege = game;   // handy for poking at the game from the browser console
  // Lets automated balance tests run the real game logic faster than real time.
  game.debug = { update, shop, startGame, viewSize: () => ({ w: viewW, h: viewH }) };
  Input.init();
  resize();
  newGame();
  showBest();
  setState('menu');
  requestAnimationFrame((t) => {
    lastTime = t;
    frame(t);
  });
})();
