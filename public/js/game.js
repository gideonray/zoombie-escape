// ============================================================
// ZOOMBIE ESCAPE — Client
// ============================================================

// --- Shared Constants (must match server) ---

const MAP = {
  width: 2000,
  height: 1500,
  safeZone: { x: 0, y: 0, w: 2000, h: 120 },
  spawnArea: { x: 0, y: 1380, w: 2000, h: 120 },
  obstacles: [
    { x: 0, y: 280, w: 650, h: 24 },
    { x: 850, y: 280, w: 500, h: 24 },
    { x: 1550, y: 280, w: 450, h: 24 },
    { x: 200, y: 560, w: 550, h: 24 },
    { x: 950, y: 560, w: 750, h: 24 },
    { x: 0, y: 840, w: 450, h: 24 },
    { x: 650, y: 840, w: 400, h: 24 },
    { x: 1250, y: 840, w: 750, h: 24 },
    { x: 250, y: 1120, w: 550, h: 24 },
    { x: 1050, y: 1120, w: 500, h: 24 },
    { x: 120, y: 150, w: 230, h: 24 },
    { x: 500, y: 150, w: 250, h: 24 },
    { x: 900, y: 150, w: 250, h: 24 },
    { x: 1300, y: 150, w: 250, h: 24 },
    { x: 1700, y: 150, w: 200, h: 24 },
    { x: 200, y: 0, w: 24, h: 150 },
    { x: 620, y: 0, w: 24, h: 150 },
    { x: 1020, y: 0, w: 24, h: 150 },
    { x: 1420, y: 0, w: 24, h: 150 },
    { x: 1800, y: 0, w: 24, h: 150 },
    { x: 1180, y: 174, w: 24, h: 106 },
    { x: 770, y: 420, w: 24, h: 180 },
    { x: 1480, y: 420, w: 24, h: 180 },
    { x: 280, y: 700, w: 24, h: 180 },
    { x: 980, y: 700, w: 24, h: 180 },
    { x: 570, y: 980, w: 24, h: 180 },
    { x: 1370, y: 980, w: 24, h: 180 },
    { x: 380, y: 430, w: 44, h: 44 },
    { x: 1080, y: 430, w: 44, h: 44 },
    { x: 560, y: 710, w: 44, h: 44 },
    { x: 1270, y: 710, w: 44, h: 44 },
    { x: 180, y: 990, w: 44, h: 44 },
    { x: 870, y: 990, w: 44, h: 44 },
  ],
  shelters: [
    { x: 140, y: 380, w: 80, h: 60 },
    { x: 1700, y: 650, w: 80, h: 60 },
    { x: 500, y: 920, w: 80, h: 60 },
    { x: 1550, y: 1200, w: 80, h: 60 },
  ],
};

const WEAPONS = {
  pistol:   { type: 'ranged', name: 'Pistol',  icon: '🔫' },
  shotgun:  { type: 'ranged', name: 'Shotgun', icon: '💥' },
  m14:      { type: 'ranged', name: 'M14',     icon: '🎯' },
  axe:      { type: 'melee',  name: 'Axe',     icon: '🪓' },
  knife:    { type: 'melee',  name: 'Knife',   icon: '🔪' },
  sword:    { type: 'melee',  name: 'Sword',   icon: '⚔️' },
};

const ZOMBIE_COLORS = { 1: '#4a7a4a', 2: '#aa4444', 3: '#5555aa', 4: '#cccc22' };
const ZOMBIE_RADIUS = { 1: 16, 2: 18, 3: 26, 4: 13 };

// --- Sound Engine (Web Audio API) ---

const SFX = (() => {
  let actx = null;

  function ctx() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }

  function noise(duration, volume = 0.3) {
    const a = ctx();
    const len = a.sampleRate * duration;
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * volume;
    return buf;
  }

  function play(fn) {
    try { fn(ctx()); } catch(_) {}
  }

  // Spatial volume: quieter if far from camera center
  function spatialVol(x, y, base = 0.4) {
    if (!gameState || !gameState.players) return base;
    const me = gameState.players[myId];
    if (!me) return base;
    const dx = x - me.x, dy = y - me.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    return Math.max(0.05, base * Math.min(1, 400 / (d + 1)));
  }

  return {
    shoot(weapon, x, y) {
      play(a => {
        const vol = spatialVol(x, y, 0.35);
        const g = a.createGain();
        g.gain.setValueAtTime(vol, a.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.15);
        g.connect(a.destination);

        if (weapon === 'shotgun') {
          // Loud low boom
          const buf = noise(0.12, 0.8);
          const src = a.createBufferSource();
          src.buffer = buf;
          const lp = a.createBiquadFilter();
          lp.type = 'lowpass'; lp.frequency.value = 600;
          src.connect(lp); lp.connect(g);
          src.start(); src.stop(a.currentTime + 0.12);
        } else if (weapon === 'm14') {
          // Sharp crack
          const o = a.createOscillator();
          o.type = 'sawtooth'; o.frequency.value = 220;
          o.connect(g); o.start(); o.stop(a.currentTime + 0.08);
          const buf = noise(0.06, 0.5);
          const src = a.createBufferSource();
          src.buffer = buf; src.connect(g); src.start(); src.stop(a.currentTime + 0.06);
        } else {
          // Pistol pop
          const o = a.createOscillator();
          o.type = 'square'; o.frequency.value = 400;
          o.frequency.exponentialRampToValueAtTime(100, a.currentTime + 0.06);
          o.connect(g); o.start(); o.stop(a.currentTime + 0.07);
        }
      });
    },

    melee(weapon, x, y) {
      play(a => {
        const vol = spatialVol(x, y, 0.3);
        const g = a.createGain();
        g.gain.setValueAtTime(vol, a.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.2);
        g.connect(a.destination);

        if (weapon === 'knife') {
          // Quick swish
          const o = a.createOscillator();
          o.type = 'sine'; o.frequency.value = 800;
          o.frequency.exponentialRampToValueAtTime(200, a.currentTime + 0.1);
          o.connect(g); o.start(); o.stop(a.currentTime + 0.1);
        } else {
          // Heavy swing (axe / sword)
          const buf = noise(0.15, 0.6);
          const src = a.createBufferSource();
          src.buffer = buf;
          const bp = a.createBiquadFilter();
          bp.type = 'bandpass'; bp.frequency.value = weapon === 'axe' ? 300 : 500;
          src.connect(bp); bp.connect(g);
          src.start(); src.stop(a.currentTime + 0.15);
        }
      });
    },

    zombieHit(x, y) {
      play(a => {
        const vol = spatialVol(x, y, 0.2);
        const g = a.createGain();
        g.gain.setValueAtTime(vol, a.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.1);
        g.connect(a.destination);
        const buf = noise(0.08, 0.5);
        const src = a.createBufferSource();
        src.buffer = buf; src.connect(g); src.start(); src.stop(a.currentTime + 0.08);
      });
    },

    zombieKill(x, y, tier) {
      play(a => {
        const vol = spatialVol(x, y, 0.35);
        const g = a.createGain();
        g.gain.setValueAtTime(vol, a.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.35);
        g.connect(a.destination);
        // Descending groan
        const o = a.createOscillator();
        o.type = 'sawtooth';
        const baseFreq = tier === 3 ? 80 : tier === 2 ? 120 : 160;
        o.frequency.setValueAtTime(baseFreq, a.currentTime);
        o.frequency.exponentialRampToValueAtTime(30, a.currentTime + 0.3);
        o.connect(g); o.start(); o.stop(a.currentTime + 0.3);
      });
    },

    playerHurt(x, y) {
      play(a => {
        const vol = spatialVol(x, y, 0.3);
        const g = a.createGain();
        g.gain.setValueAtTime(vol, a.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.2);
        g.connect(a.destination);
        const o = a.createOscillator();
        o.type = 'sine'; o.frequency.value = 300;
        o.frequency.exponentialRampToValueAtTime(100, a.currentTime + 0.15);
        o.connect(g); o.start(); o.stop(a.currentTime + 0.15);
      });
    },

    playerDeath(x, y) {
      play(a => {
        const vol = spatialVol(x, y, 0.45);
        const g = a.createGain();
        g.gain.setValueAtTime(vol, a.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.6);
        g.connect(a.destination);
        // Falling tone
        const o = a.createOscillator();
        o.type = 'square'; o.frequency.value = 440;
        o.frequency.exponentialRampToValueAtTime(50, a.currentTime + 0.5);
        o.connect(g); o.start(); o.stop(a.currentTime + 0.5);
      });
    },

    escape() {
      play(a => {
        const g = a.createGain();
        g.gain.setValueAtTime(0.3, a.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.6);
        g.connect(a.destination);
        // Rising chime
        const o = a.createOscillator();
        o.type = 'sine'; o.frequency.value = 520;
        o.frequency.exponentialRampToValueAtTime(1200, a.currentTime + 0.4);
        o.connect(g); o.start(); o.stop(a.currentTime + 0.5);
        // Harmony
        const o2 = a.createOscillator();
        o2.type = 'sine'; o2.frequency.value = 660;
        o2.frequency.exponentialRampToValueAtTime(1400, a.currentTime + 0.4);
        const g2 = a.createGain();
        g2.gain.setValueAtTime(0.2, a.currentTime);
        g2.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.5);
        g2.connect(a.destination);
        o2.connect(g2); o2.start(); o2.stop(a.currentTime + 0.5);
      });
    },

    pickup(x, y) {
      play(a => {
        const vol = spatialVol(x, y, 0.35);
        const g = a.createGain();
        g.gain.setValueAtTime(vol, a.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.3);
        g.connect(a.destination);
        // Quick ascending bling
        const o = a.createOscillator();
        o.type = 'sine'; o.frequency.value = 600;
        o.frequency.exponentialRampToValueAtTime(1200, a.currentTime + 0.15);
        o.connect(g); o.start(); o.stop(a.currentTime + 0.2);
        // Harmony
        const o2 = a.createOscillator();
        o2.type = 'sine'; o2.frequency.value = 900;
        o2.frequency.exponentialRampToValueAtTime(1500, a.currentTime + 0.15);
        const g2 = a.createGain();
        g2.gain.setValueAtTime(vol * 0.5, a.currentTime);
        g2.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.25);
        g2.connect(a.destination);
        o2.connect(g2); o2.start(); o2.stop(a.currentTime + 0.2);
      });
    },

    gameOver() {
      play(a => {
        const g = a.createGain();
        g.gain.setValueAtTime(0.3, a.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 1.2);
        g.connect(a.destination);
        const o = a.createOscillator();
        o.type = 'sawtooth'; o.frequency.value = 150;
        o.frequency.exponentialRampToValueAtTime(40, a.currentTime + 1.0);
        o.connect(g); o.start(); o.stop(a.currentTime + 1.0);
      });
    },
  };
})();

