// Jungle map: procedural generation, collision queries and drawing.
const TAU = Math.PI * 2;

// Small fast seeded random number generator.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Uniform grid for fast "what is near this point" lookups.
class SpatialGrid {
  constructor(width, height, cellSize) {
    this.cell = cellSize;
    this.cols = Math.ceil(width / cellSize);
    this.rows = Math.ceil(height / cellSize);
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
    this.stamp = 0;
  }

  insert(item, x, y, r) {
    const c0 = Math.max(0, Math.floor((x - r) / this.cell));
    const c1 = Math.min(this.cols - 1, Math.floor((x + r) / this.cell));
    const r0 = Math.max(0, Math.floor((y - r) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.floor((y + r) / this.cell));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) this.cells[row * this.cols + col].push(item);
    }
    item._stamp = 0;
  }

  remove(item, x, y, r) {
    const c0 = Math.max(0, Math.floor((x - r) / this.cell));
    const c1 = Math.min(this.cols - 1, Math.floor((x + r) / this.cell));
    const r0 = Math.max(0, Math.floor((y - r) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.floor((y + r) / this.cell));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const list = this.cells[row * this.cols + col];
        const i = list.indexOf(item);
        if (i !== -1) list.splice(i, 1);
      }
    }
  }

  // Calls fn(item) once for every item whose cells touch the circle (x, y, r).
  query(x, y, r, fn) {
    const stamp = ++this.stamp;
    const c0 = Math.max(0, Math.floor((x - r) / this.cell));
    const c1 = Math.min(this.cols - 1, Math.floor((x + r) / this.cell));
    const r0 = Math.max(0, Math.floor((y - r) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.floor((y + r) / this.cell));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const list = this.cells[row * this.cols + col];
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          if (item._stamp === stamp) continue;
          item._stamp = stamp;
          fn(item);
        }
      }
    }
  }
}

class GameMap {
  constructor(seed) {
    const W = CONFIG.world.width;
    const H = CONFIG.world.height;
    this.width = W;
    this.height = H;
    this.cx = W / 2;
    this.cy = H / 2;

    const rand = mulberry32(seed);
    const range = (a, b) => a + rand() * (b - a);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];

    this.trees = [];
    this.rocks = [];
    this.bushes = [];
    this.decor = [];
    this.patches = [];
    this.borderTrees = [];
    this.solids = [];        // things that block movement (and later, bullets)

    const m = CONFIG.map;
    const placed = [];
    const canPlace = (x, y, space) => {
      if (Math.hypot(x - this.cx, y - this.cy) < m.clearRadius + space) return false;
      for (const p of placed) {
        if (Math.hypot(x - p.x, y - p.y) < space + p.space) return false;
      }
      return true;
    };
    // Try random spots until `count` objects fit without crowding each other.
    const scatter = (count, make, keep) => {
      let made = 0;
      for (let tries = 0; made < count && tries < count * 60; tries++) {
        const x = range(m.edgeMargin, W - m.edgeMargin);
        const y = range(m.edgeMargin, H - m.edgeMargin);
        const obj = make(x, y);
        if (!canPlace(x, y, obj.space)) continue;
        placed.push({ x, y, space: obj.space });
        keep(obj);
        made++;
      }
    };

