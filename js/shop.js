// Upgrades (what you've bought) and the shop screen you buy them from.

class Upgrades {
  constructor() {
    this.player = { health: 0, speed: 0, stamina: 0, magnet: 0 };
    this.weapons = {};
    for (const key of Object.keys(CONFIG.weapons)) this.weapons[key] = { damage: 0, fireRate: 0, magazine: 0 };
    this._cache = {};
  }

  // A weapon's stats with its upgrades applied.
  weaponStats(key) {
    if (this._cache[key]) return this._cache[key];
    const base = CONFIG.weapons[key];
    const lv = this.weapons[key];
    const u = CONFIG.shop.weaponUpgrades;
    const s = { ...base, key };
    s.damage = base.damage * (1 + u.damage.per * lv.damage);
    if (base.splashDamage) s.splashDamage = base.splashDamage * (1 + u.damage.per * lv.damage);
    s.fireRate = base.fireRate * (1 + u.fireRate.per * lv.fireRate);
    s.magazine = Math.round(base.magazine * (1 + u.magazine.per * lv.magazine));
    return (this._cache[key] = s);
  }

  // Price of the next level, or null if maxed out.
  weaponPrice(key, stat) {
    const lv = this.weapons[key][stat];
    if (lv >= CONFIG.shop.maxLevel) return null;
    const c = CONFIG.shop;
    return Math.round(c.weaponUpgrades[stat].base * c.weaponPriceScale[key] * c.priceGrowth ** lv);
  }

  playerPrice(stat) {
    const lv = this.player[stat];
    if (lv >= CONFIG.shop.maxLevel) return null;
    return Math.round(CONFIG.shop.playerUpgrades[stat].base * CONFIG.shop.priceGrowth ** lv);
  }

  buyWeapon(key, stat) {
    this.weapons[key][stat]++;
    delete this._cache[key];
  }

  buyPlayer(stat) {
    this.player[stat]++;
  }

  applyToPlayer(p) {
    const c = CONFIG.player;
    const u = CONFIG.shop.playerUpgrades;
    const lv = this.player;
    const maxHealth = c.maxHealth + u.health.per * lv.health;
    if (maxHealth > p.maxHealth) p.health += maxHealth - p.maxHealth;   // new health comes filled
    p.maxHealth = maxHealth;
    p.speedMul = 1 + u.speed.per * lv.speed;
    const maxStamina = c.maxStamina * (1 + u.stamina.per * lv.stamina);
    if (maxStamina > p.maxStamina) p.stamina += maxStamina - p.maxStamina;
    p.maxStamina = maxStamina;
    p.pickupRadius = c.pickupRadius + u.magnet.per * lv.magnet;
  }
}

// Small banana icon used in prices.
const BANANA_ICON =
  '<svg class="b-icon" viewBox="0 0 24 24" aria-hidden="true">' +
  '<path d="M4 7c1 7 8 12 16 9" fill="none" stroke="#7a5a00" stroke-width="6" stroke-linecap="round"/>' +
  '<path d="M4 7c1 7 8 12 16 9" fill="none" stroke="#ffd83d" stroke-width="3.6" stroke-linecap="round"/></svg>';

