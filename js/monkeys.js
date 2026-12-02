// Monkeys: a pooled horde with flow-field pathfinding, crowd separation and sprite drawing.

// 8 neighbor directions: 4 straight (cost 2) then 4 diagonal (cost 3).
const FLOW_DX = [1, -1, 0, 0, 1, 1, -1, -1];
const FLOW_DY = [0, 0, 1, -1, 1, -1, 1, -1];
const FLOW_COST = [2, 2, 2, 2, 3, 3, 3, 3];
const FLOW_VX = FLOW_DX.map((x, i) => x / Math.hypot(x, FLOW_DY[i]));
const FLOW_VY = FLOW_DY.map((y, i) => y / Math.hypot(FLOW_DX[i], y));
const FLOW_INF = 0x3fffffff;

// One shared path map toward the player. Every monkey reads its cell's arrow,
// so the cost doesn't grow with the number of monkeys.
class FlowField {
  constructor(map) {
    const cell = (this.cell = CONFIG.flowField.cell);
    this.cols = Math.ceil(map.width / cell);
    this.rows = Math.ceil(map.height / cell);
    const n = this.cols * this.rows;
    this.blocked = new Uint8Array(n);
    this.dist = new Int32Array(n);
    this.dir = new Int8Array(n).fill(-1);
    this.buckets = [];
    this.lastCell = -1;
    this.computeMs = 0;

    // Mark every cell that a tree trunk or rock overlaps.
    const pad = CONFIG.flowField.padding;
    for (const s of map.solids) {
      const r = s.r + pad;
      const c0 = Math.max(0, Math.floor((s.x - r) / cell));
      const c1 = Math.min(this.cols - 1, Math.floor((s.x + r) / cell));
      const r0 = Math.max(0, Math.floor((s.y - r) / cell));
      const r1 = Math.min(this.rows - 1, Math.floor((s.y + r) / cell));
      for (let row = r0; row <= r1; row++) {
        for (let col = c0; col <= c1; col++) {
          const nx = Math.max(col * cell, Math.min(s.x, (col + 1) * cell));
          const ny = Math.max(row * cell, Math.min(s.y, (row + 1) * cell));
          if ((nx - s.x) ** 2 + (ny - s.y) ** 2 < r * r) this.blocked[row * this.cols + col] = 1;
        }
      }
    }
  }

  cellAt(x, y) {
    const col = Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.cell)));
    const row = Math.max(0, Math.min(this.rows - 1, Math.floor(y / this.cell)));
    return row * this.cols + col;
  }

  // Rebuild only when the player moves into a new cell.
  update(px, py) {
    const start = this.cellAt(px, py);
    if (start === this.lastCell) return;
    this.lastCell = start;
    const t0 = performance.now();
    this._compute(start);
    this.computeMs = performance.now() - t0;
  }

  _compute(start) {
    const { cols, rows, dist, dir, blocked } = this;
    dist.fill(FLOW_INF);

    // Dijkstra with a bucket queue. Steps cost 2 or 3, so 4 rotating buckets are
    // enough: a cell is never pushed into the bucket currently being processed.
    const buckets = this.buckets.length ? this.buckets : (this.buckets = [[], [], [], []]);
    for (const b of buckets) b.length = 0;
    dist[start] = 0;
    buckets[0].push(start);
    let pending = 1;
    for (let cost = 0; pending > 0; cost++) {
      const bucket = buckets[cost & 3];
      for (let i = 0; i < bucket.length; i++) {
        const c = bucket[i];
        pending--;
        if (dist[c] !== cost) continue;          // stale entry, found a shorter way already
        const cx = c % cols;
        const cy = (c / cols) | 0;
        for (let k = 0; k < 8; k++) {
          const nx = cx + FLOW_DX[k];
          const ny = cy + FLOW_DY[k];
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const nc = ny * cols + nx;
          if (blocked[nc]) continue;
          // No cutting diagonally past the corner of a blocked cell.
          if (k >= 4 && (blocked[cy * cols + nx] || blocked[ny * cols + cx])) continue;
          const nd = cost + FLOW_COST[k];
          if (nd < dist[nc]) {
            dist[nc] = nd;
            buckets[nd & 3].push(nc);
            pending++;
          }
        }
      }
      bucket.length = 0;
    }

    // Each cell points at its lowest-cost neighbor.
    for (let c = 0; c < dist.length; c++) {
      dir[c] = -1;
      if (c === start) continue;
      const cx = c % cols;
      const cy = (c / cols) | 0;
      let best = dist[c];
      for (let k = 0; k < 8; k++) {
        const nx = cx + FLOW_DX[k];
        const ny = cy + FLOW_DY[k];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= this.rows) continue;
        if (k >= 4 && (this.blocked[cy * cols + nx] || this.blocked[ny * cols + cx])) continue;
        const d = dist[ny * cols + nx];
        if (d < best) {
          best = d;
          dir[c] = k;
        }
      }
    }
  }

  // True when nothing solid sits on the straight line between two points.
  clearLine(x0, y0, x1, y1) {
    const startCell = this.cellAt(x0, y0);
    const endCell = this.cellAt(x1, y1);
    const d = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.ceil(d / (this.cell * 0.5));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const c = this.cellAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
      if (c !== startCell && c !== endCell && this.blocked[c]) return false;
    }
    return true;
  }
}

