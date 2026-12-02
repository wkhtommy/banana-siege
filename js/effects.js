// Visual effects: particles and floating damage numbers (both pooled).

class Particles {
  constructor() {
    this.list = [];
    this.pool = [];
  }

  spawn(x, y, vx, vy, life, size, color, drag = 5) {
    if (this.list.length >= CONFIG.effects.maxParticles) return;
    const p = this.pool.pop() || {};
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = p.maxLife = life;
    p.size = size;
    p.color = color;
    p.drag = drag;
    this.list.push(p);
  }

  // A spray of particles in random directions.
  burst(x, y, count, speedMin, speedMax, life, size, colors) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const s = speedMin + Math.random() * (speedMax - speedMin);
      const color = colors[Math.floor(Math.random() * colors.length)];
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, life * (0.6 + Math.random() * 0.6), size * (0.7 + Math.random() * 0.6), color);
    }
  }

  // A spray in a cone around `angle`.
  cone(x, y, angle, spreadAngle, count, speedMin, speedMax, life, size, colors) {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spreadAngle;
      const s = speedMin + Math.random() * (speedMax - speedMin);
      const color = colors[Math.floor(Math.random() * colors.length)];
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, life * (0.6 + Math.random() * 0.6), size, color);
    }
  }

  clear() {
    for (const p of this.list) this.pool.push(p);
    this.list.length = 0;
  }

  update(dt) {
    const list = this.list;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.pool.push(p);
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      list[w++] = p;
    }
    list.length = w;
  }

  draw(ctx, view) {
    for (const p of this.list) {
      if (!visible(view, p.x, p.y, p.size)) continue;
      ctx.globalAlpha = Math.min(1, (p.life / p.maxLife) * 1.5);
      ctx.fillStyle = p.color;
      const s = p.size * (0.5 + 0.5 * (p.life / p.maxLife));
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }
}

// Expanding shockwave rings (explosions, barricades breaking).
class Rings {
  constructor() {
    this.list = [];
  }

  spawn(x, y, radius, color, life = 0.35) {
    this.list.push({ x, y, radius, color, life, maxLife: life });
  }

  clear() {
    this.list.length = 0;
  }

  update(dt) {
    for (const r of this.list) r.life -= dt;
    this.list = this.list.filter((r) => r.life > 0);
  }

  draw(ctx, view) {
    for (const r of this.list) {
      if (!visible(view, r.x, r.y, r.radius)) continue;
      const t = 1 - r.life / r.maxLife;
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 6 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * (0.3 + 0.7 * Math.sqrt(t)), 0, TAU);
      ctx.stroke();
      if (t < 0.25) {
        ctx.globalAlpha = 0.5 * (1 - t / 0.25);
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius * 0.6, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

class DamageNumbers {
  constructor() {
    this.list = [];
    this.pool = [];
  }

  spawn(x, y, value, color = '#ffffff') {
    if (this.list.length >= CONFIG.effects.maxDamageNumbers) {
      this.pool.push(this.list.shift());     // drop the oldest
    }
    const t = this.pool.pop() || {};
    t.x = x + (Math.random() - 0.5) * 14;
    t.y = y;
    t.vy = -70;
    t.text = String(value);
    t.color = color;
    t.life = t.maxLife = 0.7;
    this.list.push(t);
  }

  clear() {
    for (const t of this.list) this.pool.push(t);
    this.list.length = 0;
  }

  update(dt) {
    const list = this.list;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.pool.push(t);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= Math.exp(-3 * dt);
      list[w++] = t;
    }
    list.length = w;
  }

  draw(ctx, view) {
    if (!this.list.length) return;
    ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    for (const t of this.list) {
      if (!visible(view, t.x, t.y, 30)) continue;
      const age = 1 - t.life / t.maxLife;
      ctx.globalAlpha = age < 0.6 ? 1 : 1 - (age - 0.6) / 0.4;
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