// --- Background Music (procedural dark ambient) ---

const BGM = (() => {
  let actx = null;
  let playing = false;
  let masterGain = null;
  let nodes = [];

  function start() {
    if (playing) return;
    actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    playing = true;

    masterGain = actx.createGain();
    masterGain.gain.value = 0.25;
    masterGain.connect(actx.destination);

    // Layer 1: Deep drone
    const drone = actx.createOscillator();
    drone.type = 'sawtooth';
    drone.frequency.value = 42;   // low D-ish
    const droneGain = actx.createGain();
    droneGain.gain.value = 0.15;
    const droneLp = actx.createBiquadFilter();
    droneLp.type = 'lowpass';
    droneLp.frequency.value = 120;
    drone.connect(droneLp);
    droneLp.connect(droneGain);
    droneGain.connect(masterGain);
    drone.start();
    nodes.push(drone);

    // Layer 2: Sub-bass pulse
    const sub = actx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 32;
    const subGain = actx.createGain();
    subGain.gain.value = 0.12;
    // LFO to pulse the sub
    const subLfo = actx.createOscillator();
    subLfo.type = 'sine';
    subLfo.frequency.value = 0.5;
    const subLfoGain = actx.createGain();
    subLfoGain.gain.value = 0.08;
    subLfo.connect(subLfoGain);
    subLfoGain.connect(subGain.gain);
    sub.connect(subGain);
    subGain.connect(masterGain);
    sub.start();
    subLfo.start();
    nodes.push(sub, subLfo);

    // Layer 3: Eerie pad — slow detuned chord
    const padNotes = [110, 131, 165];  // Am chord low
    for (const freq of padNotes) {
      const osc = actx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      // Slow detune wobble
      const lfo = actx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.15 + Math.random() * 0.2;
      const lfoG = actx.createGain();
      lfoG.gain.value = 1.5;
      lfo.connect(lfoG);
      lfoG.connect(osc.detune);
      const padGain = actx.createGain();
      padGain.gain.value = 0.04;
      const padFilter = actx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 400;
      osc.connect(padFilter);
      padFilter.connect(padGain);
      padGain.connect(masterGain);
      osc.start();
      lfo.start();
      nodes.push(osc, lfo);
    }

    // Layer 4: Heartbeat-like kick
    scheduleHeartbeat();
  }

  function scheduleHeartbeat() {
    if (!playing || !actx) return;
    const now = actx.currentTime;

    // Thump
    const osc = actx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(60, now);
    osc.frequency.exponentialRampToValueAtTime(20, now + 0.15);
    const g = actx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.25);

    // Second beat (softer, quicker)
    const osc2 = actx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(50, now + 0.3);
    osc2.frequency.exponentialRampToValueAtTime(18, now + 0.4);
    const g2 = actx.createGain();
    g2.gain.setValueAtTime(0.10, now + 0.3);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc2.connect(g2);
    g2.connect(masterGain);
    osc2.start(now + 0.3);
    osc2.stop(now + 0.5);

    // Repeat every 1.8 seconds
    setTimeout(() => scheduleHeartbeat(), 1800);
  }

  function stop() {
    if (!playing) return;
    playing = false;
    for (const n of nodes) { try { n.stop(); } catch(_) {} }
    nodes = [];
    if (masterGain) { masterGain.disconnect(); masterGain = null; }
    if (actx) { actx.close().catch(() => {}); actx = null; }
  }

  return { start, stop };
})();

// --- Lobby Music (epic cinematic intro) ---