// Pre-drawn monkey pictures (facing right) so hundreds can be drawn quickly.
const MonkeySprites = (() => {
  const SCALE = 2;
  const cache = {};
  // Poses: 4 walking frames, then an attack frame.
  const POSES = [
    { swing: 0, reach: 0 },
    { swing: 1, reach: 0 },
    { swing: 0, reach: 0 },
    { swing: -1, reach: 0 },
    { swing: 0, reach: 1 },
  ];

  function drawMonkey(t, size, pose) {
    const R = t.radius;
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(size * SCALE);
    const g = c.getContext('2d');
    g.scale(SCALE, SCALE);
    g.translate(size / 2, size / 2);
    g.lineCap = 'round';
    const s = pose.swing * R * 0.45;

    // Tail curling out behind.
    g.strokeStyle = t.body;
    g.lineWidth = R * 0.26;
    g.beginPath();
    g.moveTo(-R * 0.7, 0);
    g.bezierCurveTo(-R * 1.6, -s * 0.4, -R * 2.15, R * 0.45, -R * 1.75, R * 1.0);
    g.quadraticCurveTo(-R * 1.45, R * 1.25, -R * 1.35, R * 0.95);
    g.stroke();

    // Feet.
    g.fillStyle = t.dark;
    g.beginPath();
    g.ellipse(-s, -R * 0.62, R * 0.38, R * 0.26, 0, 0, TAU);
    g.ellipse(s, R * 0.62, R * 0.38, R * 0.26, 0, 0, TAU);
    g.fill();

    // Arms (swing opposite the feet, or reach forward to attack).
    const hx = R * (0.8 + pose.reach * 0.6);
    const hy = R * (0.75 - pose.reach * 0.25);
    g.strokeStyle = t.body;
    g.lineWidth = R * 0.3;
    g.beginPath();
    g.moveTo(R * 0.1, -R * 0.72);
    g.lineTo(hx + s, -hy);
    g.moveTo(R * 0.1, R * 0.72);
    g.lineTo(hx - s, hy);
    g.stroke();
    g.fillStyle = t.face;
    g.beginPath();
    g.arc(hx + s, -hy, R * 0.2, 0, TAU);
    g.arc(hx - s, hy, R * 0.2, 0, TAU);
    g.fill();

    // A coconut ready to throw, held in the right hand.
    if (t.holds === 'coconut') {
      g.fillStyle = '#7a5230';
      g.strokeStyle = '#3b2612';
      g.lineWidth = R * 0.08;
      g.beginPath();
      g.arc(hx - s + R * 0.1, hy + R * 0.1, R * 0.36, 0, TAU);
      g.fill();
      g.stroke();
    }

    // Body.
    g.fillStyle = t.body;
    g.strokeStyle = t.dark;
    g.lineWidth = R * 0.12;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.fill();
    g.stroke();

    // Silver back (boss).
    if (t.back) {
      g.fillStyle = t.back;
      g.beginPath();
      g.ellipse(-R * 0.35, 0, R * 0.5, R * 0.62, 0, 0, TAU);
      g.fill();
    }

    // Ears, then head on top.
    g.fillStyle = t.face;
    g.beginPath();
    g.arc(R * 0.2, -R * 0.66, R * 0.26, 0, TAU);
    g.arc(R * 0.2, R * 0.66, R * 0.26, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = t.head;
    g.beginPath();
    g.arc(R * 0.28, 0, R * 0.64, 0, TAU);
    g.fill();

    // Headband (leaper).
    if (t.band) {
      g.strokeStyle = t.band;
      g.lineWidth = R * 0.18;
      g.beginPath();
      g.arc(R * 0.28, 0, R * 0.5, Math.PI * 0.55, Math.PI * 1.45);
      g.stroke();
      g.beginPath();
      g.moveTo(-R * 0.2, R * 0.1);
      g.lineTo(-R * 0.75, R * 0.35);
      g.moveTo(-R * 0.2, R * 0.1);
      g.lineTo(-R * 0.7, -R * 0.1);
      g.stroke();
    }

    // Face and eyes.
    g.fillStyle = t.face;
    g.beginPath();
    g.ellipse(R * 0.64, 0, R * 0.3, R * 0.42, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#1a0f08';
    g.beginPath();
    g.arc(R * 0.52, -R * 0.2, R * 0.08, 0, TAU);
    g.arc(R * 0.52, R * 0.2, R * 0.08, 0, TAU);
    g.fill();

    // Banana-yellow crown (boss).
    if (t.crown) {
      const cx = R * 0.15;
      g.fillStyle = '#ffd83d';
      g.strokeStyle = '#8a6a00';
      g.lineWidth = R * 0.05;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        const rr = i % 2 === 0 ? R * 0.42 : R * 0.26;
        const px = cx + Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        i ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#d63a3a';
      g.beginPath();
      g.arc(cx, 0, R * 0.09, 0, TAU);
      g.fill();
    }
    return c;
  }

  function whiten(src) {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(255, 255, 255, 0.85)';
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function build(typeName) {
    const t = CONFIG.monkeys[typeName];
    const size = Math.ceil(t.radius * 4.8);
    const frames = POSES.map((p) => drawMonkey(t, size, p));
    return { size, frames, flash: frames.map(whiten) };
  }

  return { get: (type) => cache[type] || (cache[type] = build(type)) };
})();

// Coconuts thrown by Flingers. They fly in an arc and land where you were heading;
// keep moving and they miss.
class EnemyShots {
  constructor() {
    this.list = [];
  }

  spawn(x, y, tx, ty, t, damage) {
    const dist = Math.hypot(tx - x, ty - y);
    this.list.push({
      x0: x, y0: y, tx, ty, x, y, prevX: x, prevY: y, z: 0,
      time: 0, duration: Math.max(0.35, dist / t.throwSpeed),
      damage, splash: t.throwSplash, spin: Math.random() * TAU,
    });
  }

  clear() {
    this.list.length = 0;
  }

  // onLand(shot) is called when a coconut hits the ground (or a tree/wall on the way).
  update(dt, map, onLand) {
    let w = 0;
    for (let i = 0; i < this.list.length; i++) {
      const s = this.list[i];
      s.prevX = s.x;
      s.prevY = s.y;
      s.time += dt;
      s.spin += dt * 10;
      const k = Math.min(1, s.time / s.duration);
      s.x = s.x0 + (s.tx - s.x0) * k;
      s.y = s.y0 + (s.ty - s.y0) * k;
      s.z = Math.sin(Math.PI * k) * Math.min(90, 30 + s.duration * 60);
      // Low enough to clip a tree trunk or rock?
      const blocked = s.z < 20 && k > 0.15 && map.hitsSolid(s.x, s.y, 6, true);
      if (k >= 1 || blocked) {
        if (blocked) {
          s.tx = s.x;
          s.ty = s.y;
        }
        onLand(s);
        continue;
      }
      this.list[w++] = s;
    }
    this.list.length = w;
  }

  draw(ctx, view, alpha) {
    for (const s of this.list) {
      const x = s.prevX + (s.x - s.prevX) * alpha;
      const y = s.prevY + (s.y - s.prevY) * alpha;
      if (!visible(view, x, y - s.z, 120)) continue;
      // Landing marker that tightens as the coconut comes down.
      const k = Math.min(1, s.time / s.duration);
      ctx.strokeStyle = `rgba(239, 91, 75, ${0.3 + 0.5 * k})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.tx, s.ty, s.splash * (1.6 - 0.6 * k), 0, TAU);
      ctx.stroke();
      // Shadow on the ground, coconut up in the air.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.ellipse(x, y, 7, 4, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#7a5230';
      ctx.strokeStyle = '#3b2612';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y - s.z, 7, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3b2612';
      ctx.beginPath();
      ctx.arc(x + Math.cos(s.spin) * 3, y - s.z + Math.sin(s.spin) * 3, 1.4, 0, TAU);
      ctx.fill();
    }
  }
}

class MonkeyManager {
  constructor(map) {
    this.map = map;
    this.flow = new FlowField(map);
    this.active = [];
    this.pool = [];
    this.kills = 0;
    this.boss = null;          // the living boss, if any

    // Hooks the game fills in.
    this.onDeath = null;       // (monkey)
    this.onWallHit = null;     // (wall, damage, monkey)
    this.onThrow = null;       // (monkey) a Flinger lets go of a coconut
    this.onSlam = null;        // (monkey) the boss's ground slam lands
    this.onSummon = null;      // (monkey) the boss calls for backup
    this.onDash = null;        // (monkey) a Leaper starts its dash

    // Crowd grid, rebuilt every update as linked lists in typed arrays.
    this.cellSize = 64;
    this.cols = Math.ceil(map.width / this.cellSize);
    this.rows = Math.ceil(map.height / this.cellSize);
    this.heads = new Int32Array(this.cols * this.rows).fill(-1);
    this.next = new Int32Array(CONFIG.monkeys.maxAlive + 16);
  }

  get count() {
    return this.active.length;
  }

  get full() {
    return this.active.length >= CONFIG.monkeys.maxAlive;
  }

  // scale = { hp, speed, damage } multipliers from the current wave.
  // force = spawn even if the horde is at its cap (used for the boss).
  spawn(typeName, x, y, scale, force = false) {
    if (this.full && !force) return null;
    const t = CONFIG.monkeys[typeName];
    const m = this.pool.pop() || {};
    m.type = typeName;
    m.t = t;
    m.x = m.prevX = x;
    m.y = m.prevY = y;
    m.vx = m.vy = 0;
    m.r = t.radius;
    m.mass = t.radius * t.radius;
    m.maxHp = m.hp = t.hp * scale.hp;
    m.speed = t.speed * scale.speed * (t.isBoss ? 1 : 0.9 + Math.random() * 0.2);
    m.damage = t.damage * scale.damage;
    m.scale = scale;
    m.attackCd = Math.random() * 0.4;
    m.lunge = 0;
    m.hitFlash = 0;
    m.face = 0;
    m.anim = Math.random() * 4;
    m.los = false;
    m.losTimer = Math.random() * 0.3;
    m.alive = true;
    // Behavior state.
    m.state = '';              // '', 'windup', 'crouch', 'dash', 'recover', 'slam'
    m.stateTimer = 0;
    m.skillCd = 1 + Math.random() * 1.5;   // throw / leap / slam cooldown
    m.summonCd = t.summonCooldown || 0;
    m.summons = 0;
    m.strafe = Math.random() < 0.5 ? -1 : 1;
    m.targetX = m.targetY = 0;
    if (t.isBoss) this.boss = m;
    this.active.push(m);
    return m;
  }

  kill(m) {
    if (!m.alive) return;
    m.alive = false;
    this.kills++;
    if (m === this.boss) this.boss = null;
    if (this.onDeath) this.onDeath(m);
  }

  killAll() {
    for (const m of this.active) this.kill(m);
  }

  // Hurt a monkey and shove it along (dirX, dirY). Big monkeys barely budge.
  // Returns true if it died.
  damage(m, amount, dirX, dirY, knockback) {
    if (!m.alive) return false;
    m.hp -= amount;
    m.hitFlash = 0.1;
    const push = knockback * Math.min(1, 169 / m.mass);
    m.vx += dirX * push;
    m.vy += dirY * push;
    if (m.hp <= 0) {
      this.kill(m);
      return true;
    }
    return false;
  }

  // Calls fn(monkey, distance) for every living monkey touching the circle (x, y, r).
  forEachInRadius(x, y, r, fn) {
    const { heads, next, cols, rows, cellSize, active } = this;
    const reach = r + 50;   // allow for the largest monkey radius
    const c0 = Math.max(0, Math.floor((x - reach) / cellSize));
    const c1 = Math.min(cols - 1, Math.floor((x + reach) / cellSize));
    const r0 = Math.max(0, Math.floor((y - reach) / cellSize));
    const r1 = Math.min(rows - 1, Math.floor((y + reach) / cellSize));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        for (let j = heads[row * cols + col]; j !== -1; j = next[j]) {
          const m = active[j];
          if (!m || !m.alive) continue;
          const d = Math.hypot(m.x - x, m.y - y);
          if (d < r + m.r) fn(m, d);
        }
      }
    }
  }

  // Calls fn(monkey) for living monkeys in the crowd-grid cells around (x, y).
  // Uses the grid built during the last update, so call it after update().
  forEachNear(x, y, fn) {
    const { heads, next, cols, rows, cellSize, active } = this;
    const col = (x / cellSize) | 0;
    const row = (y / cellSize) | 0;
    for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r++) {
      for (let c = Math.max(0, col - 1); c <= Math.min(cols - 1, col + 1); c++) {
        for (let j = heads[r * cols + c]; j !== -1; j = next[j]) {
          const m = active[j];
          if (m && m.alive) fn(m);
        }
      }
    }
  }

  update(dt, player) {
    this._removeDead();
    const flow = this.flow;
    flow.update(player.x, player.y);

    const cfg = CONFIG.monkeys;
    const direct = CONFIG.flowField.directRange;
    const ease = 1 - Math.exp(-8 * dt);
    const turn = Math.min(1, 12 * dt);
    const list = this.active;

    // --- Steering, attacking and moving ---
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const t = m.t;
      m.prevX = m.x;
      m.prevY = m.y;
      m.attackCd -= dt;
      m.lunge -= dt;
      m.hitFlash -= dt;
      m.skillCd -= dt;

      const dx = player.x - m.x;
      const dy = player.y - m.y;
      const d = Math.hypot(dx, dy) || 0.0001;

      // Every so often, check if there's a straight path to the player.
      m.losTimer -= dt;
      if (m.losTimer <= 0) {
        m.losTimer = 0.2 + Math.random() * 0.1;
        m.los = d < cfg.losRange && flow.clearLine(m.x, m.y, player.x, player.y);
      }

      // Default: head for the player, around obstacles.
      let dirX = dx / d;
      let dirY = dy / d;
      if (d > direct && !m.los && !t.ignoresTerrain) {
        const k = flow.dir[flow.cellAt(m.x, m.y)];
        if (k >= 0) {
          dirX = FLOW_VX[k];
          dirY = FLOW_VY[k];
        }
      }
      let speed = m.speed;
      let faceTarget = d < 260 ? Math.atan2(dy, dx) : null;

      // --- Type-specific behavior ---
      if (t.behavior === 'ranged') {
        if (m.state === 'windup') {
          speed = 0;
          m.stateTimer -= dt;
          if (m.stateTimer <= 0) {
            m.state = '';
            m.skillCd = t.throwCooldown;
            m.lunge = 0.2;
            if (this.onThrow) this.onThrow(m);
          }
        } else if (m.los && d < t.throwRange) {
          if (m.skillCd <= 0) {
            m.state = 'windup';
            m.stateTimer = t.windup;
            speed = 0;
          } else if (d < t.keepAway) {
            dirX = -dx / d;                 // back away
            dirY = -dy / d;
            speed *= 0.8;
          } else {
            if (Math.random() < dt * 0.4) m.strafe = -m.strafe;
            dirX = (-dy / d) * m.strafe;     // circle around you
            dirY = (dx / d) * m.strafe;
            speed *= 0.5;
          }
          faceTarget = Math.atan2(dy, dx);
        }
      } else if (t.behavior === 'leap') {
        if (m.state === 'crouch') {
          speed = 0;
          m.stateTimer -= dt;
          faceTarget = Math.atan2(m.targetY - m.y, m.targetX - m.x);
          if (m.stateTimer <= 0) {
            m.state = 'dash';
            m.stateTimer = t.dashTime;
            const a = Math.atan2(m.targetY - m.y, m.targetX - m.x);
            m.vx = Math.cos(a) * t.dashSpeed;
            m.vy = Math.sin(a) * t.dashSpeed;
            if (this.onDash) this.onDash(m);
          }
        } else if (m.state === 'dash') {
          m.stateTimer -= dt;
          if (m.stateTimer <= 0) {
            m.state = 'recover';
            m.stateTimer = t.recoverTime;
          }
        } else if (m.state === 'recover') {
          m.stateTimer -= dt;
          speed *= 0.35;
          if (m.stateTimer <= 0) m.state = '';
        } else if (m.los && d < t.leapRange && d > 50 && m.skillCd <= 0) {
          m.state = 'crouch';
          m.stateTimer = t.crouchTime;
          m.skillCd = t.leapCooldown;
          // Aim where you're heading, a little.
          m.targetX = player.x + player.vx * 0.2;
          m.targetY = player.y + player.vy * 0.2;
          speed = 0;
        }
      } else if (t.behavior === 'boss') {
        m.summonCd -= dt;
        if (m.state === 'slam') {
          speed = 0;
          m.stateTimer -= dt;
          if (m.stateTimer <= 0) {
            m.state = '';
            m.skillCd = t.slamCooldown;
            m.lunge = 0.3;
            if (this.onSlam) this.onSlam(m);
          }
        } else if (d < t.slamTrigger && m.skillCd <= 0) {
          m.state = 'slam';
          m.stateTimer = t.slamWindup;
          speed = 0;
        }
        if (m.summonCd <= 0 && m.state !== 'slam' && m.summons < t.maxSummons) {
          m.summonCd = t.summonCooldown;
          m.summons++;
          if (this.onSummon) this.onSummon(m);
        }
      }

      // Close enough to hit?
      const inReach = d < m.r + player.r + t.reach;
      if (inReach && m.attackCd <= 0 && m.state !== 'slam' && player.hurt(m.damage, m.x, m.y, t.playerKnock || 1)) {
        m.attackCd = t.attackCooldown;
        m.lunge = 0.18;
      }

      if (m.state !== 'dash') {
        if (inReach) speed = Math.min(speed, m.speed * 0.15);
        m.vx += (dirX * speed - m.vx) * ease;
        m.vy += (dirY * speed - m.vy) * ease;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      // Turn to face the player when near, otherwise the way it's running.
      const want = faceTarget !== null ? faceTarget : Math.atan2(m.vy, m.vx);
      let diff = want - m.face;
      diff -= Math.round(diff / TAU) * TAU;
      m.face += diff * turn;
      m.anim += Math.hypot(m.vx, m.vy) * dt * (0.07 * 13) / m.r;
    }

    this._separate(cfg.separation);

    // --- Keep out of trees, rocks, barricades, the player, and the map edge ---
    const W = this.map.width;
    const H = this.map.height;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const wall = this.map.resolveCircle(m, m.r, !!m.t.ignoresTerrain);
      // Bumped into a barricade: smash it.
      if (wall && m.attackCd <= 0 && this.onWallHit) {
        m.attackCd = m.t.attackCooldown;
        m.lunge = 0.18;
        m.face = Math.atan2(wall.y - m.y, wall.x - m.x);
        this.onWallHit(wall, m.damage, m);
      }
      const dx = m.x - player.x;
      const dy = m.y - player.y;
      const min = m.r + player.r;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min) {
        const d = Math.sqrt(d2) || 0.0001;
        if (m.t.pushesPlayer && !player.dead) {
          // Too big to push: shove the player out of the way instead.
          player.x = m.x - (dx / d) * min;
          player.y = m.y - (dy / d) * min;
        } else {
          m.x = player.x + (dx / d) * min;
          m.y = player.y + (dy / d) * min;
        }
      }
      if (m.x < m.r) m.x = m.r;
      else if (m.x > W - m.r) m.x = W - m.r;
      if (m.y < m.r) m.y = m.r;
      else if (m.y > H - m.r) m.y = H - m.r;
    }
  }

  _removeDead() {
    const list = this.active;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m.alive) list[w++] = m;
      else this.pool.push(m);
    }
    list.length = w;
  }

  // Push overlapping monkeys apart so the horde spreads out and surrounds you.
  // Heavier monkeys move less.
  _separate(strength) {
    const list = this.active;
    const { heads, next, cols, rows, cellSize } = this;
    heads.fill(-1);
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const col = Math.max(0, Math.min(cols - 1, (m.x / cellSize) | 0));
      const row = Math.max(0, Math.min(rows - 1, (m.y / cellSize) | 0));
      const c = row * cols + col;
      m._col = col;
      m._row = row;
      next[i] = heads[c];
      heads[c] = i;
    }
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      for (let row = Math.max(0, m._row - 1); row <= Math.min(rows - 1, m._row + 1); row++) {
        for (let col = Math.max(0, m._col - 1); col <= Math.min(cols - 1, m._col + 1); col++) {
          for (let j = heads[row * cols + col]; j !== -1; j = next[j]) {
            if (j <= i) continue;
            const o = list[j];
            const dx = o.x - m.x;
            const dy = o.y - m.y;
            const min = m.r + o.r;
            const d2 = dx * dx + dy * dy;
            if (d2 >= min * min) continue;
            if (d2 < 0.0001) {
              o.x += Math.random() - 0.5;
              o.y += Math.random() - 0.5;
              continue;
            }
            const d = Math.sqrt(d2);
            const push = ((min - d) * strength) / d;
            const share = o.mass / (m.mass + o.mass);   // how much m moves
            m.x -= dx * push * share;
            m.y -= dy * push * share;
            o.x += dx * push * (1 - share);
            o.y += dy * push * (1 - share);
          }
        }
      }
    }
  }

  // Warnings drawn on the ground: the boss's slam circle and Leaper dash lines.
  drawTelegraphs(ctx, view) {
    for (const m of this.active) {
      if (!m.alive || !m.state) continue;
      if (m.state === 'slam') {
        const t = m.t;
        const k = 1 - m.stateTimer / t.slamWindup;
        ctx.fillStyle = `rgba(214, 58, 58, ${0.12 + 0.18 * k})`;
        ctx.strokeStyle = 'rgba(239, 91, 75, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(m.x, m.y, t.slamRadius, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(239, 91, 75, 0.35)';
        ctx.beginPath();
        ctx.arc(m.x, m.y, t.slamRadius * k, 0, TAU);
        ctx.fill();
      } else if (m.state === 'crouch' && visible(view, m.x, m.y, 300)) {
        ctx.strokeStyle = 'rgba(239, 91, 75, 0.7)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        const a = Math.atan2(m.targetY - m.y, m.targetX - m.x);
        const len = m.t.dashSpeed * m.t.dashTime;
        ctx.lineTo(m.x + Math.cos(a) * len, m.y + Math.sin(a) * len);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  // base = { dpr, ox, oy }: the world-to-screen offset, so each monkey can be
  // drawn with one setTransform instead of save/translate/rotate/restore.
  draw(ctx, view, alpha, base) {
    const list = this.active;
    const lerp = (a, b) => a + (b - a) * alpha;

    // All shadows in one path.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const x = lerp(m.prevX, m.x) + 2;
      const y = lerp(m.prevY, m.y) + 4;
      if (!visible(view, x, y, m.r * 2.4)) continue;
      ctx.moveTo(x + m.r * 1.05, y);
      ctx.ellipse(x, y, m.r * 1.05, m.r * 0.85, 0, 0, TAU);
    }
    ctx.fill();

    const d = base.dpr;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const x = lerp(m.prevX, m.x);
      const y = lerp(m.prevY, m.y);
      if (!visible(view, x, y, m.r * 2.4)) continue;
      const sprite = MonkeySprites.get(m.type);
      const winding = m.state === 'windup' || m.state === 'slam';
      const frame = m.lunge > 0 || winding ? 4 : Math.floor(m.anim) & 3;
      // Flash white when hit, and blink while winding up a big move.
      const flash = m.hitFlash > 0 || (m.state === 'slam' && Math.floor(m.stateTimer * 10) % 2 === 0);
      const img = flash ? sprite.flash[frame] : sprite.frames[frame];
      // Squash while crouching, stretch while dashing.
      const k = m.state === 'crouch' ? 0.85 : m.state === 'dash' ? 1.15 : m.state === 'slam' ? 1 + 0.08 * Math.sin(m.stateTimer * 30) : 1;
      const c = Math.cos(m.face) * k;
      const s = Math.sin(m.face) * k;
      ctx.setTransform(d * c, d * s, -d * s, d * c, d * (base.ox + x), d * (base.oy + y));
      ctx.drawImage(img, -sprite.size / 2, -sprite.size / 2, sprite.size, sprite.size);
    }
    ctx.setTransform(d, 0, 0, d, d * base.ox, d * base.oy);
  }
}
