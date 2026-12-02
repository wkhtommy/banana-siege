// Sound effects, made on the fly with the Web Audio API (no audio files needed).
// Sound.play('name') plays one; a short minimum gap per sound keeps a 500-monkey
// fight from turning into noise.
const Sound = (() => {
  let ac = null;
  let master = null;
  let noiseBuffer = null;
  let volume = 0.7;
  const lastPlayed = {};

  // Minimum seconds between two plays of the same sound.
  const GAP = {
    hit: 0.04, monkeyDie: 0.05, banana: 0.03, wallHit: 0.08, blaster: 0.05,
    throw: 0.15, coconutLand: 0.1, hurt: 0.1, explosion: 0.06, dash: 0.12,
  };

  // Create the audio engine. Browsers only allow this after a click or key press.
  function unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = volume;
      const limiter = ac.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.ratio.value = 8;
      master.connect(limiter);
      limiter.connect(ac.destination);
      noiseBuffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
    return true;
  }

  function setVolume(v) {
    volume = v;
    if (master) master.gain.value = v;
  }

  // A pitched beep that can slide from `freq` to `to`.
  function tone({ freq, to, dur, type = 'sine', vol = 0.3, attack = 0.005, delay = 0 }) {
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // Filtered noise: whooshes, thuds, explosions.
  function noise({ dur, freq = 1000, to, filter = 'lowpass', q = 1, vol = 0.3, attack = 0.003, delay = 0 }) {
    const t0 = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer;
    const f = ac.createBiquadFilter();
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.02);
  }

  const rnd = (a, b) => a + Math.random() * (b - a);

  const SOUNDS = {
    // Weapons
    slingshot() {
      tone({ freq: 520, to: 160, dur: 0.12, type: 'triangle', vol: 0.22 });
      noise({ dur: 0.05, freq: 3000, filter: 'highpass', vol: 0.08 });
    },
    blaster() {
      tone({ freq: rnd(850, 950), to: 280, dur: 0.07, type: 'square', vol: 0.07 });
    },
    spreader() {
      noise({ dur: 0.2, freq: 1600, to: 200, vol: 0.4 });
      tone({ freq: 170, to: 55, dur: 0.16, vol: 0.35 });
    },
    coconut() {
      tone({ freq: 150, to: 70, dur: 0.22, vol: 0.4 });
      noise({ dur: 0.1, freq: 700, vol: 0.15 });
    },
    reload() {
      tone({ freq: 420, dur: 0.04, type: 'square', vol: 0.05 });
      tone({ freq: 620, dur: 0.05, type: 'square', vol: 0.05, delay: 0.09 });
    },
    empty() {
      tone({ freq: 180, dur: 0.05, type: 'square', vol: 0.05 });
    },
    explosion() {
      noise({ dur: 0.6, freq: 1000, to: 70, vol: 0.6 });
      tone({ freq: 95, to: 35, dur: 0.5, vol: 0.5 });
    },

    // Monkeys
    hit() {
      tone({ freq: rnd(280, 360), to: 120, dur: 0.06, type: 'triangle', vol: 0.12 });
    },
    monkeyDie() {
      // A quick "ook-ook".
      const f = rnd(650, 950);
      tone({ freq: f, to: f * 1.5, dur: 0.07, type: 'square', vol: 0.05 });
      tone({ freq: f * 1.3, to: f * 0.7, dur: 0.11, type: 'square', vol: 0.05, delay: 0.07 });
    },
    bruteDie() {
      tone({ freq: 220, to: 90, dur: 0.3, type: 'sawtooth', vol: 0.12 });
      noise({ dur: 0.2, freq: 400, vol: 0.2 });
    },
    throw() {
      noise({ dur: 0.18, freq: 2200, to: 600, filter: 'bandpass', q: 2, vol: 0.12 });
    },
    coconutLand() {
      tone({ freq: 210, to: 80, dur: 0.14, type: 'triangle', vol: 0.2 });
    },
    dash() {
      noise({ dur: 0.22, freq: 900, to: 3500, filter: 'bandpass', q: 3, vol: 0.12 });
    },
    bossRoar() {
      tone({ freq: 130, to: 55, dur: 1.1, type: 'sawtooth', vol: 0.22, attack: 0.08 });
      tone({ freq: 98, to: 45, dur: 1.0, type: 'square', vol: 0.12, attack: 0.08 });
      noise({ dur: 1.0, freq: 600, to: 150, vol: 0.25, attack: 0.08 });
    },
    slam() {
      noise({ dur: 0.8, freq: 600, to: 50, vol: 0.7 });
      tone({ freq: 70, to: 28, dur: 0.7, vol: 0.6 });
    },
    summon() {
      tone({ freq: 300, to: 600, dur: 0.25, type: 'sawtooth', vol: 0.1 });
      tone({ freq: 320, to: 650, dur: 0.25, type: 'sawtooth', vol: 0.1, delay: 0.2 });
    },

    // Player
    hurt() {
      tone({ freq: 230, to: 90, dur: 0.25, type: 'sawtooth', vol: 0.16 });
      noise({ dur: 0.12, freq: 900, vol: 0.15 });
    },
    banana(pitch = 1) {
      tone({ freq: 880 * pitch, to: 1320 * pitch, dur: 0.08, vol: 0.11 });
    },

    // Barricades
    place() {
      tone({ freq: 160, to: 110, dur: 0.1, type: 'triangle', vol: 0.3 });
      noise({ dur: 0.08, freq: 1200, filter: 'bandpass', vol: 0.2 });
    },
    wallHit() {
      tone({ freq: rnd(170, 220), to: 120, dur: 0.07, type: 'triangle', vol: 0.15 });
      noise({ dur: 0.05, freq: 1400, filter: 'bandpass', q: 2, vol: 0.1 });
    },
    wallBreak() {
      noise({ dur: 0.35, freq: 1800, to: 200, vol: 0.45 });
      tone({ freq: 140, to: 60, dur: 0.3, type: 'triangle', vol: 0.3 });
    },

    // Waves and menus
    waveStart() {
      for (let i = 0; i < 3; i++) {
        tone({ freq: 110, to: 45, dur: 0.22, vol: 0.45, delay: i * 0.17 });
        noise({ dur: 0.08, freq: 500, vol: 0.2, delay: i * 0.17 });
      }
    },
    waveClear() {
      [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.22, type: 'triangle', vol: 0.18, delay: i * 0.09 }));
    },
    bossDefeated() {
      [392, 523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.2, delay: i * 0.1 }));
    },
    buy() {
      tone({ freq: 1046, dur: 0.08, vol: 0.15 });
      tone({ freq: 1568, dur: 0.16, vol: 0.15, delay: 0.07 });
    },
    deny() {
      tone({ freq: 150, dur: 0.14, type: 'square', vol: 0.08 });
    },
    click() {
      tone({ freq: 700, dur: 0.03, type: 'triangle', vol: 0.1 });
    },
    gameOver() {
      [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, to: f * 0.97, dur: 0.35, type: 'sawtooth', vol: 0.12, delay: i * 0.22 }));
    },
  };

  function play(name, arg) {
    if (!ac || volume <= 0 || ac.state !== 'running') return;
    const now = ac.currentTime;
    const gap = GAP[name] || 0.02;
    if (lastPlayed[name] !== undefined && now - lastPlayed[name] < gap) return;
    lastPlayed[name] = now;
    SOUNDS[name](arg);
  }

  return { play, unlock, setVolume, state: () => (ac ? ac.state : 'not started') };
})();