class Shop {
  // game: the shared game object (bananaCount, arsenal, upgrades, player, barricades...)
  constructor(game) {
    this.game = game;
    this.el = {
      bananas: document.getElementById('shop-bananas'),
      weapons: document.getElementById('shop-weapons'),
      player: document.getElementById('shop-player'),
      supplies: document.getElementById('shop-supplies'),
      timer: document.getElementById('shop-timer'),
    };
    document.getElementById('shop').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-buy]');
      if (btn && !btn.disabled) this.buy(btn.dataset.buy);
    });
  }

  render() {
    const g = this.game;
    const up = g.upgrades;
    const cash = g.bananaCount;
    this.el.bananas.textContent = cash;
    this.el.timer.textContent = g.waves.wave === 0
      ? 'Wave 1 starts when you close the shop'
      : `Next wave in ${Math.ceil(g.waves.timer)}s (paused while shopping)`;

    const priceBtn = (action, price, label = '') => {
      if (price === null) return '<button class="buy maxed" disabled>MAX</button>';
      const off = price > cash ? 'disabled' : '';
      return `<button class="buy" data-buy="${action}" ${off}>${label}${price} ${BANANA_ICON}</button>`;
    };
    const pips = (lv) => '<span class="pips">' + '●'.repeat(lv) + '○'.repeat(CONFIG.shop.maxLevel - lv) + '</span>';

    // --- Weapons ---
    let html = '';
    for (const key of Object.keys(CONFIG.weapons)) {
      const base = CONFIG.weapons[key];
      const owned = g.arsenal.owned.has(key);
      const s = up.weaponStats(key);
      const equipped = g.arsenal.current === key;
      const dmg = s.splashDamage ? `${Math.round(s.damage)} + ${Math.round(s.splashDamage)} blast` : `${Math.round(s.damage)}${s.pellets > 1 ? ' × ' + s.pellets : ''}`;
      html += `<div class="card ${owned ? 'owned' : 'locked'}">
        <div class="card-head"><span class="slot">${base.slot}</span><b>${base.name}</b>${equipped ? '<span class="tag">Equipped</span>' : ''}</div>
        <div class="card-desc">${base.desc}</div>
        <div class="card-stats">${dmg} dmg &middot; ${s.fireRate.toFixed(1)}/s &middot; ${s.magazine} ammo</div>`;
      if (owned) {
        for (const stat of Object.keys(CONFIG.shop.weaponUpgrades)) {
          const lv = up.weapons[key][stat];
          html += `<div class="row"><span>${CONFIG.shop.weaponUpgrades[stat].label}</span>${pips(lv)}${priceBtn(`wup:${key}:${stat}`, up.weaponPrice(key, stat))}</div>`;
        }
      } else {
        html += `<div class="row">${priceBtn(`weapon:${key}`, base.price, 'Buy · ')}</div>`;
      }
      html += '</div>';
    }
    this.el.weapons.innerHTML = html;

    // --- Survivor upgrades ---
    html = '<div class="card owned">';
    for (const stat of Object.keys(CONFIG.shop.playerUpgrades)) {
      const lv = up.player[stat];
      html += `<div class="row"><span>${CONFIG.shop.playerUpgrades[stat].label}</span>${pips(lv)}${priceBtn(`pup:${stat}`, up.playerPrice(stat))}</div>`;
    }
    this.el.player.innerHTML = html + '</div>';

    // --- Supplies ---
    const c = CONFIG.shop;
    const p = g.player;
    const healFull = p.health >= p.maxHealth;
    const wallRoom = CONFIG.barricades.maxPlaced - g.barricades.list.length - g.barricadeStock;
    html = `<div class="card owned">
      <div class="row"><span>Heal +${c.healAmount} <small>(${Math.ceil(p.health)}/${p.maxHealth})</small></span>
        ${healFull ? '<button class="buy maxed" disabled>FULL</button>' : priceBtn('heal', c.healPrice)}</div>
      <div class="row"><span>Barricade <small>(you have ${g.barricadeStock})</small></span>
        ${wallRoom > 0 ? priceBtn('barricade', c.barricadePrice) : '<button class="buy maxed" disabled>LIMIT</button>'}</div>
      <div class="card-desc">Press <kbd>F</kbd> to place barricades. Monkeys have to smash through them.</div>
    </div>`;
    this.el.supplies.innerHTML = html;
  }

  buy(action) {
    const g = this.game;
    const up = g.upgrades;
    const [kind, a, b] = action.split(':');
    let price = null;
    if (kind === 'weapon') price = g.arsenal.owned.has(a) ? null : CONFIG.weapons[a].price;
    else if (kind === 'wup') price = g.arsenal.owned.has(a) ? up.weaponPrice(a, b) : null;
    else if (kind === 'pup') price = up.playerPrice(a);
    else if (kind === 'heal') price = g.player.health < g.player.maxHealth ? CONFIG.shop.healPrice : null;
    else if (kind === 'barricade') {
      const room = CONFIG.barricades.maxPlaced - g.barricades.list.length - g.barricadeStock;
      price = room > 0 ? CONFIG.shop.barricadePrice : null;
    }
    if (price === null || price > g.bananaCount) {
      Sound.play('deny');
      return;
    }

    g.bananaCount -= price;
    Sound.play('buy');
    if (kind === 'weapon') {
      g.arsenal.give(a);
      g.arsenal.select(a);
    } else if (kind === 'wup') {
      up.buyWeapon(a, b);
      if (b === 'magazine') g.arsenal.refill(a);
    } else if (kind === 'pup') {
      up.buyPlayer(a);
      up.applyToPlayer(g.player);
    } else if (kind === 'heal') {
      g.player.health = Math.min(g.player.maxHealth, g.player.health + CONFIG.shop.healAmount);
    } else if (kind === 'barricade') {
      g.barricadeStock++;
    }
    this.render();
  }
}
