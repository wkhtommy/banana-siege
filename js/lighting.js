// Day -> dusk -> night as the waves go up. A darkness layer is drawn over the world
// (at half resolution, it's soft anyway) with glowing holes cut out around lights:
// the player, explosions, muzzle flashes, bananas and danger warnings.
class Lighting {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.scale = 0.5;
    this.phase = 0;        // 0 = day, 0.5 = dusk, 1 = night (eases toward the target)
    this.flashes = [];
  }

  // Where wave w sits between day and night.
  static phaseFor(wave) {
    const c = CONFIG.lighting;
    if (wave <= c.dayUntilWave) return 0;
    return Math.min(1, (wave - c.dayUntilWave) / (c.nightAtWave - c.dayUntilWave));
  }

  // Darkness colour and strength for the current phase.
  ambient() {
    const c = CONFIG.lighting;
    const keys = [
      { at: 0, color: [0, 0, 0], alpha: 0 },
      { at: 0.5, color: c.dusk.color, alpha: c.dusk.alpha },
      { at: 1, color: c.night.color, alpha: c.night.alpha },
    ];
    const p = this.phase;
    const [a, b] = p <= 0.5 ? [keys[0], keys[1]] : [keys[1], keys[2]];
    const t = (p - a.at) / (b.at - a.at);
    const color = a.at === 0 ? b.color : a.color.map((v, i) => Math.round(v + (b.color[i] - v) * t));
    return { color, alpha: a.alpha + (b.alpha - a.alpha) * t };
  }

  // A short burst of light (explosion, muzzle flash, slam).
  flash(x, y, radius, life) {
    if (this.flashes.length < 40) this.flashes.push({ x, y, r: radius, life, maxLife: life });
  }

  update(dt, wave) {
    // Drift slowly toward the new time of day so the change is gentle.
    const target = Lighting.phaseFor(wave);
    this.phase += (target - this.phase) * Math.min(1, dt * 0.25);
    for (const f of this.flashes) f.life -= dt;
    this.flashes = this.flashes.filter((f) => f.life > 0);
  }

  // lights: [{ x, y, r, i }] in world coordinates (i = brightness 0..1).
  draw(ctx, viewW, viewH, camX, camY, lights) {
    const amb = this.ambient();
    if (amb.alpha < 0.01) return;
    const s = this.scale;
    const w = Math.ceil(viewW * s);
    const h = Math.ceil(viewH * s);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const g = this.ctx;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    g.fillStyle = `rgba(${amb.color[0]}, ${amb.color[1]}, ${amb.color[2]}, ${amb.alpha.toFixed(3)})`;
    g.fillRect(0, 0, w, h);

    // Cut soft holes where the light is.
    g.globalCompositeOperation = 'destination-out';
    const ox = viewW / 2 - camX;
    const oy = viewH / 2 - camY;
    const cut = (x, y, r, i) => {
      const sx = (x + ox) * s;
      const sy = (y + oy) * s;
      const sr = r * s;
      if (sx + sr < 0 || sy + sr < 0 || sx - sr > w || sy - sr > h) return;
      const grad = g.createRadialGradient(sx, sy, 0, sx, sy, sr);
      grad.addColorStop(0, `rgba(0, 0, 0, ${i})`);
      grad.addColorStop(0.55, `rgba(0, 0, 0, ${i * 0.6})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = grad;
      g.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    };
    for (const l of lights) cut(l.x, l.y, l.r, l.i);
    for (const f of this.flashes) cut(f.x, f.y, f.r, Math.min(1, (f.life / f.maxLife) * 1.2));

    ctx.drawImage(this.canvas, 0, 0, viewW, viewH);
  }
}