const LOBBY_MUSIC = (() => {
  let actx = null;
  let playing = false;
  let masterGain = null;
  let nodes = [];
  let timers = [];

  function start() {
    if (playing) return;
    actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    playing = true;

    masterGain = actx.createGain();
    masterGain.gain.value = 0.30;
    masterGain.connect(actx.destination);

    // === Layer 1: Deep cinematic drone (D1 + A1) ===
    [36.7, 55].forEach(freq => {
      const osc = actx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const g = actx.createGain();
      g.gain.value = 0.10;
      const lp = actx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 100;
      osc.connect(lp); lp.connect(g); g.connect(masterGain);
      osc.start();
      nodes.push(osc);
    });

    // === Layer 2: Dark orchestral pad (Dm chord with slow filter sweep) ===
    const padFreqs = [146.8, 174.6, 220, 293.7]; // D3, F3, A3, D4
    const padFilter = actx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 200;
    padFilter.Q.value = 2;
    padFilter.connect(masterGain);
    // Slow filter sweep
    const sweepLfo = actx.createOscillator();
    sweepLfo.type = 'sine';
    sweepLfo.frequency.value = 0.08;
    const sweepGain = actx.createGain();
    sweepGain.gain.value = 250;
    sweepLfo.connect(sweepGain);
    sweepGain.connect(padFilter.frequency);
    sweepLfo.start();
    nodes.push(sweepLfo);

    padFreqs.forEach((freq, i) => {
      const osc = actx.createOscillator();
      osc.type = i < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.value = freq;
      // Slow detune for width
      const lfo = actx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.1 + i * 0.05;
      const lfoG = actx.createGain();
      lfoG.gain.value = 3;
      lfo.connect(lfoG);
      lfoG.connect(osc.detune);
      const g = actx.createGain();
      g.gain.value = 0.04;
      osc.connect(g); g.connect(padFilter);
      osc.start(); lfo.start();
      nodes.push(osc, lfo);
    });

    // === Layer 3: War drums ===
    scheduleDrums();

    // === Layer 4: Epic brass-like melody (repeating 4-bar phrase) ===
    scheduleMelody();

    // === Layer 5: Tension risers (periodic crescendo hits) ===
    scheduleRiser();
  }

  function scheduleDrums() {
    if (!playing || !actx) return;
    const now = actx.currentTime;
    // Pattern: BOOM . boom . BOOM . boom-boom .  (8 beats, 0.4s each = 3.2s loop)
    const bpm = 0.4;
    const hits = [
      { t: 0,        vol: 0.30, freq: 50, decay: 0.25 },  // BOOM
      { t: bpm * 2,  vol: 0.15, freq: 65, decay: 0.15 },  // boom
      { t: bpm * 4,  vol: 0.30, freq: 50, decay: 0.25 },  // BOOM
      { t: bpm * 6,  vol: 0.15, freq: 65, decay: 0.15 },  // boom
      { t: bpm * 7,  vol: 0.12, freq: 70, decay: 0.12 },  // boom (pickup)
    ];

    for (const h of hits) {
      const osc = actx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(h.freq, now + h.t);
      osc.frequency.exponentialRampToValueAtTime(20, now + h.t + h.decay);
      const g = actx.createGain();
      g.gain.setValueAtTime(h.vol, now + h.t);
      g.gain.exponentialRampToValueAtTime(0.001, now + h.t + h.decay);
      osc.connect(g); g.connect(masterGain);
      osc.start(now + h.t);
      osc.stop(now + h.t + h.decay + 0.05);

      // Noise layer for snare texture on big hits
      if (h.vol > 0.2) {
        const len = actx.sampleRate * 0.08;
        const buf = actx.createBuffer(1, len, actx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.3;
        const src = actx.createBufferSource();
        src.buffer = buf;
        const ng = actx.createGain();
        ng.gain.setValueAtTime(h.vol * 0.4, now + h.t);
        ng.gain.exponentialRampToValueAtTime(0.001, now + h.t + 0.1);
        const hp = actx.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = 200;
        src.connect(hp); hp.connect(ng); ng.connect(masterGain);
        src.start(now + h.t);
        src.stop(now + h.t + 0.1);
      }
    }

    timers.push(setTimeout(() => scheduleDrums(), 3200));
  }

  function scheduleMelody() {
    if (!playing || !actx) return;
    const now = actx.currentTime;
    // Dark heroic melody in D minor — 8 notes, fits over 2 drum loops (6.4s)
    // D4  F4  A4  G4 | F4  E4  D4  A3
    const notes = [293.7, 349.2, 440, 392, 349.2, 329.6, 293.7, 220];
    const dur = 0.75; // each note duration
    const noteLen = 0.6;

    for (let i = 0; i < notes.length; i++) {
      const t = now + i * dur;
      // Main tone (brass-like: layered saw + square)
      const osc1 = actx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = notes[i];
      const osc2 = actx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.value = notes[i] * 1.002; // slight detune
      const g = actx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.06, t + 0.05);  // attack
      g.gain.linearRampToValueAtTime(0.04, t + noteLen * 0.6);
      g.gain.exponentialRampToValueAtTime(0.001, t + noteLen);
      const filt = actx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(600, t);
      filt.frequency.linearRampToValueAtTime(1200, t + 0.1);
      filt.frequency.exponentialRampToValueAtTime(400, t + noteLen);
      osc1.connect(filt); osc2.connect(filt);
      filt.connect(g); g.connect(masterGain);
      osc1.start(t); osc1.stop(t + noteLen + 0.05);
      osc2.start(t); osc2.stop(t + noteLen + 0.05);
    }

    timers.push(setTimeout(() => scheduleMelody(), 6400));
  }

  function scheduleRiser() {
    if (!playing || !actx) return;
    const now = actx.currentTime;
    // Cinematic hit — big impact every 12.8s
    const osc = actx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(80, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 1.5);
    const g = actx.createGain();
    g.gain.setValueAtTime(0.20, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    const filt = actx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 300;
    osc.connect(filt); filt.connect(g); g.connect(masterGain);
    osc.start(now); osc.stop(now + 1.6);

    // Crash noise
    const len = actx.sampleRate * 0.5;
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.2;
    const src = actx.createBufferSource();
    src.buffer = buf;
    const ng = actx.createGain();
    ng.gain.setValueAtTime(0.08, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    src.connect(ng); ng.connect(masterGain);
    src.start(now); src.stop(now + 0.8);

    timers.push(setTimeout(() => scheduleRiser(), 12800));
  }

  function stop() {
    if (!playing) return;
    playing = false;
    for (const t of timers) clearTimeout(t);
    timers = [];
    // Fade out
    if (masterGain && actx) {
      try {
        masterGain.gain.setValueAtTime(masterGain.gain.value, actx.currentTime);
        masterGain.gain.linearRampToValueAtTime(0, actx.currentTime + 0.5);
      } catch(_) {}
    }
    setTimeout(() => {
      for (const n of nodes) { try { n.stop(); } catch(_) {} }
      nodes = [];
      if (masterGain) { masterGain.disconnect(); masterGain = null; }
      if (actx) { actx.close().catch(() => {}); actx = null; }
    }, 600);
  }

  return { start, stop };
})();

// --- DOM refs ---
const $lobby       = document.getElementById('lobby');
const $lobbyMenu   = document.getElementById('lobby-menu');
const $lobbyRoom   = document.getElementById('lobby-room');
const $playerName  = document.getElementById('player-name');
const $roomList    = document.getElementById('room-list');
const $roomHostDisp = document.getElementById('room-host-display');
const $playerList  = document.getElementById('player-list');
const $btnCreate   = document.getElementById('btn-create');
const $hostControls = document.getElementById('host-controls');
const $btnStart    = document.getElementById('btn-start');
const $btnAddBot   = document.getElementById('btn-add-bot');
const $btnRemoveBot = document.getElementById('btn-remove-bot');
const $waitingMsg  = document.getElementById('waiting-msg');
const $game        = document.getElementById('game');
const $canvas      = document.getElementById('canvas');
const $hudBar      = document.getElementById('hud-health-bar');
const $hudWeapon   = document.getElementById('hud-weapon');
const $hudAmmo     = document.getElementById('hud-ammo');
const $hudTimer    = document.getElementById('hud-timer');
const $escapeList  = document.getElementById('escape-list');
const $respawn     = document.getElementById('respawn-overlay');
const $results     = document.getElementById('results');
const $resultsOrder  = document.getElementById('results-order');
const $resultsLeader = document.getElementById('results-leader');

const ctx = $canvas.getContext('2d');

// --- State ---
let ws = null;
let myId = null;
let hostId = null;
let roomCode = null;
let gameState = null;
let prevState = null;
let stateTime = 0;
let screen = 'lobby';
let roomListInterval = null;

const keys = { up: false, down: false, left: false, right: false, attack: false, teleport: false };
let lastSentInput = '';
let camX = 0, camY = 0;

// Spectator mode
let spectating = false;
let specTarget = null;    // player id to follow, or null for free cam
let specCamX = 0, specCamY = 0;
const SPEC_CAM_SPEED = 8;

// --- Screen Management ---

function showScreen(name) {
  screen = name;
  $lobby.classList.toggle('active', name === 'lobby');
  $game.classList.toggle('active', name === 'game');
  $results.classList.toggle('active', name === 'results');
  // Start/stop room list polling
  if (name === 'lobby' && !ws) {
    startRoomListPolling();
  } else {
    stopRoomListPolling();
  }
}

// --- Room List ---

async function fetchRoomList() {
  try {
    const res = await fetch('/api/rooms');
    const rooms = await res.json();
    renderRoomList(rooms);
  } catch (_) {}
}

function renderRoomList(rooms) {
  if (!rooms || rooms.length === 0) {
    $roomList.innerHTML = '<p class="hint">No rooms available</p>';
    return;
  }
  $roomList.innerHTML = '';
  for (const r of rooms) {
    const div = document.createElement('div');
    div.className = 'room-entry';
    if (r.inGame) {
      div.innerHTML = `
        <span class="room-host">${escapeHtml(r.hostName)}</span>
        <span><span class="room-info">${r.playerCount} player${r.playerCount !== 1 ? 's' : ''}</span> <span class="room-ingame">IN GAME</span></span>
      `;
      div.style.opacity = '0.5';
      div.style.cursor = 'default';
    } else {
      div.innerHTML = `
        <span class="room-host">${escapeHtml(r.hostName)}</span>
        <span class="room-info">${r.playerCount} player${r.playerCount !== 1 ? 's' : ''}</span>
      `;
      div.addEventListener('click', () => {
        if (!$playerName.value.trim()) {
          $playerName.focus();
          $playerName.style.borderColor = '#f44';
          setTimeout(() => { $playerName.style.borderColor = ''; }, 1000);
          return;
        }
        connect(r.roomId);
      });
    }
    $roomList.appendChild(div);
  }
}

function startRoomListPolling() {
  fetchRoomList();
  if (!roomListInterval) {
    roomListInterval = setInterval(fetchRoomList, 2000);
  }
}

function stopRoomListPolling() {
  if (roomListInterval) {
    clearInterval(roomListInterval);
    roomListInterval = null;
  }
}

// --- Network ---

function connect(code) {
  roomCode = code.toUpperCase();
  // Remember room + name for reconnect on refresh
  sessionStorage.setItem('zoombie_room', roomCode);
  sessionStorage.setItem('zoombie_name', $playerName.value || 'Anon');
  stopRoomListPolling();
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/api/ws/${roomCode}`);

  ws.onopen = () => {
    ws.send(JSON.stringify({ type: 'setName', name: $playerName.value || 'Anon' }));
  };

  ws.onmessage = (evt) => {
    const msg = JSON.parse(evt.data);
    handleServerMessage(msg);
  };

  ws.onclose = () => {
    ws = null;
    if (screen === 'game') {
      showScreen('lobby');
      $lobbyMenu.classList.remove('hidden');
      $lobbyRoom.classList.add('hidden');
      alert('Disconnected from server.');
    }
  };
}

function send(msg) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function handleServerMessage(msg) {
  switch (msg.type) {
    case 'welcome':
      myId = msg.playerId;
      hostId = msg.hostId;
      // If game is running, server will check our name for rejoin
      if (!msg.inGame) {
        $lobbyMenu.classList.add('hidden');
        $lobbyRoom.classList.remove('hidden');
      }
      break;

    case 'rejoin':
      // Rejoining a running game — jump straight in
      myId = msg.playerId;
      hostId = msg.hostId;
      gameState = null;
      prevState = null;
      LOBBY_MUSIC.stop();
      showScreen('game');
      resizeCanvas();
      BGM.start();
      break;

    case 'lobby':
      hostId = msg.hostId;
      // Find host name for display
      const hostPlayer = msg.players.find(p => p.id === hostId);
      $roomHostDisp.textContent = hostPlayer ? hostPlayer.name || 'Host' : 'Host';
      renderLobbyPlayers(msg.players);
      // Show host controls or waiting message
      if (myId === hostId) {
        $hostControls.classList.remove('hidden');
        $waitingMsg.classList.add('hidden');
      } else {
        $hostControls.classList.add('hidden');
        $waitingMsg.classList.remove('hidden');
      }
      break;

    case 'gameStart':
      gameState = null;
      prevState = null;
      LOBBY_MUSIC.stop();
      showScreen('game');
      resizeCanvas();
      BGM.start();
      break;

    case 'state':
      // Track zombie facing from movement delta
      if (gameState && gameState.zombies && msg.zombies) {
        const prevZ = {};
        for (const z of gameState.zombies) prevZ[z.id] = z;
        for (const z of msg.zombies) {
          const pz = prevZ[z.id];
          if (pz) {
            const dx = z.x - pz.x, dy = z.y - pz.y;
            if (dx * dx + dy * dy > 0.5) {
              z._facing = Math.atan2(dy, dx);
            } else {
              z._facing = pz._facing || -Math.PI / 2;
            }
          } else {
            z._facing = -Math.PI / 2;
          }
        }
      }
      prevState = gameState;
      gameState = msg;
      stateTime = performance.now();
      updateHUD();
      // Play sounds from events
      if (msg.events) {
        for (const ev of msg.events) {
          switch (ev.e) {
            case 'shoot': SFX.shoot(ev.w, ev.x, ev.y); break;
            case 'melee': SFX.melee(ev.w, ev.x, ev.y); break;
            case 'zhit':  SFX.zombieHit(ev.x, ev.y); break;
            case 'zkill': SFX.zombieKill(ev.x, ev.y, ev.tier); break;
            case 'phurt': SFX.playerHurt(ev.x, ev.y); break;
            case 'pdeath': SFX.playerDeath(ev.x, ev.y); break;
            case 'pickup': SFX.pickup(ev.x, ev.y); break;
            case 'escape':
              if (ev.p === myId) SFX.escape();
              break;
            case 'teleport': SFX.pickup(ev.x, ev.y); break;
            case 'szReveal': SFX.escape(); break;
          }
        }
      }
      break;

    case 'gameOver':
      BGM.stop();
      SFX.gameOver();
      showResults(msg);
      break;
  }
}

function renderLobbyPlayers(players) {
  $playerList.innerHTML = '';
  for (const p of players) {
    const li = document.createElement('li');
    li.innerHTML = `
      <span class="color-dot" style="background:${p.color}"></span>
      <span class="player-label">${escapeHtml(p.name || 'Unnamed')}</span>
      ${p.bot ? '<span class="bot-tag">BOT</span>' : ''}
      ${p.id === hostId ? '<span class="host-tag">HOST</span>' : ''}
    `;
    $playerList.appendChild(li);
  }
}

function escapeHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

// --- Input ---

document.addEventListener('keydown', (e) => {
  if (screen !== 'game') return;
  switch (e.code) {
    case 'ArrowUp':    case 'KeyW': keys.up = true; break;
    case 'ArrowDown':  case 'KeyS': keys.down = true; break;
    case 'ArrowLeft':  case 'KeyA': keys.left = true; break;
    case 'ArrowRight': case 'KeyD': keys.right = true; break;
    case 'Space': keys.attack = true; e.preventDefault(); break;
    case 'ShiftLeft': case 'ShiftRight': keys.teleport = true; e.preventDefault(); break;
  }
  if (!spectating) sendInput();
});

document.addEventListener('keyup', (e) => {
  if (screen !== 'game') return;
  switch (e.code) {
    case 'ArrowUp':    case 'KeyW': keys.up = false; break;
    case 'ArrowDown':  case 'KeyS': keys.down = false; break;
    case 'ArrowLeft':  case 'KeyA': keys.left = false; break;
    case 'ArrowRight': case 'KeyD': keys.right = false; break;
    case 'Space': keys.attack = false; break;
    case 'ShiftLeft': case 'ShiftRight': keys.teleport = false; break;
  }
  if (!spectating) sendInput();
});

// Minimap click/drag to move camera when spectating
let specDragging = false;
$canvas.addEventListener('mousedown', (e) => {
  if (!spectating || !gameState) return;
  const mmRect = getMinimapRect();
  if (mmRect && e.clientX >= mmRect.x && e.clientX <= mmRect.x + mmRect.w &&
      e.clientY >= mmRect.y && e.clientY <= mmRect.y + mmRect.h) {
    specDragging = true;
    specMoveToMinimapClick(e.clientX, e.clientY, mmRect);
  }
});
$canvas.addEventListener('mousemove', (e) => {
  if (!specDragging) return;
  const mmRect = getMinimapRect();
  if (mmRect) specMoveToMinimapClick(e.clientX, e.clientY, mmRect);
});
document.addEventListener('mouseup', () => { specDragging = false; });

function getMinimapRect() {
  const mmW = 140;
  const mmH = Math.round(mmW * (MAP.height / MAP.width));
  return { x: $canvas.width - mmW - 12, y: $canvas.height - mmH - 46, w: mmW, h: mmH };
}

function specMoveToMinimapClick(clientX, clientY, mm) {
  const relX = (clientX - mm.x) / mm.w;
  const relY = (clientY - mm.y) / mm.h;
  specCamX = relX * MAP.width - $canvas.width / 2;
  specCamY = relY * MAP.height - $canvas.height / 2;
}

function sendInput() {
  const encoded = JSON.stringify(keys);
  if (encoded !== lastSentInput) {
    lastSentInput = encoded;
    send({ type: 'input', input: keys });
  }
}

// --- HUD ---

function updateHUD() {
  if (!gameState || !gameState.players) return;
  const me = gameState.players[myId];
  if (!me) return;

  // Health bar
  const pct = Math.max(0, me.hp / me.maxHp) * 100;
  $hudBar.style.width = pct + '%';
  $hudBar.style.background = pct > 50 ? '#22cc22' : pct > 25 ? '#ccaa22' : '#cc2222';

  // Weapon
  const w = WEAPONS[me.weapon];
  $hudWeapon.textContent = w ? `${w.icon} ${w.name}` : '';

  // Ammo + status effects
  let ammoText = '';
  if (w && w.type === 'ranged') ammoText = `Ammo: ${me.ammo}`;
  if (me.tp > 0) ammoText += (ammoText ? '  ' : '') + `\u2728 Teleport x${me.tp} [Shift]`;
  if (me.spd) ammoText += (ammoText ? '  ' : '') + '\u26A1 SPEED';
  if (me.shield) ammoText += (ammoText ? '  ' : '') + '\uD83D\uDEE1\uFE0F INVINCIBLE';
  if (me.lily) ammoText += (ammoText ? '  ' : '') + '\uD83C\uDFB5 BLUE LILY';
  if (me.dmg) ammoText += (ammoText ? '  ' : '') + '\uD83D\uDD25 2X DAMAGE';
  $hudAmmo.textContent = ammoText;

  // Timer
  if (gameState.timeLeft !== undefined) {
    const mins = Math.floor(gameState.timeLeft / 60);
    const secs = gameState.timeLeft % 60;
    $hudTimer.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
    $hudTimer.classList.toggle('warning', gameState.timeLeft <= 30);
  }

  // Status banner
  const $respawnText = document.getElementById('respawn-text');
  if (me.escaped) {
    $respawn.classList.remove('hidden');
    $respawn.style.top = 'auto';
    $respawn.style.bottom = '0';
    $respawn.style.background = 'rgba(0, 40, 80, 0.75)';
    $respawnText.textContent = 'ESCAPED — Click minimap to spectate';
    $respawnText.style.color = '#44aaff';
  } else if (!me.alive) {
    $respawn.classList.remove('hidden');
    $respawn.style.top = '0';
    $respawn.style.bottom = 'auto';
    $respawn.style.background = 'rgba(80, 0, 0, 0.75)';
    $respawnText.textContent = 'Respawning\u2026';
    $respawnText.style.color = '#ff4444';
  } else {
    $respawn.classList.add('hidden');
  }

  // Escape list
  if (gameState.escapeOrder && gameState.escapeOrder.length > 0) {
    $escapeList.innerHTML = '<strong>Escaped:</strong><br>' +
      gameState.escapeOrder.map((p, i) => `${i + 1}. ${escapeHtml(p.name)}`).join('<br>');
  } else {
    $escapeList.innerHTML = '';
  }
}

// --- Canvas & Rendering ---

function resizeCanvas() {
  $canvas.width = window.innerWidth;
  $canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);

// --- Character Drawing ---

function darken(hex, amt) {
  let r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  r = Math.max(0, r - amt); g = Math.max(0, g - amt); b = Math.max(0, b - amt);
  return `rgb(${r},${g},${b})`;
}

function lighten(hex, amt) {
  let r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  r = Math.min(255, r + amt); g = Math.min(255, g + amt); b = Math.min(255, b + amt);
  return `rgb(${r},${g},${b})`;
}

function drawZombie(z) {
  const r = ZOMBIE_RADIUS[z.tier] || 16;
  const color = ZOMBIE_COLORS[z.tier] || '#4a7a4a';
  const skin = darken(color, 10);
  const darkSkin = darken(color, 40);
  const t = performance.now();
  const dir = z._facing || -Math.PI / 2;
  const px = -Math.sin(dir);  // perpendicular
  const py = Math.cos(dir);
  const shamble = Math.sin(t / 200 + z.id * 3) * 0.12;  // body sway
  const isTank = z.tier === 3;
  const isSprinter = z.tier === 4;
  const scale = isTank ? 1.4 : isSprinter ? 0.85 : 1;

  ctx.save();
  ctx.translate(z.x, z.y);
  ctx.rotate(shamble * 0.3);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(2, 4, r * 0.85, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // --- Legs (dragging, asymmetric shamble) ---
  const legSwing1 = Math.sin(t / 180 + z.id) * 0.4;
  const legSwing2 = Math.sin(t / 220 + z.id + 1.5) * 0.3;
  const legLen = r * 0.7 * scale;
  ctx.strokeStyle = darkSkin;
  ctx.lineWidth = isTank ? 5 : isSprinter ? 2.5 : 3.5;
  ctx.lineCap = 'round';
  // Left leg — slightly behind, dragging
  const ll1x = -px * 4 * scale + Math.cos(dir + Math.PI + legSwing1) * legLen;
  const ll1y = -py * 4 * scale + Math.sin(dir + Math.PI + legSwing1) * legLen;
  ctx.beginPath();
  ctx.moveTo(-px * 4 * scale, -py * 4 * scale);
  ctx.lineTo(ll1x, ll1y);
  ctx.stroke();
  // Right leg
  const ll2x = px * 4 * scale + Math.cos(dir + Math.PI + legSwing2) * legLen * 0.8;
  const ll2y = py * 4 * scale + Math.sin(dir + Math.PI + legSwing2) * legLen * 0.8;
  ctx.beginPath();
  ctx.moveTo(px * 4 * scale, py * 4 * scale);
  ctx.lineTo(ll2x, ll2y);
  ctx.stroke();
  // Feet (small circles)
  ctx.fillStyle = darkSkin;
  ctx.beginPath();
  ctx.arc(ll1x, ll1y, isTank ? 3.5 : 2.5, 0, Math.PI * 2);
  ctx.arc(ll2x, ll2y, isTank ? 3.5 : 2.5, 0, Math.PI * 2);
  ctx.fill();

  // --- Arms (reaching forward, asymmetric) ---
  const armW = isTank ? 5 : isSprinter ? 2.5 : 3.5;
  const armLen = r * (isTank ? 1.1 : isSprinter ? 1.3 : 1.15) * scale;
  const armSwing1 = Math.sin(t / 250 + z.id) * 0.2;
  const armSwing2 = Math.sin(t / 300 + z.id + 2) * 0.25;
  // Left arm — one reaching further (asymmetric zombie pose)
  const a1dir = dir - 0.25 + armSwing1;
  const a1sx = px * 6 * scale;
  const a1sy = py * 6 * scale;
  const a1ex = a1sx + Math.cos(a1dir) * armLen;
  const a1ey = a1sy + Math.sin(a1dir) * armLen;
  ctx.strokeStyle = skin;
  ctx.lineWidth = armW;
  ctx.beginPath();
  ctx.moveTo(a1sx, a1sy);
  ctx.lineTo(a1ex, a1ey);
  ctx.stroke();
  // Right arm — shorter, bent
  const a2dir = dir + 0.35 + armSwing2;
  const a2sx = -px * 5 * scale;
  const a2sy = -py * 5 * scale;
  const a2mid = armLen * 0.55;
  const a2ex = a2sx + Math.cos(a2dir) * armLen * 0.75;
  const a2ey = a2sy + Math.sin(a2dir) * armLen * 0.75;
  ctx.beginPath();
  ctx.moveTo(a2sx, a2sy);
  ctx.quadraticCurveTo(
    a2sx + Math.cos(a2dir + 0.5) * a2mid,
    a2sy + Math.sin(a2dir + 0.5) * a2mid,
    a2ex, a2ey
  );
  ctx.stroke();
  // Hands (clawed)
  ctx.fillStyle = darken(skin, 20);
  ctx.beginPath();
  ctx.arc(a1ex, a1ey, isTank ? 4 : 3, 0, Math.PI * 2);
  ctx.arc(a2ex, a2ey, isTank ? 3.5 : 2.5, 0, Math.PI * 2);
  ctx.fill();

  // --- Torso (oval, slightly hunched forward) ---
  const torsoW = (isTank ? 13 : isSprinter ? 7 : 9) * scale;
  const torsoH = (isTank ? 15 : isSprinter ? 10 : 12) * scale;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, torsoW, torsoH, dir + Math.PI / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = darkSkin;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Torn shirt detail
  ctx.strokeStyle = darken(color, 55);
  ctx.lineWidth = 1;
  // Rip lines across the torso
  ctx.beginPath();
  ctx.moveTo(px * 3, py * 3);
  ctx.lineTo(px * 3 + Math.cos(dir) * 6, py * 3 + Math.sin(dir) * 6);
  ctx.stroke();
  if (!isSprinter) {
    ctx.beginPath();
    ctx.moveTo(-px * 4, -py * 4);
    ctx.lineTo(-px * 4 + Math.cos(dir + 0.3) * 8, -py * 4 + Math.sin(dir + 0.3) * 8);
    ctx.stroke();
  }
  // Blood splatter on Tank
  if (isTank) {
    ctx.fillStyle = 'rgba(100, 20, 20, 0.4)';
    ctx.beginPath();
    ctx.arc(px * 3, py * 3, 4, 0, Math.PI * 2);
    ctx.arc(-px * 5 + Math.cos(dir) * 3, -py * 5 + Math.sin(dir) * 3, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- Head (hunched forward, tilted) ---
  const headR = (isTank ? 7 : isSprinter ? 5 : 6) * scale;
  const headFwd = (isTank ? 10 : isSprinter ? 8 : 9) * scale;
  const hx = Math.cos(dir) * headFwd;
  const hy = Math.sin(dir) * headFwd;
  // Neck
  ctx.strokeStyle = skin;
  ctx.lineWidth = isTank ? 5 : 3;
  ctx.beginPath();
  ctx.moveTo(Math.cos(dir) * 4, Math.sin(dir) * 4);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  // Head shape
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(hx, hy, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = darken(skin, 30);
  ctx.lineWidth = 1;
  ctx.stroke();

  // Messy hair / exposed skull detail
  ctx.strokeStyle = darken(color, 60);
  ctx.lineWidth = 1;
  const hairDir = dir + Math.PI;
  for (let i = -2; i <= 2; i++) {
    const a = hairDir + i * 0.25;
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(a) * headR * 0.5, hy + Math.sin(a) * headR * 0.5);
    ctx.lineTo(hx + Math.cos(a) * (headR + 3 + Math.abs(i)), hy + Math.sin(a) * (headR + 3 + Math.abs(i)));
    ctx.stroke();
  }

  // Eyes — glowing red
  const eyeR = isTank ? 3 : isSprinter ? 1.8 : 2.2;
  const eyeDist = headR * 0.35;
  const eyeFwd = headR * 0.25;
  const ex1 = hx + Math.cos(dir) * eyeFwd + px * eyeDist;
  const ey1 = hy + Math.sin(dir) * eyeFwd + py * eyeDist;
  const ex2 = hx + Math.cos(dir) * eyeFwd - px * eyeDist;
  const ey2 = hy + Math.sin(dir) * eyeFwd - py * eyeDist;
  ctx.shadowColor = '#ff0000';
  ctx.shadowBlur = 5;
  ctx.fillStyle = isSprinter ? '#ffee00' : '#ff2222';
  ctx.beginPath();
  ctx.arc(ex1, ey1, eyeR, 0, Math.PI * 2);
  ctx.arc(ex2, ey2, eyeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Mouth — open jaw
  const mfwd = headR * 0.55;
  const mx = hx + Math.cos(dir) * mfwd;
  const my = hy + Math.sin(dir) * mfwd;
  ctx.fillStyle = '#1a0808';
  ctx.beginPath();
  ctx.ellipse(mx, my, headR * 0.3, headR * 0.2, dir, 0, Math.PI * 2);
  ctx.fill();
  // Teeth
  ctx.fillStyle = '#ccbbaa';
  for (let i = -1; i <= 1; i++) {
    const tx = mx + px * i * headR * 0.12;
    const ty = my + py * i * headR * 0.12;
    ctx.fillRect(tx - 0.5, ty - 0.5, 1.5, 1.5);
  }

  ctx.restore();

  // HP bar (outside transform)
  if (z.hp < z.maxHp) {
    const barW = r * 2;
    const barH = 4;
    const bx = z.x - barW / 2;
    const by = z.y - r * scale - 10;
    ctx.fillStyle = '#222';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#333';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = '#cc2222';
    ctx.fillRect(bx, by, barW * (z.hp / z.maxHp), barH);
  }

  // Tier label
  if (isTank) {
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.font = 'bold 8px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText('TANK', z.x, z.y + r * scale + 12);
  } else if (isSprinter) {
    ctx.fillStyle = 'rgba(255,255,100,0.3)';
    ctx.font = 'bold 8px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText('SPRINT', z.x, z.y + r * scale + 10);
  }
}

// Weapon shape drawing helper
function drawWeaponSprite(p, handX, handY, dir) {
  const w = WEAPONS[p.weapon];
  if (!w) return;
  const perpX = -Math.sin(dir);
  const perpY = Math.cos(dir);

  if (p.weapon === 'knife') {
    ctx.strokeStyle = '#cccccc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(handX + Math.cos(dir) * 10, handY + Math.sin(dir) * 10);
    ctx.stroke();
  } else if (p.weapon === 'sword') {
    ctx.strokeStyle = '#ddddee';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(handX + Math.cos(dir) * 18, handY + Math.sin(dir) * 18);
    ctx.stroke();
    // Guard
    ctx.strokeStyle = '#aa8833';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(handX + perpX * 4, handY + perpY * 4);
    ctx.lineTo(handX - perpX * 4, handY - perpY * 4);
    ctx.stroke();
  } else if (p.weapon === 'axe') {
    // Handle
    ctx.strokeStyle = '#8B6914';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    const axeTip = { x: handX + Math.cos(dir) * 16, y: handY + Math.sin(dir) * 16 };
    ctx.lineTo(axeTip.x, axeTip.y);
    ctx.stroke();
    // Blade
    ctx.fillStyle = '#999';
    ctx.beginPath();
    ctx.moveTo(axeTip.x + perpX * 6, axeTip.y + perpY * 6);
    ctx.lineTo(axeTip.x + Math.cos(dir) * 5, axeTip.y + Math.sin(dir) * 5);
    ctx.lineTo(axeTip.x - perpX * 2, axeTip.y - perpY * 2);
    ctx.closePath();
    ctx.fill();
  } else if (p.weapon === 'pistol') {
    ctx.fillStyle = '#444';
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(dir);
    ctx.fillRect(0, -2, 10, 4);
    ctx.restore();
  } else if (p.weapon === 'shotgun') {
    ctx.fillStyle = '#555';
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(dir);
    ctx.fillRect(0, -2.5, 16, 5);
    ctx.fillStyle = '#8B6914';
    ctx.fillRect(-4, -2, 5, 4);
    ctx.restore();
  } else if (p.weapon === 'm14') {
    ctx.fillStyle = '#3a3a3a';
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(dir);
    ctx.fillRect(0, -2, 20, 4);
    ctx.fillStyle = '#8B6914';
    ctx.fillRect(-2, -3, 8, 6);
    ctx.restore();
  }
}

function drawPlayer(pid, p) {
  const dir = p.dir;
  const isMe = pid === myId;
  const t = performance.now();

  ctx.save();
  ctx.translate(p.x, p.y);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 12, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs (two small circles behind the body, animated when moving)
  const legSwing = Math.sin(t / 120) * 0.3;
  const legR = 4;
  const perpX = -Math.sin(dir);
  const perpY = Math.cos(dir);
  const legBack = -6;
  const lx1 = Math.cos(dir) * legBack + perpX * 5;
  const ly1 = Math.sin(dir) * legBack + perpY * 5;
  const lx2 = Math.cos(dir) * legBack - perpX * 5;
  const ly2 = Math.sin(dir) * legBack - perpY * 5;
  ctx.fillStyle = darken(p.color, 60);
  ctx.beginPath();
  ctx.arc(lx1 + Math.cos(dir + legSwing) * 2, ly1 + Math.sin(dir + legSwing) * 2, legR, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(lx2 + Math.cos(dir - legSwing) * 2, ly2 + Math.sin(dir - legSwing) * 2, legR, 0, Math.PI * 2);
  ctx.fill();

  // Body (torso)
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 13, dir + Math.PI / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isMe ? '#ffffff' : darken(p.color, 40);
  ctx.lineWidth = isMe ? 2.5 : 1.5;
  ctx.stroke();

  // Backpack detail
  const bpx = Math.cos(dir + Math.PI) * 7;
  const bpy = Math.sin(dir + Math.PI) * 7;
  ctx.fillStyle = darken(p.color, 40);
  ctx.beginPath();
  ctx.arc(bpx, bpy, 5, 0, Math.PI * 2);
  ctx.fill();

  // Arms
  const armOff = 10;
  const armFwd = p.atk ? 8 : 4;
  // Left arm
  const ax1 = perpX * armOff + Math.cos(dir) * armFwd;
  const ay1 = perpY * armOff + Math.sin(dir) * armFwd;
  ctx.fillStyle = lighten(p.color, 20);
  ctx.beginPath();
  ctx.arc(ax1, ay1, 4, 0, Math.PI * 2);
  ctx.fill();

  // Right arm (weapon hand) — further forward
  const wfwd = p.atk ? 14 : 8;
  const ax2 = -perpX * armOff * 0.6 + Math.cos(dir) * wfwd;
  const ay2 = -perpY * armOff * 0.6 + Math.sin(dir) * wfwd;
  ctx.fillStyle = lighten(p.color, 20);
  ctx.beginPath();
  ctx.arc(ax2, ay2, 4, 0, Math.PI * 2);
  ctx.fill();

  // Weapon sprite (in world-space, so offset from player center)
  ctx.restore();
  if (p.alive) {
    const whx = p.x + ax2;
    const why = p.y + ay2;
    drawWeaponSprite(p, whx, why, dir);

    // Attack effects
    if (p.atk) {
      const w = WEAPONS[p.weapon];
      if (w && w.type === 'melee') {
        ctx.strokeStyle = 'rgba(255,255,200,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 45, dir - 0.5, dir + 0.5);
        ctx.stroke();
      } else if (w && w.type === 'ranged') {
        ctx.fillStyle = 'rgba(255,220,80,0.6)';
        ctx.beginPath();
        ctx.arc(whx + Math.cos(dir) * 6, why + Math.sin(dir) * 6, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Head (draw on top, back in player-space)
  ctx.save();
  ctx.translate(p.x, p.y);
  const headFwd = 5;
  const hx = Math.cos(dir) * headFwd;
  const hy = Math.sin(dir) * headFwd;
  // Head circle
  ctx.fillStyle = lighten(p.color, 40);
  ctx.beginPath();
  ctx.arc(hx, hy, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = darken(p.color, 20);
  ctx.lineWidth = 1;
  ctx.stroke();

  // Eyes (two dots)
  const eyeD = 2.5;
  const epx = -Math.sin(dir);
  const epy = Math.cos(dir);
  const ef = 3;
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(hx + Math.cos(dir) * ef + epx * eyeD, hy + Math.sin(dir) * ef + epy * eyeD, 1.3, 0, Math.PI * 2);
  ctx.arc(hx + Math.cos(dir) * ef - epx * eyeD, hy + Math.sin(dir) * ef - epy * eyeD, 1.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Damage boost aura
  if (p.dmg && p.alive) {
    const pulse = 0.35 + Math.sin(t / 120) * 0.15;
    ctx.strokeStyle = `rgba(255,68,34,${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 19, 0, Math.PI * 2);
    ctx.stroke();
    // Inner sparks
    ctx.fillStyle = `rgba(255,100,50,${pulse})`;
    for (let i = 0; i < 3; i++) {
      const a = t / 200 + i * Math.PI * 2 / 3;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * 15, p.y + Math.sin(a) * 15, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Blue Spider Lily aura — repel ring
  if (p.lily && p.alive) {
    const pulse = 0.3 + Math.sin(t / 200) * 0.15;
    ctx.strokeStyle = `rgba(100,130,255,${pulse})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Floating petal particles
    for (let i = 0; i < 4; i++) {
      const a = t / 600 + i * Math.PI / 2;
      const pr = 16 + Math.sin(t / 300 + i) * 4;
      ctx.fillStyle = `rgba(100,130,255,${0.4 + Math.sin(t / 200 + i) * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(p.x + Math.cos(a) * pr, p.y + Math.sin(a) * pr, 3, 2, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Invincible shield aura
  if (p.shield && p.alive) {
    const pulse = 0.4 + Math.sin(t / 150) * 0.2;
    ctx.strokeStyle = `rgba(255,221,0,${pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
    ctx.stroke();
    // Inner glow
    ctx.strokeStyle = `rgba(255,255,100,${pulse * 0.5})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Speed boost aura
  if (p.spd && p.alive) {
    const pulse = 0.3 + Math.sin(t / 100) * 0.15;
    ctx.strokeStyle = `rgba(68,221,255,${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
    ctx.stroke();
    // Speed lines behind player
    for (let i = 0; i < 3; i++) {
      const offset = (t / 40 + i * 8) % 24;
      const alpha = Math.max(0, 0.4 - offset / 60);
      ctx.strokeStyle = `rgba(68,221,255,${alpha})`;
      ctx.lineWidth = 1.5;
      const bx = p.x - Math.cos(dir) * (12 + offset);
      const by = p.y - Math.sin(dir) * (12 + offset);
      const perpX = -Math.sin(dir);
      const perpY = Math.cos(dir);
      ctx.beginPath();
      ctx.moveTo(bx + perpX * 5, by + perpY * 5);
      ctx.lineTo(bx - perpX * 5, by - perpY * 5);
      ctx.stroke();
    }
  }

  // Local player indicator — pulsing ring
  if (isMe && p.alive) {
    const pulse = 0.5 + Math.sin(t / 400) * 0.2;
    ctx.strokeStyle = `rgba(255,255,255,${pulse})`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Name tag
  ctx.fillStyle = isMe ? '#fff' : 'rgba(255,255,255,0.8)';
  ctx.font = isMe ? 'bold 11px Courier New' : '10px Courier New';
  ctx.textAlign = 'center';
  ctx.fillText(p.name, p.x, p.y - 24);

  // HP bar
  if (p.alive && p.hp < p.maxHp) {
    const barW = 28;
    const barH = 4;
    const bx = p.x - barW / 2;
    const by = p.y - 20;
    ctx.fillStyle = '#222';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#333';
    ctx.fillRect(bx, by, barW, barH);
    const hpPct = p.hp / p.maxHp;
    ctx.fillStyle = hpPct > 0.5 ? '#22cc22' : hpPct > 0.25 ? '#ccaa22' : '#cc2222';
    ctx.fillRect(bx, by, barW * hpPct, barH);
  }
}

function render() {
  requestAnimationFrame(render);
  if (screen !== 'game' || !gameState) return;

  const W = $canvas.width;
  const H = $canvas.height;
  const players = gameState.players || {};
  const me = players[myId];

  // Check spectator mode
  spectating = me && me.escaped;
  $canvas.style.cursor = spectating ? 'grab' : 'default';

  if (spectating) {
    // Smooth lerp toward spectator target
    camX += (specCamX - camX) * 0.15;
    camY += (specCamY - camY) * 0.15;
  } else if (me) {
    // Camera follows local player
    const targetCamX = me.x - W / 2;
    const targetCamY = me.y - H / 2;
    camX += (targetCamX - camX) * 0.12;
    camY += (targetCamY - camY) * 0.12;
    // Keep spectator cam in sync for when we escape
    specCamX = camX;
    specCamY = camY;
  }

  // Clamp camera
  camX = Math.max(0, Math.min(MAP.width - W, camX));
  camY = Math.max(0, Math.min(MAP.height - H, camY));

  ctx.save();
  ctx.translate(-camX, -camY);

  // Background
  ctx.fillStyle = '#111118';
  ctx.fillRect(0, 0, MAP.width, MAP.height);

  // Grid
  ctx.strokeStyle = '#1a1a24';
  ctx.lineWidth = 1;
  const gridSize = 60;
  const startGX = Math.floor(camX / gridSize) * gridSize;
  const startGY = Math.floor(camY / gridSize) * gridSize;
  for (let gx = startGX; gx < camX + W + gridSize; gx += gridSize) {
    ctx.beginPath(); ctx.moveTo(gx, camY); ctx.lineTo(gx, camY + H); ctx.stroke();
  }
  for (let gy = startGY; gy < camY + H + gridSize; gy += gridSize) {
    ctx.beginPath(); ctx.moveTo(camX, gy); ctx.lineTo(camX + W, gy); ctx.stroke();
  }

  // Safe zone
  const sz = gameState.safeZone;  // null = not revealed yet
  const szRevealIn = gameState.safeZoneRevealIn || 0;

  if (sz) {
    // Revealed — draw the actual narrow safe zone
    ctx.fillStyle = 'rgba(34, 200, 34, 0.15)';
    ctx.fillRect(sz.x, sz.y, sz.w, sz.h);
    ctx.strokeStyle = '#22cc22';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(sz.x, sz.y, sz.w, sz.h);
    ctx.setLineDash([]);
    // Arrows pointing to it
    ctx.fillStyle = '#22cc22';
    ctx.font = 'bold 18px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText('SAFE ZONE', sz.x + sz.w / 2, sz.h / 2 + 6);
    // Side markers
    ctx.font = 'bold 24px Courier New';
    ctx.fillText('\u25BC', sz.x + sz.w / 2, sz.h + 24);
  } else {
    // Not revealed — show mystery zone across the full top
    const flashAlpha = 0.04 + Math.sin(performance.now() / 500) * 0.02;
    ctx.fillStyle = `rgba(150, 150, 50, ${flashAlpha})`;
    ctx.fillRect(0, 0, MAP.width, 120);
    ctx.strokeStyle = 'rgba(150, 150, 50, 0.3)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(0, 0, MAP.width, 120);
    ctx.setLineDash([]);
    // Question marks
    ctx.fillStyle = 'rgba(150, 150, 50, 0.5)';
    ctx.font = 'bold 22px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText(`SAFE ZONE REVEALS IN ${szRevealIn}s`, MAP.width / 2, 65);
    // Scattered "?" marks
    ctx.font = 'bold 28px Courier New';
    ctx.fillStyle = 'rgba(150, 150, 50, 0.15)';
    for (let qx = 100; qx < MAP.width; qx += 200) {
      ctx.fillText('?', qx + Math.sin(performance.now() / 700 + qx) * 10, 60);
    }
  }

  // Spawn area
  ctx.fillStyle = 'rgba(200, 200, 50, 0.06)';
  ctx.fillRect(MAP.spawnArea.x, MAP.spawnArea.y, MAP.spawnArea.w, MAP.spawnArea.h);
  ctx.strokeStyle = '#666622';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(MAP.spawnArea.x, MAP.spawnArea.y, MAP.spawnArea.w, MAP.spawnArea.h);
  ctx.setLineDash([]);
  ctx.fillStyle = '#666622';
  ctx.font = '14px Courier New';
  ctx.fillText('SPAWN', MAP.width / 2, MAP.spawnArea.y + MAP.spawnArea.h / 2 + 5);

  // Obstacles
  for (const o of MAP.obstacles) {
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(o.x + 3, o.y + 3, o.w, o.h);
    const isSmall = o.w <= 50 && o.h <= 50;
    ctx.fillStyle = isSmall ? '#3a3528' : '#2a2a35';
    ctx.fillRect(o.x, o.y, o.w, o.h);
    ctx.fillStyle = isSmall ? '#4a4538' : '#3a3a48';
    ctx.fillRect(o.x, o.y, o.w, 3);
    ctx.fillRect(o.x, o.y, 3, o.h);
  }

  // Shelters (zombie-free zones)
  const shelterPulse = 0.08 + Math.sin(performance.now() / 800) * 0.04;
  for (const s of MAP.shelters) {
    // Floor glow
    ctx.fillStyle = `rgba(100, 180, 255, ${shelterPulse})`;
    ctx.fillRect(s.x, s.y, s.w, s.h);
    // Border
    ctx.strokeStyle = 'rgba(100, 180, 255, 0.4)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(s.x, s.y, s.w, s.h);
    ctx.setLineDash([]);
    // Corner posts
    const cp = 4;
    ctx.fillStyle = 'rgba(100, 180, 255, 0.5)';
    ctx.fillRect(s.x - 1, s.y - 1, cp, cp);
    ctx.fillRect(s.x + s.w - cp + 1, s.y - 1, cp, cp);
    ctx.fillRect(s.x - 1, s.y + s.h - cp + 1, cp, cp);
    ctx.fillRect(s.x + s.w - cp + 1, s.y + s.h - cp + 1, cp, cp);
    // Label
    ctx.fillStyle = 'rgba(100, 180, 255, 0.5)';
    ctx.font = 'bold 9px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText('SHELTER', s.x + s.w / 2, s.y + s.h / 2 + 3);
  }

  // Pickups (weapons, HP, speed)
  const WEAPON_COLORS = {
    pistol: '#ffcc44', shotgun: '#ff6644', m14: '#44ccff', axe: '#cc8844', sword: '#cc44cc',
  };
  if (gameState.pickups) {
    const bob = Math.sin(performance.now() / 300) * 3;
    for (const pk of gameState.pickups) {
      let col, label;
      if (pk.kind === 'hp') {
        col = '#44ff66'; label = '+HP';
      } else if (pk.kind === 'speed') {
        col = '#44ddff'; label = 'SPEED';
      } else if (pk.kind === 'invincible') {
        col = '#ffdd00'; label = 'SHIELD';
      } else if (pk.kind === 'teleport') {
        col = '#cc66ff'; label = 'WARP';
      } else if (pk.kind === 'spiderlily') {
        col = '#6688ff'; label = 'BLUE LILY';
      } else if (pk.kind === 'dmgboost') {
        col = '#ff4422'; label = '2X DMG';
      } else {
        col = WEAPON_COLORS[pk.weapon] || '#ffffff';
        label = WEAPONS[pk.weapon] ? WEAPONS[pk.weapon].name : pk.weapon;
      }

      ctx.shadowColor = col;
      ctx.shadowBlur = 12;

      if (pk.kind === 'hp') {
        // Cross shape
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.5;
        ctx.fillRect(pk.x - 3, pk.y + bob - 10, 6, 20);
        ctx.fillRect(pk.x - 10, pk.y + bob - 3, 20, 6);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(pk.x - 3, pk.y + bob - 10, 6, 20);
        ctx.strokeRect(pk.x - 10, pk.y + bob - 3, 20, 6);
      } else if (pk.kind === 'speed') {
        // Lightning bolt shape
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(pk.x + 2, pk.y + bob - 11);
        ctx.lineTo(pk.x - 5, pk.y + bob + 2);
        ctx.lineTo(pk.x - 1, pk.y + bob + 2);
        ctx.lineTo(pk.x - 2, pk.y + bob + 11);
        ctx.lineTo(pk.x + 5, pk.y + bob - 2);
        ctx.lineTo(pk.x + 1, pk.y + bob - 2);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (pk.kind === 'invincible') {
        // Shield shape
        const py = pk.y + bob;
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(pk.x, py - 12);
        ctx.lineTo(pk.x + 10, py - 6);
        ctx.lineTo(pk.x + 8, py + 6);
        ctx.lineTo(pk.x, py + 12);
        ctx.lineTo(pk.x - 8, py + 6);
        ctx.lineTo(pk.x - 10, py - 6);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (pk.kind === 'teleport') {
        // Spiral / portal shape
        const py = pk.y + bob;
        const spin = performance.now() / 400;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 3; a += 0.2) {
          const rr = 3 + a * 2.5;
          const ax = pk.x + Math.cos(a + spin) * rr;
          const ay = py + Math.sin(a + spin) * rr;
          if (a === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (pk.kind === 'dmgboost') {
        // Double damage — crossed swords icon
        const py = pk.y + bob;
        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.moveTo(pk.x - 8, py - 10);
        ctx.lineTo(pk.x + 8, py + 10);
        ctx.moveTo(pk.x + 8, py - 10);
        ctx.lineTo(pk.x - 8, py + 10);
        ctx.stroke();
        // Arrow tips
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pk.x - 8, py - 10); ctx.lineTo(pk.x - 4, py - 8);
        ctx.moveTo(pk.x - 8, py - 10); ctx.lineTo(pk.x - 6, py - 5);
        ctx.moveTo(pk.x + 8, py - 10); ctx.lineTo(pk.x + 4, py - 8);
        ctx.moveTo(pk.x + 8, py - 10); ctx.lineTo(pk.x + 6, py - 5);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (pk.kind === 'spiderlily') {
        // Blue Spider Lily — flower shape
        const py = pk.y + bob;
        const spin = performance.now() / 2000;
        ctx.globalAlpha = 0.8;
        // Petals
        for (let i = 0; i < 6; i++) {
          const a = spin + (i / 6) * Math.PI * 2;
          const px2 = pk.x + Math.cos(a) * 10;
          const py2 = py + Math.sin(a) * 10;
          ctx.fillStyle = i % 2 === 0 ? '#5577ff' : '#4466dd';
          ctx.beginPath();
          ctx.ellipse(px2, py2, 5, 3, a, 0, Math.PI * 2);
          ctx.fill();
        }
        // Center
        ctx.fillStyle = '#aaccff';
        ctx.beginPath();
        ctx.arc(pk.x, py, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        // Weapon-shaped pickup
        const py = pk.y + bob;
        // Background glow circle
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.15;
        ctx.beginPath();
        ctx.arc(pk.x, py, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        ctx.save();
        ctx.translate(pk.x, py);
        if (pk.weapon === 'pistol') {
          // Pistol shape
          ctx.fillStyle = '#555';
          ctx.fillRect(-5, -6, 12, 5);       // barrel
          ctx.fillStyle = '#8B6914';
          ctx.fillRect(-5, -1, 6, 7);         // grip
          ctx.fillStyle = col;
          ctx.fillRect(5, -5, 3, 3);          // muzzle highlight
        } else if (pk.weapon === 'shotgun') {
          // Shotgun shape
          ctx.fillStyle = '#666';
          ctx.fillRect(-9, -3, 18, 5);        // long barrel
          ctx.fillStyle = '#8B6914';
          ctx.fillRect(-9, 2, 8, 5);          // stock
          ctx.fillStyle = col;
          ctx.fillRect(7, -2, 3, 3);          // muzzle highlight
        } else if (pk.weapon === 'm14') {
          // M14 rifle shape
          ctx.fillStyle = '#444';
          ctx.fillRect(-10, -3, 22, 4);       // barrel
          ctx.fillStyle = '#8B6914';
          ctx.fillRect(-10, 1, 10, 5);        // stock/grip
          ctx.fillStyle = '#333';
          ctx.fillRect(-2, -6, 3, 4);         // scope
          ctx.fillStyle = col;
          ctx.fillRect(10, -2, 3, 3);         // muzzle
        } else if (pk.weapon === 'axe') {
          // Axe shape
          ctx.strokeStyle = '#8B6914';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-4, 8);
          ctx.lineTo(2, -6);                   // handle
          ctx.stroke();
          // Blade
          ctx.fillStyle = '#aaa';
          ctx.beginPath();
          ctx.moveTo(2, -6);
          ctx.lineTo(8, -10);
          ctx.lineTo(10, -2);
          ctx.lineTo(2, -2);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#777';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else if (pk.weapon === 'sword') {
          // Sword shape
          ctx.strokeStyle = '#dde';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, 8);
          ctx.lineTo(0, -10);                  // blade
          ctx.stroke();
          // Guard
          ctx.strokeStyle = '#aa8833';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(-5, 3);
          ctx.lineTo(5, 3);
          ctx.stroke();
          // Pommel
          ctx.fillStyle = '#aa8833';
          ctx.beginPath();
          ctx.arc(0, 9, 2, 0, Math.PI * 2);
          ctx.fill();
          // Blade tip
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(-2, -10);
          ctx.lineTo(0, -13);
          ctx.lineTo(2, -10);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 9px Courier New';
      ctx.textAlign = 'center';
      ctx.fillText(label, pk.x, pk.y + bob + 24);
    }
    ctx.shadowBlur = 0;
  }

  // Projectiles
  if (gameState.projectiles) {
    ctx.fillStyle = '#ffee44';
    ctx.shadowColor = '#ffaa00';
    ctx.shadowBlur = 6;
    for (const p of gameState.projectiles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  // === Draw Zombies ===
  const zombies = gameState.zombies || [];
  for (const z of zombies) {
    drawZombie(z);
  }

  // === Draw Players ===
  for (const [pid, p] of Object.entries(players)) {
    if (p.escaped) continue;
    const blink = p.inv && Math.floor(performance.now() / 100) % 2 === 0;
    if (blink) continue;
    ctx.globalAlpha = p.alive ? 1 : 0.3;
    drawPlayer(pid, p);
    ctx.globalAlpha = 1;
  }

  // Map border
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, MAP.width, MAP.height);

  ctx.restore();

  // Draw minimap
  drawMinimap(W, H, players, zombies);
}

function drawMinimap(W, H, players, zombies) {
  const mmW = 140;
  const mmH = Math.round(mmW * (MAP.height / MAP.width));
  const mx = W - mmW - 12;
  const my = H - mmH - 46;
  const sx = mmW / MAP.width;
  const sy = mmH / MAP.height;

  ctx.fillStyle = 'rgba(10, 10, 20, 0.75)';
  ctx.fillRect(mx - 2, my - 2, mmW + 4, mmH + 4);

  ctx.strokeStyle = '#444';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx - 2, my - 2, mmW + 4, mmH + 4);

  // Safe zone on minimap
  if (gameState && gameState.safeZone) {
    const msz = gameState.safeZone;
    ctx.fillStyle = 'rgba(34, 200, 34, 0.4)';
    ctx.fillRect(mx + msz.x * sx, my + msz.y * sy, msz.w * sx, msz.h * sy);
  } else {
    // Unrevealed — dim full top
    ctx.fillStyle = 'rgba(150, 150, 50, 0.15)';
    ctx.fillRect(mx, my, mmW, MAP.safeZone.h * sy);
  }

  // Obstacles
  ctx.fillStyle = '#333';
  for (const o of MAP.obstacles) {
    ctx.fillRect(mx + o.x * sx, my + o.y * sy, Math.max(o.w * sx, 1), Math.max(o.h * sy, 1));
  }

  // Shelters on minimap
  ctx.fillStyle = 'rgba(100, 180, 255, 0.35)';
  for (const s of MAP.shelters) {
    ctx.fillRect(mx + s.x * sx, my + s.y * sy, Math.max(s.w * sx, 2), Math.max(s.h * sy, 2));
  }

  // Pickups on minimap
  if (gameState && gameState.pickups) {
    for (const pk of gameState.pickups) {
      ctx.fillStyle = pk.kind === 'hp' ? '#44ff66' : pk.kind === 'speed' ? '#44ddff' : pk.kind === 'invincible' ? '#ffdd00' : pk.kind === 'teleport' ? '#cc66ff' : pk.kind === 'spiderlily' ? '#6688ff' : pk.kind === 'dmgboost' ? '#ff4422' : '#ffcc44';
      ctx.fillRect(mx + pk.x * sx - 1, my + pk.y * sy - 1, 3, 3);
    }
  }

  // Zombies (tiny red dots)
  ctx.fillStyle = '#aa3333';
  for (const z of zombies) {
    ctx.fillRect(mx + z.x * sx - 1, my + z.y * sy - 1, 2, 2);
  }

  // Players
  for (const [pid, p] of Object.entries(players)) {
    if (!p.alive && !p.escaped) continue;
    ctx.fillStyle = pid === myId ? '#ffffff' : p.color;
    ctx.beginPath();
    ctx.arc(mx + p.x * sx, my + p.y * sy, pid === myId ? 3 : 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Spectator viewport indicator on minimap
  if (spectating) {
    ctx.strokeStyle = 'rgba(68, 170, 255, 0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + camX * sx, my + camY * sy, W * sx, H * sy);
  }
}

// --- Results ---

function showResults(msg) {
  showScreen('results');
  const order = msg.escapeOrder || [];
  const isTimeout = msg.reason === 'timeout';
  let html = '';
  for (let i = 0; i < order.length; i++) {
    const p = order[i];
    const isLast = i === order.length - 1 && !isTimeout;
    const isTimedOut = p.timeout;
    let tag = '';
    if (isLast) tag = ' — LAST OUT!';
    else if (isTimedOut) tag = ` — DNF (${p.deaths} death${p.deaths !== 1 ? 's' : ''})`;
    html += `<div>
      <span class="rank">#${i + 1}</span>
      <span class="${isLast || isTimedOut ? 'last' : 'escaped'}">${escapeHtml(p.name)}</span>
      ${tag}
    </div>`;
  }
  $resultsOrder.innerHTML = html;

  if (msg.lastPlayer) {
    let reason = '';
    if (isTimeout) {
      reason = `<br><span style="font-size:0.8rem;color:#aaa">Time's up! Most deaths (${msg.lastPlayer.deaths})</span>`;
    }
    $resultsLeader.innerHTML = `Next Standup Lead:<br><strong>${escapeHtml(msg.lastPlayer.name)}</strong>${reason}`;
  } else {
    $resultsLeader.innerHTML = 'No lead determined.';
  }
}

// --- Lobby Music (start on first interaction) ---

function startLobbyMusic() {
  LOBBY_MUSIC.start();
  document.removeEventListener('click', startLobbyMusic);
  document.removeEventListener('keydown', startLobbyMusic);
}
document.addEventListener('click', startLobbyMusic);
document.addEventListener('keydown', startLobbyMusic);

// --- Button Handlers ---

$btnCreate.addEventListener('click', async () => {
  const name = $playerName.value.trim();
  if (!name) {
    $playerName.focus();
    $playerName.style.borderColor = '#f44';
    setTimeout(() => { $playerName.style.borderColor = ''; }, 1000);
    return;
  }
  const res = await fetch('/api/create-room', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hostName: name }),
  });
  const data = await res.json();
  connect(data.roomId);
});

$btnStart.addEventListener('click', () => {
  send({ type: 'start' });
});

const $botNameInput = document.getElementById('bot-name-input');
$btnAddBot.addEventListener('click', () => {
  const name = $botNameInput.value.trim();
  send({ type: 'addBot', name });
  $botNameInput.value = '';
  $botNameInput.focus();
});
$botNameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $btnAddBot.click();
});

$btnRemoveBot.addEventListener('click', () => {
  send({ type: 'removeBot' });
});

// Listen for lobby message to return from results
const _wsOnMsg = (evt) => {
  const msg = JSON.parse(evt.data);
  if (msg.type === 'lobby' && screen === 'results') {
    showScreen('lobby');
    $lobbyMenu.classList.add('hidden');
    $lobbyRoom.classList.remove('hidden');
    sessionStorage.removeItem('zoombie_room');
    sessionStorage.removeItem('zoombie_name');
    LOBBY_MUSIC.start();
  }
  handleServerMessage(msg);
};

const _origConnect = connect;
connect = function (code) {
  _origConnect(code);
  ws.onmessage = _wsOnMsg;
};

// --- Start ---

resizeCanvas();
requestAnimationFrame(render);

// Auto-reconnect if refreshed mid-game
const savedRoom = sessionStorage.getItem('zoombie_room');
const savedName = sessionStorage.getItem('zoombie_name');
if (savedRoom && savedName) {
  $playerName.value = savedName;
  connect(savedRoom);
} else {
  startRoomListPolling();
}
