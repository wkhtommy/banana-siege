// Wave spawner: breaks between waves, then monkeys pour in from the jungle edge.
class WaveDirector {
  constructor(map) {
    this.map = map;
    this.wave = 0;
    this.state = 'break';                 // 'break' | 'active'
    this.timer = CONFIG.waves.firstBreak;
    this.toSpawn = 0;
    this.spawnTimer = 0;
    this.bossTimer = -1;                  // counts down to the boss entrance (-1 = none due)
    this.onWaveStart = null;              // optional callbacks set by the game
    this.onWaveClear = null;
    this.onBossSpawn = null;

    // 8 entry points just inside the map edge: corners and midpoints.
    const W = map.width;
    const H = map.height;
    const inset = 45;
    this.spawnPoints = [
      [inset, inset], [W / 2, inset], [W - inset, inset],
      [inset, H / 2], [W - inset, H / 2],
      [inset, H - inset], [W / 2, H - inset], [W - inset, H - inset],
    ];
  }

  static isBossWave(w) {
    return w > 0 && w % CONFIG.waves.bossEvery === 0 && !!CONFIG.monkeys.boss;
  }

  // How many regular monkeys wave w has in total.
  static countFor(w) {
    const c = CONFIG.waves;
    const n = w - 1;
    const count = Math.floor(c.countBase + c.countLinear * n + c.countQuad * n * n);
    return WaveDirector.isBossWave(w) ? Math.floor(count * c.bossWaveCount) : count;
  }

  // Stat multipliers for wave w.
  static scaleFor(w) {
    const c = CONFIG.waves;
    const n = w - 1;
    return {
      hp: 1 + c.hpGrowth * n,
      speed: Math.min(c.speedMaxMult, 1 + c.speedGrowth * n),
      damage: 1 + c.damageGrowth * n,
    };
  }

  // Fraction of wave w made up of each special monkey type.
  static mixFor(w) {
    const out = [];
    for (const m of CONFIG.waves.mix) {
      if (w < m.from) continue;
      out.push({ type: m.type, share: Math.min(m.max, m.share + m.growth * (w - m.from)) });
    }
    return out;
  }

  static pickType(w) {
    let roll = Math.random();
    for (const m of WaveDirector.mixFor(w)) {
      if (roll < m.share) return m.type;
      roll -= m.share;
    }
    return 'scamp';
  }

  remaining(monkeys) {
    return this.toSpawn + monkeys.count + (this.bossTimer >= 0 ? 1 : 0);
  }

  skipBreak() {
    if (this.state === 'break') this.timer = 0;
  }

  update(dt, monkeys, player) {
    if (this.state === 'break') {
      this.timer -= dt;
      if (this.timer <= 0) this._startNext();
      return;
    }

    const scale = WaveDirector.scaleFor(this.wave);

    // The boss makes an entrance shortly after the wave starts.
    if (this.bossTimer >= 0) {
      this.bossTimer -= dt;
      if (this.bossTimer < 0) {
        const [sx, sy] = this._pickSpawnPoint(player);
        const boss = monkeys.spawn('boss', sx, sy, scale, true);
        if (this.onBossSpawn) this.onBossSpawn(boss);
      }
    }

    // Spawn in bursts at one entry point at a time.
    this.spawnTimer -= dt;
    if (this.toSpawn > 0 && this.spawnTimer <= 0 && !monkeys.full) {
      const c = CONFIG.waves;
      this.spawnTimer = Math.max(c.spawnIntervalMin, c.spawnIntervalStart - c.spawnIntervalStep * (this.wave - 1));
      const group = Math.min(this.toSpawn, c.groupBase + Math.floor(this.wave / c.groupEvery));
      const [sx, sy] = this._pickSpawnPoint(player);
      for (let i = 0; i < group && !monkeys.full; i++) {
        const a = Math.random() * TAU;
        const d = Math.random() * 50;
        const x = Math.max(15, Math.min(this.map.width - 15, sx + Math.cos(a) * d));
        const y = Math.max(15, Math.min(this.map.height - 15, sy + Math.sin(a) * d));
        monkeys.spawn(WaveDirector.pickType(this.wave), x, y, scale);
        this.toSpawn--;
      }
    }

    if (this.toSpawn === 0 && this.bossTimer < 0 && monkeys.count === 0) {
      this.state = 'break';
      this.timer = CONFIG.waves.breakTime;
      if (this.onWaveClear) this.onWaveClear(this.wave);
    }
  }

  _startNext() {
    this.wave++;
    this.state = 'active';
    this.toSpawn = WaveDirector.countFor(this.wave);
    this.spawnTimer = 0;
    this.bossTimer = WaveDirector.isBossWave(this.wave) ? CONFIG.waves.bossDelay : -1;
    if (this.onWaveStart) this.onWaveStart(this.wave);
  }

  // A random entry point that isn't right next to the player (or the farthest one).
  _pickSpawnPoint(player) {
    const minD = CONFIG.waves.minSpawnDistance;
    const ok = this.spawnPoints.filter(([x, y]) => Math.hypot(x - player.x, y - player.y) >= minD);
    if (ok.length) return ok[Math.floor(Math.random() * ok.length)];
    let best = this.spawnPoints[0];
    let bestD = -1;
    for (const p of this.spawnPoints) {
      const d = Math.hypot(p[0] - player.x, p[1] - player.y);
      if (d > bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }
}
