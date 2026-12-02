// The survivor: movement, sprint/stamina, aiming and drawing.
class Player {
  constructor(x, y) {
    const c = CONFIG.player;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.vx = 0;
    this.vy = 0;
    this.r = c.radius;
    this.stamina = c.maxStamina;
    this.regenDelay = 0;
    this.exhausted = false;
    this.sprinting = false;
    this.inBush = false;
    this.aim = 0;
    this.walk = 0;
    this.speedNow = 0;
    this.maxHealth = c.maxHealth;
    this.health = c.maxHealth;
    this.invuln = 0;
    this.dead = false;
    // Stats that shop upgrades change.
    this.maxStamina = c.maxStamina;
    this.speedMul = 1;
    this.pickupRadius = c.pickupRadius;
    this.weaponKey = 'slingshot';   // which weapon to draw in the hands
  }

  // Returns true if the hit landed (false while flashing after a recent hit).
  // knock multiplies how hard the hit shoves you.
  hurt(amount, fromX, fromY, knock = 1) {
    if (this.dead || this.invuln > 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.invuln = CONFIG.player.invulnTime;
    const dx = this.x - fromX;
    const dy = this.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    this.vx += (dx / d) * CONFIG.player.hitKnockback * knock;
    this.vy += (dy / d) * CONFIG.player.hitKnockback * knock;
    if (this.health <= 0) this.dead = true;
    if (this.onHurt) this.onHurt(amount);
    return true;
  }

  savePrev() {
    this.prevX = this.x;
    this.prevY = this.y;
  }

  update(dt, map, aimX, aimY) {
    const c = CONFIG.player;
    if (this.invuln > 0) this.invuln -= dt;

    // --- Direction from WASD / arrows ---
    let mx = 0;
    let my = 0;
    if (Input.isDown('KeyW') || Input.isDown('ArrowUp')) my -= 1;
    if (Input.isDown('KeyS') || Input.isDown('ArrowDown')) my += 1;
    if (Input.isDown('KeyA') || Input.isDown('ArrowLeft')) mx -= 1;
    if (Input.isDown('KeyD') || Input.isDown('ArrowRight')) mx += 1;
    const moving = mx !== 0 || my !== 0;
    if (moving) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
    }

    // --- Sprint and stamina ---
    const shift = Input.isDown('ShiftLeft') || Input.isDown('ShiftRight');
    this.sprinting = moving && shift && !this.exhausted && this.stamina > 0;
    if (this.sprinting) {
      this.stamina -= c.staminaDrain * dt;
      this.regenDelay = c.staminaRegenDelay;
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.exhausted = true;
      }
    } else if (this.regenDelay > 0) {
      this.regenDelay -= dt;
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + c.staminaRegen * dt);
      if (this.exhausted && this.stamina >= this.maxStamina * c.exhaustRecover) this.exhausted = false;
    }

    // --- Velocity (eases toward the target for a smooth feel) ---
    this.inBush = map.inBush(this.x, this.y);
    const speed = c.speed * this.speedMul * (this.sprinting ? c.sprintMultiplier : 1) * (this.inBush ? c.bushSlow : 1);
    const k = 1 - Math.exp(-c.accel * dt);
    this.vx += (mx * speed - this.vx) * k;
    this.vy += (my * speed - this.vy) * k;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // --- Collisions ---
    map.resolveCircle(this, this.r);
    this.x = Math.max(this.r, Math.min(map.width - this.r, this.x));
    this.y = Math.max(this.r, Math.min(map.height - this.r, this.y));

    this.aim = Math.atan2(aimY - this.y, aimX - this.x);
    this.speedNow = Math.hypot(this.vx, this.vy);
    this.walk += this.speedNow * dt * 0.055;
  }

  // Knocked flat, hat gone, seeing stars.
  _drawDown(ctx, x, y) {
    const r = this.r;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(3, 6, r * 1.4, r * 0.9, 0, 0, TAU);
    ctx.fill();

    ctx.rotate(this.aim + Math.PI);
    ctx.strokeStyle = '#e8b98a';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.6);
    ctx.lineTo(r * 0.5, -r * 1.5);
    ctx.moveTo(0, r * 0.6);
    ctx.lineTo(r * 0.5, r * 1.5);
    ctx.stroke();

    ctx.fillStyle = '#a8915f';
    ctx.strokeStyle = '#2b2118';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.15, r * 0.85, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8b98a';
    ctx.beginPath();
    ctx.arc(r * 0.75, 0, r * 0.42, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // Hat lying nearby.
    ctx.fillStyle = '#a87b45';
    ctx.beginPath();
    ctx.ellipse(r * 2.2, r * 0.9, r * 0.8, r * 0.6, 0.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7d5728';
    ctx.beginPath();
    ctx.ellipse(r * 2.2, r * 0.9, r * 0.5, r * 0.36, 0.4, 0, TAU);
    ctx.fill();

    // Dizzy stars circling the head.
    const t = performance.now() / 1000;
    ctx.fillStyle = '#ffe27a';
    for (let i = 0; i < 3; i++) {
      const a = t * 4 + (i / 3) * TAU;
      ctx.beginPath();
      ctx.arc(r * 0.75 + Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.6, 3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  draw(ctx, x, y) {
    if (this.dead) {
      this._drawDown(ctx, x, y);
      return;
    }
    const r = this.r;
    ctx.save();
    ctx.translate(x, y);
    // Blink while invulnerable after a hit.
    if (this.invuln > 0 && Math.floor(this.invuln * 20) % 2 === 0) ctx.globalAlpha = 0.45;

    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(3, 6, r * 1.05, r * 0.82, 0, 0, TAU);
    ctx.fill();

    ctx.rotate(this.aim);

    // Feet swing while walking.
    const swing = Math.sin(this.walk) * Math.min(1, this.speedNow / 120) * 8;
    ctx.fillStyle = '#3d2a1b';
    ctx.beginPath();
    ctx.ellipse(swing, -r * 0.5, 7, 5, 0, 0, TAU);
    ctx.ellipse(-swing, r * 0.5, 7, 5, 0, 0, TAU);
    ctx.fill();

    // Backpack.
    ctx.fillStyle = '#7a4f26';
    ctx.strokeStyle = '#3b2612';
    ctx.lineWidth = 2;
    roundRect(ctx, -r - 4, -r * 0.6, r * 0.75, r * 1.2, 4);
    ctx.fill();
    ctx.stroke();

    // Arms reaching forward to the weapon.
    ctx.strokeStyle = '#e8b98a';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, r * 0.7);
    ctx.lineTo(r + 8, 4);
    ctx.moveTo(2, -r * 0.7);
    ctx.lineTo(r + 6, -3);
    ctx.stroke();

    drawHeldWeapon(ctx, r, this.weaponKey);

    // Body (khaki shirt).
    ctx.fillStyle = '#c9a86b';
    ctx.strokeStyle = '#2b2118';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // Safari hat seen from above.
    ctx.fillStyle = '#a87b45';
    ctx.beginPath();
    ctx.arc(1, 0, r * 0.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7d5728';
    ctx.beginPath();
    ctx.arc(1, 0, r * 0.52, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(1, 0, r * 0.52, 0, TAU);
    ctx.stroke();

    ctx.restore();
  }
}

// The weapon in the player's hands, drawn facing +x (r = player radius).
function drawHeldWeapon(ctx, r, key) {
  ctx.lineCap = 'round';
  if (key === 'blaster') {
    ctx.fillStyle = '#ffd83d';
    ctx.strokeStyle = '#7a5a00';
    ctx.lineWidth = 2;
    roundRect(ctx, r + 2, -5, 26, 10, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5b3a1e';
    ctx.fillRect(r + 26, -3, 6, 6);
  } else if (key === 'spreader') {
    ctx.fillStyle = '#8a5a2b';
    ctx.strokeStyle = '#3b2612';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r + 2, -4);
    ctx.lineTo(r + 28, -9);
    ctx.lineTo(r + 28, 9);
    ctx.lineTo(r + 2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f2e08a';
    ctx.fillRect(r + 25, -8, 3, 16);
  } else if (key === 'coconut') {
    ctx.fillStyle = '#5f6b4a';
    ctx.strokeStyle = '#2b3020';
    ctx.lineWidth = 2;
    roundRect(ctx, r - 2, -7, 32, 14, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7a5230';
    ctx.beginPath();
    ctx.arc(r + 28, 0, 6, 0, TAU);
    ctx.fill();
  } else {
    // Slingshot.
    ctx.strokeStyle = '#6b3f1a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(r + 6, 0);
    ctx.lineTo(r + 17, 0);
    ctx.lineTo(r + 25, -7);
    ctx.moveTo(r + 17, 0);
    ctx.lineTo(r + 25, 7);
    ctx.stroke();
    ctx.strokeStyle = '#d9c9a3';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(r + 25, -7);
    ctx.lineTo(r + 10, 0);
    ctx.lineTo(r + 25, 7);
    ctx.stroke();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
