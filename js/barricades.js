// Barricades: wooden walls you place. They block monkeys (and you), but your shots
// fly over them. Monkeys that bump into one start smashing it.
class Barricades {
  constructor(map) {
    this.map = map;
    this.list = [];
  }

  // The wall is a short chain of overlapping circles, so it reuses the circle collisions.
  static circlesFor(x, y, angle) {
    const c = CONFIG.barricades;
    const n = Math.max(2, Math.ceil(c.length / c.radius / 1.5));
    const half = c.length / 2 - c.radius;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = -half + (2 * half * i) / (n - 1);
      out.push({ x: x + dx * t, y: y + dy * t, r: c.radius });
    }
    return out;
  }

  // Where a wall would go: at the mouse (but within reach), turned across your line of fire.
  static placement(player, mouseX, mouseY) {
    const c = CONFIG.barricades;
    let dx = mouseX - player.x;
    let dy = mouseY - player.y;
    const d = Math.hypot(dx, dy) || 1;
    const dist = Math.min(c.placeRange, Math.max(player.r + c.radius + 20, d));
    dx /= d;
    dy /= d;
    return { x: player.x + dx * dist, y: player.y + dy * dist, angle: Math.atan2(dy, dx) + Math.PI / 2 };
  }

  canPlace(x, y, angle, player) {
    if (this.list.length >= CONFIG.barricades.maxPlaced) return false;
    for (const c of Barricades.circlesFor(x, y, angle)) {
      if (c.x < c.r || c.y < c.r || c.x > this.map.width - c.r || c.y > this.map.height - c.r) return false;
      if (this.map.hitsSolid(c.x, c.y, c.r - 2, true)) return false;
      if (Math.hypot(c.x - player.x, c.y - player.y) < c.r + player.r + 2) return false;
    }
    return true;
  }

  place(x, y, angle) {
    const wall = { x, y, angle, hp: CONFIG.barricades.hp, maxHp: CONFIG.barricades.hp, shake: 0, circles: [] };
    for (const c of Barricades.circlesFor(x, y, angle)) {
      c.wall = wall;
      wall.circles.push(c);
      this.map.addSolid(c);
    }
    this.list.push(wall);
    return wall;
  }

  // Returns true if the wall broke.
  damage(wall, amount) {
    if (wall.hp <= 0) return false;
    wall.hp -= amount;
    wall.shake = 0.15;
    if (wall.hp > 0) return false;
    for (const c of wall.circles) this.map.removeSolid(c);
    this.list.splice(this.list.indexOf(wall), 1);
    return true;
  }

  clear() {
    for (const wall of this.list) for (const c of wall.circles) this.map.removeSolid(c);
    this.list.length = 0;
  }

  update(dt) {
    for (const w of this.list) if (w.shake > 0) w.shake -= dt;
  }

  draw(ctx, view) {
    for (const w of this.list) {
      if (!visible(view, w.x, w.y, CONFIG.barricades.length)) continue;
      const jx = w.shake > 0 ? (Math.random() - 0.5) * 4 : 0;
      const jy = w.shake > 0 ? (Math.random() - 0.5) * 4 : 0;
      drawWall(ctx, w.x + jx, w.y + jy, w.angle, w.hp / w.maxHp, 1);
      if (w.hp < w.maxHp) {
        // Health bar.
        const bw = 44;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(w.x - bw / 2, w.y - 30, bw, 6);
        ctx.fillStyle = w.hp / w.maxHp > 0.35 ? '#8fd16a' : '#ef5b4b';
        ctx.fillRect(w.x - bw / 2 + 1, w.y - 29, (bw - 2) * (w.hp / w.maxHp), 4);
      }
    }
  }

  drawGhost(ctx, x, y, angle, ok) {
    ctx.globalAlpha = 0.55;
    drawWall(ctx, x, y, angle, 1, 1);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = ok ? '#8fd16a' : '#ef5b4b';
    const c = CONFIG.barricades;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    roundRect(ctx, -c.length / 2 - 4, -c.radius - 4, c.length + 8, c.radius * 2 + 8, 8);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

// Planks with nails; cracks appear as health drops.
function drawWall(ctx, x, y, angle, health, alpha) {
  const c = CONFIG.barricades;
  const L = c.length;
  const T = c.radius * 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  roundRect(ctx, -L / 2 + 3, -T / 2 + 5, L, T, 4);
  ctx.fill();

  // Three planks.
  const plankColors = ['#9b6a3a', '#a8763f', '#8f6034'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = plankColors[i];
    ctx.strokeStyle = '#4a2f16';
    ctx.lineWidth = 1.5;
    roundRect(ctx, -L / 2, -T / 2 + (i * T) / 3, L, T / 3, 2);
    ctx.fill();
    ctx.stroke();
  }
  // Cross brace.
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-L / 2 + 8, -T / 2 + 3);
  ctx.lineTo(L / 2 - 8, T / 2 - 3);
  ctx.stroke();
  // Nails.
  ctx.fillStyle = '#d0d0c8';
  for (const nx of [-L / 2 + 6, L / 2 - 6]) {
    for (const ny of [-T / 3, 0, T / 3]) {
      ctx.beginPath();
      ctx.arc(nx, ny, 1.6, 0, TAU);
      ctx.fill();
    }
  }
  // Cracks.
  if (health < 0.7) {
    ctx.strokeStyle = '#2b1a0b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-L * 0.15, -T / 2);
    ctx.lineTo(-L * 0.05, 0);
    ctx.lineTo(-L * 0.18, T / 2);
    if (health < 0.35) {
      ctx.moveTo(L * 0.25, -T / 2);
      ctx.lineTo(L * 0.18, -T * 0.1);
      ctx.lineTo(L * 0.3, T / 2);
    }
    ctx.stroke();
  }
  ctx.restore();
}
