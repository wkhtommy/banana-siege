// Bananas: dropped by monkeys, they hop out, then fly to you when you're close.

const BananaSprite = (() => {
  const SCALE = 2;
  const SIZE = 26;
  const c = document.createElement('canvas');
  c.width = c.height = SIZE * SCALE;
  const g = c.getContext('2d');
  g.scale(SCALE, SCALE);
  g.translate(SIZE / 2, SIZE / 2 - 1);
  g.lineCap = 'round';

  // Curved body: dark outline, then yellow, then a light stripe.
  const arc = (width, color, r = 9) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(0, -6, r, Math.PI * 0.2, Math.PI * 0.8);
    g.stroke();
  };
  arc(8.5, '#7a5a00');
  arc(6, '#ffd83d');
  arc(1.8, '#fff2a8', 10);

  // Brown tips.
  g.fillStyle = '#5b3a1e';
  const tip = (a) => {
    g.beginPath();
    g.arc(Math.cos(a) * 9, -6 + Math.sin(a) * 9, 2, 0, TAU);
    g.fill();
  };
  tip(Math.PI * 0.2);
  tip(Math.PI * 0.8);

  return { canvas: c, size: SIZE };
})();

class Bananas {
  constructor() {
    this.list = [];
    this.pool = [];
  }

  spawn(x, y, count) {
    for (let i = 0; i < count; i++) {
      const b = this.pool.pop() || {};
      const a = Math.random() * TAU;
      const s = 60 + Math.random() * 90;
      b.x = x;
      b.y = y;
      b.vx = Math.cos(a) * s;
      b.vy = Math.sin(a) * s;
      b.z = 0;                  // height above the ground (for the hop)
      b.vz = 200 + Math.random() * 80;
      b.rot = Math.random() * TAU;
      b.spin = (Math.random() - 0.5) * 10;
      b.life = CONFIG.pickups.bananaLife;
      b.magnet = false;
      b.pull = 0;
      this.list.push(b);
    }
  }

  clear() {
    for (const b of this.list) this.pool.push(b);
    this.list.length = 0;
  }

  // Returns how many bananas the player collected this step.
  update(dt, player, map) {
    const c = CONFIG.pickups;
    const pickR = player.pickupRadius;
    let collected = 0;
    const list = this.list;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.pool.push(b);
        continue;
      }

      // Hop and bounce.
      if (b.z > 0 || b.vz > 0) {
        b.vz -= 900 * dt;
        b.z += b.vz * dt;
        if (b.z <= 0) {
          b.z = 0;
          b.vz = b.vz < -60 ? -b.vz * 0.35 : 0;
        }
        b.rot += b.spin * dt;
      }

      const dx = player.x - b.x;
      const dy = player.y - b.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      if (d < pickR) b.magnet = true;

      if (b.magnet && !player.dead) {
        b.pull = Math.min(c.pullMaxSpeed, b.pull + c.pullAccel * dt);
        b.vx = (dx / d) * b.pull;
        b.vy = (dy / d) * b.pull;
      } else {
        const k = Math.exp(-4 * dt);
        b.vx *= k;
        b.vy *= k;
      }
      b.x = Math.max(8, Math.min(map.width - 8, b.x + b.vx * dt));
      b.y = Math.max(8, Math.min(map.height - 8, b.y + b.vy * dt));

      if (d < c.collectRadius) {
        collected++;
        this.pool.push(b);
        continue;
      }
      list[w++] = b;
    }
    list.length = w;
    return collected;
  }

  draw(ctx, view, time) {
    const { canvas, size } = BananaSprite;
    const list = this.list;

    // Shadows in one path.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    for (const b of list) {
      if (!visible(view, b.x, b.y, 20)) continue;
      ctx.moveTo(b.x + 8, b.y + 4);
      ctx.ellipse(b.x, b.y + 4, 8, 4, 0, 0, TAU);
    }
    ctx.fill();

    for (const b of list) {
      if (!visible(view, b.x, b.y, 20)) continue;
      // Blink during the last 5 seconds.
      if (b.life < 5 && Math.floor(b.life * 8) % 2 === 0) continue;
      const bob = b.z > 0 ? 0 : Math.sin(time * 4 + b.rot) * 1.5;
      ctx.save();
      ctx.translate(b.x, b.y - b.z - 4 + bob);
      ctx.rotate(b.rot);
      ctx.drawImage(canvas, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }
}
