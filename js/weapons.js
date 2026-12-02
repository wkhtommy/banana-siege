// Weapons: the player's arsenal (owned weapons, ammo, fire rate, reload) and pooled projectiles.

class Projectiles {
  constructor() {
    this.list = [];
    this.pool = [];
  }

  // w = weapon stats (with upgrades applied).
  spawn(x, y, angle, w) {
    const b = this.pool.pop() || { hits: [] };
    // Shotgun pellets travel at slightly different speeds so the blast spreads out.
    const speed = w.projectileSpeed * (w.pellets > 1 ? 0.85 + Math.random() * 0.3 : 1);
    b.x = b.prevX = x;
    b.y = b.prevY = y;
    b.dirX = Math.cos(angle);
    b.dirY = Math.sin(angle);
    b.vx = b.dirX * speed;
    b.vy = b.dirY * speed;
    b.life = w.range / w.projectileSpeed;
    b.damage = w.damage;
    b.splashRadius = w.splashRadius || 0;
    b.splashDamage = w.splashDamage || 0;
    b.r = w.radius;
    b.pierce = w.pierce;
    b.knockback = w.knockback;
    b.color = w.color;
    b.kind = w.key;
    b.spin = Math.random() * TAU;
    b.dead = false;
    b.hits.length = 0;
    this.list.push(b);
  }

  clear() {
    for (const b of this.list) this.pool.push(b);
    this.list.length = 0;
  }

  // Callbacks: onHit(b, monkey) per monkey struck, onWall(b) on a tree or rock,
  // onExpire(b) when a shot runs out of range without hitting anything.
  update(dt, map, monkeys, onHit, onWall, onExpire) {
    const list = this.list;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      b.prevX = b.x;
      b.prevY = b.y;
      b.life -= dt;
      b.spin += dt * 12;

      // Move in small sub-steps so fast shots can't skip over a monkey.
      const dist = Math.hypot(b.vx, b.vy) * dt;
      const steps = Math.max(1, Math.ceil(dist / 10));
      const sub = dt / steps;
      for (let s = 0; s < steps && !b.dead; s++) {
        b.x += b.vx * sub;
        b.y += b.vy * sub;

        if (b.x < 0 || b.y < 0 || b.x > map.width || b.y > map.height) {
          b.dead = true;
          break;
        }
        if (map.hitsSolid(b.x, b.y, b.r)) {
          b.dead = true;
          onWall(b);
          break;
        }
        monkeys.forEachNear(b.x, b.y, (m) => {
          if (b.dead || b.hits.includes(m)) return;
          const dx = m.x - b.x;
          const dy = m.y - b.y;
          const min = m.r + b.r;
          if (dx * dx + dy * dy > min * min) return;
          b.hits.push(m);
          onHit(b, m);
          if (b.pierce > 0) b.pierce--;
          else b.dead = true;
        });
      }

      if (!b.dead && b.life <= 0) {
        b.dead = true;
        onExpire(b);
      }
      if (b.dead) this.pool.push(b);
      else list[w++] = b;
    }
    list.length = w;
  }

  draw(ctx, view, alpha) {
    for (const b of this.list) {
      const x = b.prevX + (b.x - b.prevX) * alpha;
      const y = b.prevY + (b.y - b.prevY) * alpha;
      if (!visible(view, x, y, 30)) continue;

      // Short motion streak.
      ctx.strokeStyle = b.kind === 'blaster' ? 'rgba(255, 230, 120, 0.45)' : 'rgba(255, 255, 255, 0.3)';
      ctx.lineWidth = b.r * 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - b.dirX * (b.kind === 'blaster' ? 28 : 20), y - b.dirY * (b.kind === 'blaster' ? 28 : 20));
      ctx.lineTo(x, y);
      ctx.stroke();

      if (b.kind === 'spreader') {
        // A spinning peel.
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(b.spin);
        ctx.fillStyle = b.color;
        ctx.strokeStyle = '#8a6a00';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, b.r * 1.6, b.r * 0.8, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        continue;
      }

      ctx.fillStyle = b.color;
      ctx.strokeStyle = b.kind === 'coconut' ? '#3b2612' : b.kind === 'blaster' ? '#8a6a00' : '#4d4d47';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, b.r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      if (b.kind === 'coconut') {
        // Three little "eyes" on the coconut.
        ctx.fillStyle = '#3b2612';
        for (let k = 0; k < 3; k++) {
          const a = b.spin + (k / 3) * TAU;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * b.r * 0.45, y + Math.sin(a) * b.r * 0.45, 1.4, 0, TAU);
          ctx.fill();
        }
      }
    }
  }
}

class Arsenal {
  constructor(upgrades) {
    this.upgrades = upgrades;
    this.owned = new Set(['slingshot']);
    this.current = 'slingshot';
    this.ammo = {};
    for (const key of Object.keys(CONFIG.weapons)) this.ammo[key] = this.stats(key).magazine;
    this.cooldown = 0;
    this.reloadTimer = 0;
  }

  // Weapon stats with upgrades applied (defaults to the equipped weapon).
  stats(key = this.current) {
    return this.upgrades.weaponStats(key);
  }

  get weapon() {
    return this.stats();
  }

  get reloading() {
    return this.reloadTimer > 0;
  }

  // 0..1 while reloading, otherwise null.
  get reloadProgress() {
    return this.reloading ? 1 - this.reloadTimer / this.weapon.reloadTime : null;
  }

  give(key) {
    this.owned.add(key);
    this.refill(key);
  }

  refill(key) {
    this.ammo[key] = this.stats(key).magazine;
  }

  select(key) {
    if (!this.owned.has(key) || key === this.current) return false;
    this.current = key;
    this.reloadTimer = 0;                          // switching cancels a reload
    this.cooldown = Math.max(this.cooldown, 0.2);  // short delay to raise the new weapon
    return true;
  }

  selectSlot(slot) {
    const key = Object.keys(CONFIG.weapons).find((k) => CONFIG.weapons[k].slot === slot);
    return key ? this.select(key) : false;
  }

  // Next/previous owned weapon (mouse wheel).
  cycle(dir) {
    const keys = Object.keys(CONFIG.weapons).filter((k) => this.owned.has(k));
    const i = keys.indexOf(this.current);
    return this.select(keys[(i + dir + keys.length) % keys.length]);
  }

  reload() {
    if (this.reloading || this.ammo[this.current] >= this.weapon.magazine) return;
    this.reloadTimer = this.weapon.reloadTime;
  }

  // Returns true if a shot was fired this step.
  update(dt, player, wantFire, wantReload, projectiles) {
    const w = this.weapon;
    this.cooldown -= dt;

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        this.ammo[this.current] = w.magazine;
      }
    }
    if (wantReload) this.reload();
    if (!wantFire || this.cooldown > 0 || this.reloading) return false;
    if (this.ammo[this.current] <= 0) {
      this.reload();
      return false;
    }

    this.ammo[this.current]--;
    this.cooldown = 1 / w.fireRate;
    const muzzle = player.r + 24;
    const mx = player.x + Math.cos(player.aim) * muzzle;
    const my = player.y + Math.sin(player.aim) * muzzle;
    for (let i = 0; i < w.pellets; i++) {
      projectiles.spawn(mx, my, player.aim + (Math.random() - 0.5) * 2 * w.spread, w);
    }
    if (this.ammo[this.current] === 0) this.reload();
    return true;
  }
}