    // --- Trees ---
    const leafDark = ['#24602a', '#2a6b2e', '#1f5a28', '#2d7233'];
    const leafLight = ['#3f8f3a', '#4a9a40', '#378632', '#55a447'];
    scatter(m.trees, (x, y) => {
      const canopy = range(55, 85);
      const tree = { x, y, r: range(16, 24), canopy, space: canopy * 0.78, blobs: [], dark: pick(leafDark), light: pick(leafLight) };
      tree.blobs.push({ dx: 0, dy: 0, r: canopy * 0.7 });
      const n = 5 + Math.floor(rand() * 3);
      const rot = rand() * TAU;
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * TAU + range(-0.2, 0.2);
        const d = canopy * range(0.38, 0.5);
        tree.blobs.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d, r: canopy * range(0.42, 0.55) });
      }
      tree.highlights = tree.blobs.map((b) => ({ dx: b.dx - b.r * 0.22, dy: b.dy - b.r * 0.25, r: b.r * 0.62 }));
      return tree;
    }, (tree) => { this.trees.push(tree); this.solids.push(tree); });

    // --- Rocks ---
    const rockColors = ['#8d8f8a', '#83857f', '#979891', '#7c7e79'];
    scatter(m.rocks, (x, y) => {
      const r = range(22, 46);
      const rock = { x, y, r, space: r + 45, color: pick(rockColors), points: [] };
      const n = 7 + Math.floor(rand() * 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + range(-0.15, 0.15);
        const d = r * range(0.88, 1.15);
        rock.points.push([Math.cos(a) * d, Math.sin(a) * d]);
      }
      return rock;
    }, (rock) => { this.rocks.push(rock); this.solids.push(rock); });

    // --- Bushes (slow you down, don't block) ---
    scatter(m.bushes, (x, y) => {
      const r = range(32, 52);
      const bush = { x, y, r, space: r + 20, blobs: [], berries: [] };
      const n = 4 + Math.floor(rand() * 3);
      bush.blobs.push({ dx: 0, dy: 0, r: r * 0.65 });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + range(-0.3, 0.3);
        bush.blobs.push({ dx: Math.cos(a) * r * 0.45, dy: Math.sin(a) * r * 0.45, r: r * range(0.38, 0.5) });
      }
      if (rand() < 0.4) {
        for (let i = 0; i < 6; i++) {
          const a = rand() * TAU;
          const d = rand() * r * 0.7;
          bush.berries.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d });
        }
      }
      return bush;
    }, (bush) => this.bushes.push(bush));

    // --- Ground decoration (no collision) ---
    for (let i = 0; i < 40; i++) {
      this.patches.push({ x: range(0, W), y: range(0, H), rx: range(60, 180), ry: range(40, 120), rot: rand() * TAU });
    }
    const flowerColors = ['#f4e04d', '#f28cb1', '#ffffff', '#b48ef0', '#ff9f43'];
    for (let i = 0; i < m.decor; i++) {
      const roll = rand();
      const kind = roll < 0.6 ? 'tuft' : roll < 0.85 ? 'flower' : 'pebble';
      this.decor.push({
        kind,
        x: range(0, W),
        y: range(0, H),
        rot: rand() * TAU,
        size: range(0.7, 1.3),
        color: kind === 'flower' ? pick(flowerColors) : null,
      });
    }

    // --- Dense jungle wall around the outside of the map ---
    const addBorderTree = (x, y) => {
      const canopy = range(65, 100);
      const blobs = [{ dx: 0, dy: 0, r: canopy * 0.7 }];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + rand();
        blobs.push({ dx: Math.cos(a) * canopy * 0.42, dy: Math.sin(a) * canopy * 0.42, r: canopy * range(0.45, 0.55) });
      }
      this.borderTrees.push({
        x, y, canopy, blobs,
        highlights: blobs.map((b) => ({ dx: b.dx - b.r * 0.22, dy: b.dy - b.r * 0.25, r: b.r * 0.62 })),
        dark: pick(leafDark), light: pick(leafLight),
      });
    };
    for (let t = -200; t <= W + 200; t += 75) {
      addBorderTree(t + range(-20, 20), -range(45, 150));
      addBorderTree(t + range(-20, 20), H + range(45, 150));
    }
    for (let t = -50; t <= H + 50; t += 75) {
      addBorderTree(-range(45, 150), t + range(-20, 20));
      addBorderTree(W + range(45, 150), t + range(-20, 20));
    }

    // --- Lookup grids ---
    this.solidGrid = new SpatialGrid(W, H, 128);
    for (const s of this.solids) this.solidGrid.insert(s, s.x, s.y, s.r);
    this.bushGrid = new SpatialGrid(W, H, 128);
    for (const b of this.bushes) this.bushGrid.insert(b, b.x, b.y, b.r);

    this.groundPattern = null;
    this._buildGroundTile(rand);
  }

  _buildGroundTile(rand) {
    const size = 256;
    const tile = document.createElement('canvas');
    tile.width = tile.height = size;
    const g = tile.getContext('2d');
    g.fillStyle = '#4b7f37';
    g.fillRect(0, 0, size, size);
    const specks = ['#558b3e', '#42742f', '#5c9645', '#4f8639', '#3d6b2c'];
    for (let i = 0; i < 900; i++) {
      g.fillStyle = specks[Math.floor(rand() * specks.length)];
      const x = rand() * size;
      const y = rand() * size;
      const w = 1 + rand() * 3;
      const h = 2 + rand() * 4;
      g.fillRect(x, y, w, h);
      // Wrap around so the tile repeats without a visible seam.
      if (x + w > size) g.fillRect(x - size, y, w, h);
      if (y + h > size) g.fillRect(x, y - size, w, h);
    }
    this.groundTile = tile;
  }

  // ---------- Queries ----------

  // Barricades are added as chains of circles in the same collision grid.
  addSolid(s) {
    this.solidGrid.insert(s, s.x, s.y, s.r);
  }

  removeSolid(s) {
    this.solidGrid.remove(s, s.x, s.y, s.r);
  }

  // Push a moving circle (anything with x, y, vx, vy) out of trees, rocks and barricades.
  // Returns the barricade it bumped into, if any.
  // wallsOnly: ignore trees and rocks (the boss crashes straight through the jungle).
  resolveCircle(ent, radius, wallsOnly = false) {
    let wall = null;
    this.solidGrid.query(ent.x, ent.y, radius, (s) => {
      if (wallsOnly && !s.wall) return;
      const dx = ent.x - s.x;
      const dy = ent.y - s.y;
      const min = s.r + radius;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) return;
      const d = Math.sqrt(d2) || 0.0001;
      const nx = dx / d;
      const ny = dy / d;
      ent.x = s.x + nx * min;
      ent.y = s.y + ny * min;
      // Remove the part of the velocity going into the obstacle so we slide along it.
      const vn = ent.vx * nx + ent.vy * ny;
      if (vn < 0) {
        ent.vx -= vn * nx;
        ent.vy -= vn * ny;
      }
      if (s.wall) wall = s.wall;
    });
    return wall;
  }

  // True if a small circle overlaps a tree trunk or rock.
  // Barricades don't count unless includeWalls is set, so your shots fly over them.
  hitsSolid(x, y, r, includeWalls = false) {
    let hit = false;
    this.solidGrid.query(x, y, r, (s) => {
      if (hit || (s.wall && !includeWalls)) return;
      if ((x - s.x) ** 2 + (y - s.y) ** 2 < (s.r + r) ** 2) hit = true;
    });
    return hit;
  }

  inBush(x, y) {
    let inside = false;
    this.bushGrid.query(x, y, 1, (b) => {
      if (!inside && Math.hypot(x - b.x, y - b.y) < b.r * 0.85) inside = true;
    });
    return inside;
  }

  // ---------- Drawing ----------
  // view = { x0, y0, x1, y1 } visible world rectangle.

  drawGround(ctx, view) {
    if (!this.groundPattern) this.groundPattern = ctx.createPattern(this.groundTile, 'repeat');
    const x0 = Math.max(0, view.x0);
    const y0 = Math.max(0, view.y0);
    const x1 = Math.min(this.width, view.x1);
    const y1 = Math.min(this.height, view.y1);
    if (x1 <= x0 || y1 <= y0) return;

    ctx.fillStyle = this.groundPattern;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

    // Darker and lighter worn patches.
    for (const p of this.patches) {
      if (!visible(view, p.x, p.y, p.rx)) continue;
      ctx.fillStyle = 'rgba(120, 96, 55, 0.18)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, p.rot, 0, TAU);
      ctx.fill();
    }

    // Sandy clearing in the middle.
    if (visible(view, this.cx, this.cy, CONFIG.map.clearRadius * 1.4)) {
      const r = CONFIG.map.clearRadius * 1.4;
      const grad = ctx.createRadialGradient(this.cx, this.cy, 0, this.cx, this.cy, r);
      grad.addColorStop(0, 'rgba(176, 146, 88, 0.45)');
      grad.addColorStop(0.6, 'rgba(160, 135, 80, 0.25)');
      grad.addColorStop(1, 'rgba(160, 135, 80, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, r, 0, TAU);
      ctx.fill();
    }

    // Small decorations.
    for (const d of this.decor) {
      if (!visible(view, d.x, d.y, 12)) continue;
      if (d.kind === 'tuft') {
        ctx.strokeStyle = '#3a6a2a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = -1; i <= 1; i++) {
          const a = d.rot + i * 0.45 - Math.PI / 2;
          ctx.moveTo(d.x + i * 3, d.y);
          ctx.lineTo(d.x + i * 3 + Math.cos(a) * 8 * d.size, d.y + Math.sin(a) * 8 * d.size);
        }
        ctx.stroke();
      } else if (d.kind === 'flower') {
        ctx.fillStyle = d.color;
        for (let i = 0; i < 5; i++) {
          const a = d.rot + (i / 5) * TAU;
          ctx.beginPath();
          ctx.arc(d.x + Math.cos(a) * 3 * d.size, d.y + Math.sin(a) * 3 * d.size, 2.2 * d.size, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = '#f7d046';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 1.6 * d.size, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = '#8b8b80';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, 4 * d.size, 3 * d.size, d.rot, 0, TAU);
        ctx.fill();
      }
    }
  }

  // Everything that sits on the ground below the player.
  drawUnder(ctx, view) {
    // Shadows first so nothing overlaps them wrongly.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    for (const t of this.trees) {
      if (!visible(view, t.x + 14, t.y + 18, t.canopy)) continue;
      ctx.beginPath();
      ctx.ellipse(t.x + 14, t.y + 18, t.canopy * 0.95, t.canopy * 0.8, 0, 0, TAU);
      ctx.fill();
    }
    for (const r of this.rocks) {
      if (!visible(view, r.x, r.y, r.r + 10)) continue;
      ctx.beginPath();
      ctx.ellipse(r.x + 6, r.y + 8, r.r * 1.05, r.r * 0.9, 0, 0, TAU);
      ctx.fill();
    }

    // Bushes.
    for (const b of this.bushes) {
      if (!visible(view, b.x, b.y, b.r + 8)) continue;
      ctx.fillStyle = '#2f7130';
      ctx.beginPath();
      for (const bl of b.blobs) {
        ctx.moveTo(b.x + bl.dx + bl.r, b.y + bl.dy);
        ctx.arc(b.x + bl.dx, b.y + bl.dy, bl.r, 0, TAU);
      }
      ctx.fill();
      ctx.fillStyle = '#46933d';
      ctx.beginPath();
      for (const bl of b.blobs) {
        const r = bl.r * 0.6;
        ctx.moveTo(b.x + bl.dx - bl.r * 0.15 + r, b.y + bl.dy - bl.r * 0.2);
        ctx.arc(b.x + bl.dx - bl.r * 0.15, b.y + bl.dy - bl.r * 0.2, r, 0, TAU);
      }
      ctx.fill();
      if (b.berries.length) {
        ctx.fillStyle = '#d63a3a';
        for (const be of b.berries) {
          ctx.beginPath();
          ctx.arc(b.x + be.dx, b.y + be.dy, 3, 0, TAU);
          ctx.fill();
        }
      }
    }

    // Tree trunks (visible when the canopy fades).
    for (const t of this.trees) {
      if (!visible(view, t.x, t.y, t.r + 4)) continue;
      ctx.fillStyle = '#5b3a1e';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#7a5130';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r * 0.55, 0, TAU);
      ctx.stroke();
    }

    // Rocks.
    for (const r of this.rocks) {
      if (!visible(view, r.x, r.y, r.r * 1.2)) continue;
      ctx.fillStyle = r.color;
      ctx.strokeStyle = '#55574f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      r.points.forEach(([px, py], i) => (i ? ctx.lineTo(r.x + px, r.y + py) : ctx.moveTo(r.x + px, r.y + py)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      r.points.forEach(([px, py], i) => {
        const hx = r.x - r.r * 0.2 + px * 0.55;
        const hy = r.y - r.r * 0.25 + py * 0.55;
        i ? ctx.lineTo(hx, hy) : ctx.moveTo(hx, hy);
      });
      ctx.closePath();
      ctx.fill();
    }
  }

  // Tree canopies, drawn on top of the player. They fade when the player walks underneath.
  drawOver(ctx, view, px, py, pr) {
    for (const t of this.trees) {
      if (!visible(view, t.x, t.y, t.canopy)) continue;
      drawCanopy(ctx, t, Math.hypot(px - t.x, py - t.y) < t.canopy + pr);
    }
    for (const t of this.borderTrees) {
      if (!visible(view, t.x, t.y, t.canopy)) continue;
      drawCanopy(ctx, t, Math.hypot(px - t.x, py - t.y) < t.canopy + pr);
    }
  }
}

function visible(view, x, y, r) {
  return x + r > view.x0 && x - r < view.x1 && y + r > view.y0 && y - r < view.y1;
}

function drawCanopy(ctx, t, faded) {
  // One combined path so overlapping blobs don't show seams when see-through.
  ctx.beginPath();
  for (const b of t.blobs) {
    ctx.moveTo(t.x + b.dx + b.r, t.y + b.dy);
    ctx.arc(t.x + b.dx, t.y + b.dy, b.r, 0, TAU);
  }
  if (faded) {
    ctx.globalAlpha = 0.38;
    ctx.fillStyle = t.dark;
    ctx.fill();
    ctx.globalAlpha = 1;
    return;
  }
  ctx.fillStyle = t.dark;
  ctx.fill();
  ctx.fillStyle = t.light;
  ctx.beginPath();
  for (const h of t.highlights) {
    ctx.moveTo(t.x + h.dx + h.r, t.y + h.dy);
    ctx.arc(t.x + h.dx, t.y + h.dy, h.r, 0, TAU);
  }
  ctx.fill();
}
