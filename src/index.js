// ============================================================
// ZOOMBIE ESCAPE — Cloudflare Worker + Durable Object Server
// ============================================================

// --- Shared Constants ---

const MAP = {
  width: 2000,
  height: 1500,
  safeZone: { x: 0, y: 0, w: 2000, h: 120 },
  spawnArea: { x: 0, y: 1380, w: 2000, h: 120 },
  obstacles: [
    // Horizontal walls — layer 1
    { x: 0, y: 280, w: 650, h: 24 },
    { x: 850, y: 280, w: 500, h: 24 },
    { x: 1550, y: 280, w: 450, h: 24 },
    // Horizontal walls — layer 2
    { x: 200, y: 560, w: 550, h: 24 },
    { x: 950, y: 560, w: 750, h: 24 },
    // Horizontal walls — layer 3
    { x: 0, y: 840, w: 450, h: 24 },
    { x: 650, y: 840, w: 400, h: 24 },
    { x: 1250, y: 840, w: 750, h: 24 },
    // Horizontal walls — layer 4
    { x: 250, y: 1120, w: 550, h: 24 },
    { x: 1050, y: 1120, w: 500, h: 24 },
    // Safe zone approach — horizontal wall with narrow gaps
    //   Gaps: 0-120, 350-500, 750-900, 1150-1300, 1550-1700, 1900-2000
    { x: 120, y: 150, w: 230, h: 24 },
    { x: 500, y: 150, w: 250, h: 24 },
    { x: 900, y: 150, w: 250, h: 24 },
    { x: 1300, y: 150, w: 250, h: 24 },
    { x: 1700, y: 150, w: 200, h: 24 },
    // Vertical corridors in safe zone (y: 0-150) — placed BETWEEN gaps
    //   Corridors: 0-200, 224-620, 644-1020, 1044-1420, 1444-1800, 1824-2000
    { x: 200, y: 0, w: 24, h: 150 },
    { x: 620, y: 0, w: 24, h: 150 },
    { x: 1020, y: 0, w: 24, h: 150 },
    { x: 1420, y: 0, w: 24, h: 150 },
    { x: 1800, y: 0, w: 24, h: 150 },
    // Vertical wall between layer 1 and safe zone approach
    { x: 1180, y: 174, w: 24, h: 106 },
    { x: 770, y: 420, w: 24, h: 180 },
    { x: 1480, y: 420, w: 24, h: 180 },
    { x: 280, y: 700, w: 24, h: 180 },
    { x: 980, y: 700, w: 24, h: 180 },
    { x: 570, y: 980, w: 24, h: 180 },
    { x: 1370, y: 980, w: 24, h: 180 },
    // Crates / small obstacles
    { x: 380, y: 430, w: 44, h: 44 },
    { x: 1080, y: 430, w: 44, h: 44 },
    { x: 560, y: 710, w: 44, h: 44 },
    { x: 1270, y: 710, w: 44, h: 44 },
    { x: 180, y: 990, w: 44, h: 44 },
    { x: 870, y: 990, w: 44, h: 44 },
  ],
  shelters: [
    { x: 140, y: 380, w: 80, h: 60 },    // between layer 1 & 2, left side
    { x: 1700, y: 650, w: 80, h: 60 },   // between layer 2 & 3, right side
    { x: 500, y: 920, w: 80, h: 60 },    // between layer 3 & 4, left-center
    { x: 1550, y: 1200, w: 80, h: 60 },  // below layer 4, right side
  ],
  respawnPoints: [
    { x: 150, y: 1440 },
    { x: 600, y: 1440 },
    { x: 1000, y: 1440 },
    { x: 1400, y: 1440 },
    { x: 1850, y: 1440 },
    { x: 900, y: 1250 },   // above layer 4
    { x: 1750, y: 1300 },
    { x: 200, y: 1300 },
  ],
};

const WEAPONS = {
  pistol:   { type: 'ranged', damage: 25, range: 220, fireRate: 6,  ammo: 15, spread: 0,    pellets: 1, projSpeed: 14, name: 'Pistol' },
  shotgun:  { type: 'ranged', damage: 18, range: 160, fireRate: 12, ammo: 10, spread: 0.35, pellets: 5, projSpeed: 12, name: 'Shotgun' },
  m14:      { type: 'ranged', damage: 40, range: 350, fireRate: 5,  ammo: 20, spread: 0.03, pellets: 1, projSpeed: 18, name: 'M14' },
  axe:      { type: 'melee',  damage: 60, range: 48,  fireRate: 9,  name: 'Axe' },
  knife:    { type: 'melee',  damage: 22, range: 36,  fireRate: 4,  name: 'Knife' },
  sword:    { type: 'melee',  damage: 55, range: 58,  fireRate: 7,  name: 'Sword' },
};

const ZOMBIE_TIERS = {
  1: { hp: 50,  damage: 10, speed: 1.4,  radius: 16, attackRate: 15, name: 'Walker' },
  2: { hp: 90,  damage: 18, speed: 2.8,  radius: 18, attackRate: 12, name: 'Runner' },
  3: { hp: 180, damage: 30, speed: 1.1,  radius: 26, attackRate: 18, name: 'Tank' },
  4: { hp: 35,  damage: 15, speed: 4.5,  radius: 13, attackRate: 10, name: 'Sprinter', staggerTicks: 25 },
};

const PLAYER_RADIUS = 14;
const PLAYER_SPEED = 3.5;
const PLAYER_MAX_HP = 100;
const RESPAWN_TICKS = 45;       // ~3 seconds at 15 tps
const INVULN_TICKS = 150;       // ~10 seconds
const ZOMBIES_PER_PLAYER = 10;
const TICK_RATE = 15;
const TICK_MS = Math.round(1000 / TICK_RATE);
const PICKUP_RADIUS = 16;
const PICKUP_RESPAWN_TICKS = 150;   // ~10 seconds
const MIN_PICKUPS = 15;
const PICKUPS_PER_PLAYER = 4;
const PICKUP_WEAPONS = ['pistol', 'shotgun', 'm14', 'axe', 'sword'];
const SPEED_BOOST_TICKS = 75;       // ~5 seconds
const SPEED_BOOST_MULT = 1.7;
const INVINCIBLE_TICKS = 120;       // ~8 seconds
const TELEPORT_DISTANCE = 120;
const SPIDER_LILY_TICKS = 225;      // ~15 seconds
const DAMAGE_BOOST_TICKS = 150;     // ~10 seconds
const SPIDER_LILY_RADIUS = 180;     // zombies flee within this range
const GAME_TIME_LIMIT = 180 * TICK_RATE;  // 3 minutes
const SAFE_ZONE_REVEAL_TICKS = 60 * TICK_RATE;  // 60 seconds
const SAFE_ZONE_WIDTH = 400;

const PLAYER_COLORS = [
  '#FF6B6B','#4ECDC4','#45B7D1','#96CEB4',
  '#FFEAA7','#DDA0DD','#98D8C8','#F7DC6F',
  '#BB8FCE','#85C1E9','#F8C471','#82E0AA',
];

// --- Helpers ---

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function circleRect(cx, cy, r, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

function collidesObstacles(x, y, r) {
  if (x - r < 0 || x + r > MAP.width || y - r < 0 || y + r > MAP.height) return true;
  for (const o of MAP.obstacles) {
    if (circleRect(x, y, r, o)) return true;
  }
  return false;
}

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function insideShelter(x, y) {
  for (const s of MAP.shelters) {
    if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return true;
  }
  return false;
}

function randomRespawnPoint() {
  const pts = MAP.respawnPoints;
  return pts[Math.floor(Math.random() * pts.length)];
}

function randomPickupPos() {
  for (let tries = 0; tries < 50; tries++) {
    const x = 80 + Math.random() * (MAP.width - 160);
    const y = MAP.safeZone.h + 40 + Math.random() * (MAP.spawnArea.y - MAP.safeZone.h - 80);
    if (!collidesObstacles(x, y, PICKUP_RADIUS + 4)) return { x, y };
  }
  return { x: MAP.width / 2, y: MAP.height / 2 };
}

// --- Worker Entry ---

function getDirectory(env) {
  const id = env.ROOM_DIRECTORY.idFromName('global');
  return env.ROOM_DIRECTORY.get(id);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const json = h => ({ headers: { 'Content-Type': 'application/json', ...h } });

    // Create room
    if (url.pathname === '/api/create-room' && request.method === 'POST') {
      const body = await request.json();
      const hostName = String(body.hostName || 'Host').slice(0, 20);
      const code = generateRoomCode();
      // Register in directory
      const dir = getDirectory(env);
      await dir.fetch(new Request('http://do/register', {
        method: 'POST', body: JSON.stringify({ roomId: code, hostName }),
      }));
      return new Response(JSON.stringify({ roomId: code }), json());
    }

    // List rooms
    if (url.pathname === '/api/rooms' && request.method === 'GET') {
      const dir = getDirectory(env);
      const res = await dir.fetch(new Request('http://do/list'));
      const rooms = await res.json();
      return new Response(JSON.stringify(rooms), json());
    }

    // WebSocket join
    if (url.pathname.startsWith('/api/ws/')) {
      const roomId = url.pathname.split('/').pop().toUpperCase();
      if (!roomId || roomId.length !== 4) {
        return new Response('Invalid room code', { status: 400 });
      }
      const id = env.GAME_ROOM.idFromName(roomId);
      const stub = env.GAME_ROOM.get(id);
      // Pass roomId so GameRoom can update directory
      const newUrl = new URL(request.url);
      newUrl.searchParams.set('roomId', roomId);
      return stub.fetch(new Request(newUrl, request));
    }

    return env.ASSETS.fetch(request);
  },
};

// --- Durable Object: RoomDirectory ---

export class RoomDirectory {
  constructor(state, env) {
    this.rooms = new Map();
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === '/list') {
      const now = Date.now();
      const rooms = [];
      for (const [id, info] of this.rooms) {
        // Expire rooms older than 10 minutes with no updates
        if (now - info.updatedAt > 600000) { this.rooms.delete(id); continue; }
        rooms.push({ roomId: id, hostName: info.hostName, playerCount: info.playerCount, inGame: info.inGame });
      }
      return new Response(JSON.stringify(rooms));
    }

    if (url.pathname === '/register') {
      const { roomId, hostName } = await request.json();
      this.rooms.set(roomId, { hostName, playerCount: 1, inGame: false, updatedAt: Date.now() });
      return new Response('ok');
    }

    if (url.pathname === '/update') {
      const { roomId, playerCount, inGame } = await request.json();
      const room = this.rooms.get(roomId);
      if (room) {
        if (playerCount !== undefined) room.playerCount = playerCount;
        if (inGame !== undefined) room.inGame = inGame;
        room.updatedAt = Date.now();
      }
      return new Response('ok');
    }

    if (url.pathname === '/remove') {
      const { roomId } = await request.json();
      this.rooms.delete(roomId);
      return new Response('ok');
    }

    return new Response('not found', { status: 404 });
  }
}

// --- Durable Object: GameRoom ---

export class GameRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sessions = new Map();       // WebSocket → session
    this.disconnected = new Map();  // name → { playerId, colorIdx } (players who can rejoin)
    this.bots = new Map();
    this.game = null;
    this.gameInterval = null;
    this.nextPId = 1;
    this.nextZId = 1;
    this.nextBotId = 1;
    this.hostId = null;
    this.roomId = null;
  }

  async notifyDirectory(action, data) {
    try {
      const dirId = this.env.ROOM_DIRECTORY.idFromName('global');
      const dir = this.env.ROOM_DIRECTORY.get(dirId);
      await dir.fetch(new Request(`http://do/${action}`, {
        method: 'POST', body: JSON.stringify({ roomId: this.roomId, ...data }),
      }));
    } catch (_) {}
  }

  totalPlayerCount() {
    return this.sessions.size + this.bots.size;
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 400 });
    }

    // Extract roomId from query param
    const url = new URL(request.url);
    if (!this.roomId) this.roomId = url.searchParams.get('roomId');

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    // Assign a temporary session — real ID assigned in setName (may rejoin)
    const playerId = 'p' + this.nextPId++;
    const colorIdx = this.totalPlayerCount();
    const session = { id: playerId, name: '', input: {}, colorIdx, confirmed: false };
    this.sessions.set(server, session);

    if (!this.hostId) this.hostId = playerId;

    server.addEventListener('message', (evt) => {
      try { this.onMessage(server, JSON.parse(evt.data)); } catch (_) {}
    });
    server.addEventListener('close', () => this.onClose(server));
    server.addEventListener('error', () => this.onClose(server));

    this.send(server, { type: 'welcome', playerId, hostId: this.hostId, inGame: !!this.game });
    this.broadcastLobby();
    this.notifyDirectory('update', { playerCount: this.totalPlayerCount() });

    return new Response(null, { status: 101, webSocket: client });
  }

  send(ws, msg) {
    try { ws.send(JSON.stringify(msg)); } catch (_) {}
  }

  broadcast(msg) {
    const data = JSON.stringify(msg);
    for (const ws of this.sessions.keys()) {
      try { ws.send(data); } catch (_) {}
    }
  }

  broadcastLobby() {
    const players = [];
    for (const s of this.sessions.values()) {
      players.push({ id: s.id, name: s.name, color: PLAYER_COLORS[s.colorIdx % PLAYER_COLORS.length], bot: false });
    }
    for (const b of this.bots.values()) {
      players.push({ id: b.id, name: b.name, color: PLAYER_COLORS[b.colorIdx % PLAYER_COLORS.length], bot: true });
    }
    this.broadcast({ type: 'lobby', players, hostId: this.hostId });
  }

  onMessage(ws, msg) {
    const session = this.sessions.get(ws);
    if (!session) return;

    switch (msg.type) {
      case 'setName': {
        const name = String(msg.name || '').slice(0, 20);
        session.name = name;

        // Check if this player can rejoin a running game
        if (this.game && this.game.phase === 'playing' && this.disconnected.has(name)) {
          const dc = this.disconnected.get(name);
          this.disconnected.delete(name);
          // Rebind session to the old player ID
          session.id = dc.playerId;
          session.colorIdx = dc.colorIdx;
          session.confirmed = true;
          // Re-link the game player
          const gp = this.game.players[dc.playerId];
          if (gp) gp._disconnected = false;
          this.send(ws, { type: 'rejoin', playerId: dc.playerId, hostId: this.hostId });
          return;
        }

        session.confirmed = true;
        this.broadcastLobby();
        break;
      }

      case 'start':
        if (session.id === this.hostId && (!this.game || this.game.phase === 'finished') && this.totalPlayerCount() >= 1) {
          this.startGame();
          this.notifyDirectory('update', { inGame: true });
        }
        break;

      case 'input':
        session.input = msg.input || {};
        break;

      case 'addBot':
        if (session.id === this.hostId && !this.game && this.totalPlayerCount() < 12) {
          const botId = 'bot' + this.nextBotId++;
          const colorIdx = this.totalPlayerCount();
          const name = String(msg.name || '').slice(0, 20) || `Bot ${this.nextBotId - 1}`;
          this.bots.set(botId, { id: botId, name, colorIdx, input: {} });
          this.broadcastLobby();
          this.notifyDirectory('update', { playerCount: this.totalPlayerCount() });
        }
        break;

      case 'removeBot':
        if (session.id === this.hostId && !this.game && this.bots.size > 0) {
          // Remove the last added bot
          const keys = [...this.bots.keys()];
          this.bots.delete(keys[keys.length - 1]);
          this.broadcastLobby();
          this.notifyDirectory('update', { playerCount: this.totalPlayerCount() });
        }
        break;
    }
  }

  onClose(ws) {
    const session = this.sessions.get(ws);
    this.sessions.delete(ws);

    if (session && this.game && this.game.phase === 'playing' && this.game.players[session.id]) {
      // Don't delete — mark disconnected so they can rejoin
      const gp = this.game.players[session.id];
      gp._disconnected = true;
      if (session.name) {
        this.disconnected.set(session.name, { playerId: session.id, colorIdx: session.colorIdx });
      }
    } else if (session && this.game && this.game.players[session.id]) {
      delete this.game.players[session.id];
    }

    if (session && session.id === this.hostId) {
      const first = this.sessions.values().next().value;
      this.hostId = first ? first.id : null;
    }

    if (this.sessions.size === 0 && this.disconnected.size === 0) {
      this.cleanup();
    } else {
      if (this.game) {
        this.checkGameOver();
      } else {
        this.broadcastLobby();
      }
      this.notifyDirectory('update', { playerCount: this.totalPlayerCount() });
    }
  }

  cleanup() {
    if (this.gameInterval) {
      clearInterval(this.gameInterval);
      this.gameInterval = null;
    }
    this.game = null;
    this.bots.clear();
    this.disconnected.clear();
    this.nextPId = 1;
    this.nextZId = 1;
    this.nextBotId = 1;
    this.hostId = null;
    this.notifyDirectory('remove', {});
  }

  // === Game Initialization ===

  startGame() {
    this.nextPickupId = 1;
    // Random safe zone — a portion of the top
    const szX = Math.floor(Math.random() * (MAP.width - SAFE_ZONE_WIDTH));
    this.game = {
      phase: 'playing',
      tick: 0,
      players: {},
      zombies: [],
      projectiles: [],
      pickups: [],
      escapeOrder: [],
      zombieSpawnTimer: 0,
      pickupSpawnTimer: 0,
      events: [],
      actualSafeZone: { x: szX, y: 0, w: SAFE_ZONE_WIDTH, h: 120 },
      safeZoneRevealed: false,
    };

    // Build unified list of all participants (real + bots)
    const participants = [];
    for (const s of this.sessions.values()) {
      participants.push({ id: s.id, name: s.name, colorIdx: s.colorIdx, isBot: false });
    }
    for (const b of this.bots.values()) {
      participants.push({ id: b.id, name: b.name, colorIdx: b.colorIdx, isBot: true });
    }

    // Everyone starts with a knife at a random respawn point
    const count = participants.length;
    // Shuffle respawn points so players don't overlap
    const spawnPts = [...MAP.respawnPoints].sort(() => Math.random() - 0.5);
    for (let i = 0; i < count; i++) {
      const p = participants[i];
      const sp = spawnPts[i % spawnPts.length];
      const sx = sp.x + (Math.random() - 0.5) * 40;
      const sy = sp.y + (Math.random() - 0.5) * 20;

      this.game.players[p.id] = {
        id: p.id,
        x: sx, y: sy,
        hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP,
        weapon: 'knife', ammo: 0,
        alive: true, escaped: false,
        name: p.name || `Player ${i + 1}`,
        color: PLAYER_COLORS[p.colorIdx % PLAYER_COLORS.length],
        dir: -Math.PI / 2,
        attacking: false,
        invuln: 0,
        speedBoost: 0,
        invincible: 0,
        teleports: 0,
        spiderLily: 0,
        damageBoost: 0,
        deaths: 0,
        respawnTimer: 0,
        lastAttackTick: -999,
        spawnX: sx, spawnY: sy,
        isBot: p.isBot,
        botState: p.isBot ? 'move_up' : null,
        botStateTicks: 0,
      };
    }

    // Spawn initial pickups
    for (let j = 0; j < 6; j++) this.spawnPickup('weapon');
    for (let j = 0; j < 3; j++) this.spawnPickup('hp');
    for (let j = 0; j < 2; j++) this.spawnPickup('speed');

    this.broadcast({ type: 'gameStart' });
    this.gameInterval = setInterval(() => this.tick(), TICK_MS);
  }

  spawnPickup(forceKind) {
    const playerCount = Object.keys(this.game.players).length;
    const maxPickups = Math.max(MIN_PICKUPS, playerCount * PICKUPS_PER_PLAYER);
    if (this.game.pickups.length >= maxPickups) return;
    const pos = randomPickupPos();
    // Decide kind: 34% weapon, 16% hp, 12% speed, 10% invincible, 11% teleport, 5% spider lily, 12% dmg boost
    let kind = forceKind;
    if (!kind) {
      const roll = Math.random();
      kind = roll < 0.34 ? 'weapon' : roll < 0.50 ? 'hp' : roll < 0.62 ? 'speed' : roll < 0.72 ? 'invincible' : roll < 0.83 ? 'teleport' : roll < 0.88 ? 'spiderlily' : 'dmgboost';
    }
    const pickup = { id: this.nextPickupId++, x: pos.x, y: pos.y, kind };
    if (kind === 'weapon') {
      pickup.weapon = PICKUP_WEAPONS[Math.floor(Math.random() * PICKUP_WEAPONS.length)];
    }
    this.game.pickups.push(pickup);
  }

  // === Game Loop ===

  tick() {
    const g = this.game;
    if (!g || g.phase !== 'playing') return;
    g.tick++;
    g.events = [];

    this.processPlayers();
    this.updateProjectiles();
    this.updateZombies();
    this.spawnZombies();
    this.spawnPickups();
    this.checkSafeZone();
    this.checkGameOver();

    // Build and broadcast compressed state
    this.broadcastState();
  }

  processPlayers() {
    const g = this.game;

    // Build input map: real players from sessions, bots from AI, disconnected get idle
    const inputMap = {};
    for (const [, session] of this.sessions) {
      inputMap[session.id] = session.input;
    }
    // Disconnected players stand still
    for (const [, dc] of this.disconnected) {
      if (!inputMap[dc.playerId]) inputMap[dc.playerId] = {};
    }
    for (const [botId] of this.bots) {
      const bp = g.players[botId];
      if (bp && bp.alive && !bp.escaped) {
        inputMap[botId] = this.computeBotInput(bp);
      } else {
        inputMap[botId] = {};
      }
    }

    for (const p of Object.values(g.players)) {
      // Respawning
      if (!p.alive) {
        if (p.respawnTimer > 0) {
          p.respawnTimer--;
        } else {
          p.alive = true;
          p.hp = p.maxHp;
          p.weapon = 'knife';
          p.ammo = 0;
          p.speedBoost = 0;
          p.invincible = 0;
          p.teleports = 0;
          p.spiderLily = 0;
          p.damageBoost = 0;
          // Random respawn location
          const rsp = randomRespawnPoint();
          p.x = rsp.x;
          p.y = rsp.y;
          p.invuln = INVULN_TICKS;
          // Reset bot navigation on respawn
          p._waypoints = null;
          p._waypointIdx = undefined;
          p._stuckTicks = 0;
          p._checkY = p.y;
          p._routedToSafeZone = false;
        }
        continue;
      }

      if (p.escaped) continue;

      // Countdowns
      if (p.invuln > 0) p.invuln--;
      if (p.speedBoost > 0) p.speedBoost--;
      if (p.invincible > 0) p.invincible--;
      if (p.spiderLily > 0) p.spiderLily--;
      if (p.damageBoost > 0) p.damageBoost--;

      const inp = inputMap[p.id] || {};
      const isIdle = !inp.left && !inp.right && !inp.up && !inp.down && !inp.attack;

      // Passive health regen when standing still (~1 HP every 0.5s)
      if (isIdle && p.hp < p.maxHp) {
        p._regenTimer = (p._regenTimer || 0) + 1;
        if (p._regenTimer >= 8) {
          p.hp = Math.min(p.maxHp, p.hp + 1);
          p._regenTimer = 0;
        }
      } else {
        p._regenTimer = 0;
      }

      let dx = 0, dy = 0;
      if (inp.left)  dx -= 1;
      if (inp.right) dx += 1;
      if (inp.up)    dy -= 1;
      if (inp.down)  dy += 1;

      if (dx !== 0 && dy !== 0) {
        const len = Math.sqrt(dx * dx + dy * dy);
        dx /= len; dy /= len;
      }

      if (dx !== 0 || dy !== 0) {
        p.dir = Math.atan2(dy, dx);
        const speed = p.speedBoost > 0 ? PLAYER_SPEED * SPEED_BOOST_MULT : PLAYER_SPEED;
        const mx = dx * speed;
        const my = dy * speed;
        if (!collidesObstacles(p.x + mx, p.y + my, PLAYER_RADIUS)) {
          p.x += mx; p.y += my;
        } else if (!collidesObstacles(p.x + mx, p.y, PLAYER_RADIUS)) {
          p.x += mx;
        } else if (!collidesObstacles(p.x, p.y + my, PLAYER_RADIUS)) {
          p.y += my;
        }
      }

      // Pickup check
      for (let pi = g.pickups.length - 1; pi >= 0; pi--) {
        const pk = g.pickups[pi];
        if (dist(p, pk) < PLAYER_RADIUS + PICKUP_RADIUS) {
          if (pk.kind === 'weapon') {
            p.weapon = pk.weapon;
            p.ammo = WEAPONS[pk.weapon].ammo || 0;
            g.events.push({ e: 'pickup', p: p.id, k: 'weapon', w: pk.weapon, x: pk.x, y: pk.y });
          } else if (pk.kind === 'hp') {
            p.hp = Math.min(p.maxHp, p.hp + 40);
            g.events.push({ e: 'pickup', p: p.id, k: 'hp', x: pk.x, y: pk.y });
          } else if (pk.kind === 'speed') {
            p.speedBoost = SPEED_BOOST_TICKS;
            g.events.push({ e: 'pickup', p: p.id, k: 'speed', x: pk.x, y: pk.y });
          } else if (pk.kind === 'invincible') {
            p.invincible = INVINCIBLE_TICKS;
            g.events.push({ e: 'pickup', p: p.id, k: 'invincible', x: pk.x, y: pk.y });
          } else if (pk.kind === 'teleport') {
            p.teleports = Math.min(p.teleports + 3, 5);
            g.events.push({ e: 'pickup', p: p.id, k: 'teleport', x: pk.x, y: pk.y });
          } else if (pk.kind === 'spiderlily') {
            p.spiderLily = SPIDER_LILY_TICKS;
            g.events.push({ e: 'pickup', p: p.id, k: 'spiderlily', x: pk.x, y: pk.y });
          } else if (pk.kind === 'dmgboost') {
            p.damageBoost = DAMAGE_BOOST_TICKS;
            g.events.push({ e: 'pickup', p: p.id, k: 'dmgboost', x: pk.x, y: pk.y });
          }
          g.pickups.splice(pi, 1);
          break;
        }
      }

      // Attack
      p.attacking = false;
      if (inp.attack) {
        const w = WEAPONS[p.weapon];
        if (g.tick - p.lastAttackTick >= w.fireRate) {
          p.lastAttackTick = g.tick;
          p.attacking = true;

          if (w.type === 'ranged' && p.ammo > 0) {
            p.ammo--;
            const pellets = w.pellets || 1;
            for (let i = 0; i < pellets; i++) {
              const spread = (Math.random() - 0.5) * (w.spread || 0) * 2;
              const angle = p.dir + spread;
              g.projectiles.push({
                x: p.x + Math.cos(angle) * (PLAYER_RADIUS + 4),
                y: p.y + Math.sin(angle) * (PLAYER_RADIUS + 4),
                dx: Math.cos(angle) * w.projSpeed,
                dy: Math.sin(angle) * w.projSpeed,
                damage: w.damage * (p.damageBoost > 0 ? 2 : 1),
                traveled: 0,
                maxRange: w.range,
                owner: p.id,
              });
            }
            g.events.push({ e: 'shoot', p: p.id, w: p.weapon, x: p.x, y: p.y });
          } else if (w.type === 'melee') {
            this.meleeHit(p, w);
            g.events.push({ e: 'melee', p: p.id, w: p.weapon, x: p.x, y: p.y });
          }
        }
      }

      // Teleport (Shift key)
      if (inp.teleport && p.teleports > 0 && !p._teleportCooldown) {
        p.teleports--;
        p._teleportCooldown = 15;  // 1 second cooldown
        const tx = p.x + Math.cos(p.dir) * TELEPORT_DISTANCE;
        const ty = p.y + Math.sin(p.dir) * TELEPORT_DISTANCE;
        // Find a valid position (step toward target, stop at obstacles)
        let finalX = p.x, finalY = p.y;
        for (let step = 1; step <= 12; step++) {
          const sx = p.x + Math.cos(p.dir) * (TELEPORT_DISTANCE * step / 12);
          const sy = p.y + Math.sin(p.dir) * (TELEPORT_DISTANCE * step / 12);
          if (!collidesObstacles(sx, sy, PLAYER_RADIUS)) {
            finalX = sx; finalY = sy;
          } else break;
        }
        p.x = finalX; p.y = finalY;
        g.events.push({ e: 'teleport', p: p.id, x: finalX, y: finalY });
      }
      if (p._teleportCooldown > 0) p._teleportCooldown--;
    }
  }

  // === Bot AI ===

  computeBotInput(bot) {
    const g = this.game;
    const inp = { up: false, down: false, left: false, right: false, attack: false };

    // --- Track progress to detect stuck (check every 15 ticks for meaningful vertical progress) ---
    bot._tickCount = (bot._tickCount || 0) + 1;
    if (!bot._checkY) { bot._checkY = bot.y; bot._stuckTicks = 0; }
    if (bot._tickCount % 15 === 0) {
      const verticalProgress = bot._checkY - bot.y;  // positive = moving up
      if (verticalProgress < 5) {
        bot._stuckTicks = (bot._stuckTicks || 0) + 15;
      } else {
        bot._stuckTicks = 0;
      }
      bot._checkY = bot.y;
    }

    // --- Find nearest zombie ---
    let nearZ = null, nearZD = Infinity;
    for (const z of g.zombies) {
      const d = dist(bot, z);
      if (d < nearZD) { nearZD = d; nearZ = z; }
    }

    // --- Fight or flee zombies ---
    if (nearZ && nearZD < 80) {
      const hasGoodWeapon = bot.weapon !== 'knife';
      const tooManyNearby = g.zombies.filter(z => dist(bot, z) < 120).length >= 3;

      // Flee if invulnerable (just respawned), outnumbered, or only have knife
      if (bot.invuln > 0 || tooManyNearby || (!hasGoodWeapon && nearZD > 40)) {
        // Run away — move opposite to zombie, prefer upward
        if (nearZ.x > bot.x) inp.left = true; else inp.right = true;
        inp.up = true;
        return inp;
      }

      const angle = Math.atan2(nearZ.y - bot.y, nearZ.x - bot.x);
      bot.dir = angle;
      inp.attack = true;
      if (nearZD < 35) {
        if (nearZ.x > bot.x) inp.left = true; else inp.right = true;
        if (nearZ.y > bot.y) inp.up = true; else inp.down = true;
      }
      return inp;
    }

    // --- Find nearest useful pickup ---
    let nearPk = null, nearPkD = Infinity;
    for (const pk of g.pickups) {
      const d = dist(bot, pk);
      // Want weapons if we have knife, hp if hurt, speed always nice
      let dominated = false;
      if (pk.kind === 'weapon' && bot.weapon !== 'knife') dominated = true;
      if (pk.kind === 'hp' && bot.hp > 70) dominated = true;
      if (dominated) continue;
      if (d < nearPkD) { nearPkD = d; nearPk = pk; }
    }

    // Grab nearby pickup (but don't detour too far)
    if (nearPk && nearPkD < 200) {
      this.botMoveToward(bot, inp, nearPk.x, nearPk.y);
      return inp;
    }

    // --- Navigate toward safe zone using waypoints ---
    // Precomputed gap centers in horizontal walls (openings to move through)
    // Layer 4 (y~1120): gaps at x~0-250, x~800-1050, x~1550-2000
    // Layer 3 (y~840):  gaps at x~450-650, x~1050-1250
    // Layer 2 (y~560):  gaps at x~0-200, x~750-950
    // Layer 1 (y~280):  gaps at x~650-850, x~1350-1550
    // Each waypoint: {x, y} — the center of a gap, slightly above the wall

    // Recalculate waypoints when safe zone is revealed
    if (g.safeZoneRevealed && !bot._routedToSafeZone) {
      bot._waypoints = null;
      bot._waypointIdx = undefined;
      bot._routedToSafeZone = true;
    }

    if (!bot._waypoints || bot._waypointIdx === undefined) {
      bot._waypoints = this.computeBotWaypoints(bot);
      bot._waypointIdx = 0;
    }

    const wps = bot._waypoints;
    let wpIdx = bot._waypointIdx;

    // Skip waypoints we've already passed (bot is above them)
    while (wpIdx < wps.length && bot.y < wps[wpIdx].y + 30) {
      wpIdx++;
    }
    bot._waypointIdx = wpIdx;

    if (wpIdx < wps.length) {
      const wp = wps[wpIdx];
      this.botMoveToward(bot, inp, wp.x, wp.y);
    } else {
      // Past all waypoints — head to actual safe zone center
      const sz = g.actualSafeZone;
      const szCx = sz.x + sz.w / 2;
      this.botMoveToward(bot, inp, szCx, 60);
    }

    // --- Stuck recovery ---
    if (bot._stuckTicks >= 15) {
      inp.up = false; inp.down = false; inp.left = false; inp.right = false;

      if (bot._stuckTicks >= 60) {
        // Very stuck — recalculate waypoints via a different gap
        bot._waypoints = this.computeBotWaypoints(bot);
        bot._waypointIdx = 0;
        bot._stuckTicks = 0;
        bot._checkY = bot.y;
      } else if (bot._stuckTicks >= 30) {
        // Go backward and sideways to get unstuck
        inp.down = true;
        inp[Math.random() < 0.5 ? 'left' : 'right'] = true;
      } else {
        // Try sideways only to slide along the wall toward a gap
        inp[Math.random() < 0.5 ? 'left' : 'right'] = true;
      }
    }

    return inp;
  }

  botMoveToward(bot, inp, tx, ty) {
    const dx = tx - bot.x;
    const dy = ty - bot.y;
    const threshold = 8;
    if (dx < -threshold) inp.left = true;
    else if (dx > threshold) inp.right = true;
    if (dy < -threshold) inp.up = true;
    else if (dy > threshold) inp.down = true;
  }

  computeBotWaypoints(bot) {
    // Gap openings in each horizontal wall layer (bottom to top)
    const layers = [
      { y: 1120, gaps: [ {x0:20, x1:240}, {x0:810, x1:1040}, {x0:1560, x1:1980} ] },
      { y: 840,  gaps: [ {x0:460, x1:640}, {x0:1060, x1:1240} ] },
      { y: 560,  gaps: [ {x0:20, x1:190}, {x0:760, x1:940} ] },
      { y: 280,  gaps: [ {x0:660, x1:840}, {x0:1360, x1:1540} ] },
    ];

    const wps = [];
    let curX = bot.x;
    for (const layer of layers) {
      if (bot.y < layer.y) continue;
      // Pick gap closest to current trajectory (with randomness for variety)
      let bestGap = null, bestScore = Infinity;
      for (const gap of layer.gaps) {
        const cx = (gap.x0 + gap.x1) / 2;
        const score = Math.abs(curX - cx) + Math.random() * 200;
        if (score < bestScore) { bestScore = score; bestGap = gap; }
      }
      if (bestGap) {
        const margin = 30;
        const gx = bestGap.x0 + margin + Math.random() * Math.max(0, bestGap.x1 - bestGap.x0 - margin * 2);
        wps.push({ x: gx, y: layer.y - 30 });
        curX = gx;
      }
    }
    // Safe zone approach: horizontal wall at y=150 with gaps at x: 350-500, 800-950, 1250-1400, 1700-1850
    // Vertical walls at x: 250, 550, 850, 1150, 1450, 1750 (y: 0-150) create corridors:
    //   0-250, 274-550, 574-850, 874-1150, 1174-1450, 1474-1750, 1774-2000
    // Horizontal wall at y=150 gaps + vertical corridor walls (y: 0-150)
    // Corridors: 0-200, 224-620, 644-1020, 1044-1420, 1444-1800, 1824-2000
    // Each gap leads into exactly one corridor:
    //   Gap 0-120 → corridor 0-200
    //   Gap 350-500 → corridor 224-620
    //   Gap 750-900 → corridor 644-1020
    //   Gap 1150-1300 → corridor 1044-1420
    //   Gap 1550-1700 → corridor 1444-1800
    //   Gap 1900-2000 → corridor 1824-2000
    const gapToCorridor = [
      { gap: {x0:20, x1:110}, corr: {x0:20, x1:190} },
      { gap: {x0:360, x1:490}, corr: {x0:234, x1:610} },
      { gap: {x0:760, x1:890}, corr: {x0:654, x1:1010} },
      { gap: {x0:1160, x1:1290}, corr: {x0:1054, x1:1410} },
      { gap: {x0:1560, x1:1690}, corr: {x0:1454, x1:1790} },
      { gap: {x0:1910, x1:1980}, corr: {x0:1834, x1:1980} },
    ];

    const g = this.game;
    let targetX;
    if (g && g.safeZoneRevealed) {
      const sz = g.actualSafeZone;
      targetX = sz.x + sz.w / 2;
    } else {
      targetX = 200 + Math.random() * (MAP.width - 400);
    }

    // Find the corridor that overlaps the target, then use its gap
    let best = gapToCorridor[0], bestDist = Infinity;
    for (const gc of gapToCorridor) {
      const cx = (gc.corr.x0 + gc.corr.x1) / 2;
      if (targetX >= gc.corr.x0 && targetX <= gc.corr.x1) { best = gc; break; }
      const d = Math.abs(targetX - cx);
      if (d < bestDist) { bestDist = d; best = gc; }
    }

    // Waypoint through the gap
    if (bot.y > 150) {
      const gx = best.gap.x0 + 20 + Math.random() * Math.max(0, best.gap.x1 - best.gap.x0 - 40);
      wps.push({ x: gx, y: 140 });
    }

    // Waypoint inside the corridor heading to safe zone
    const corrCx = (best.corr.x0 + best.corr.x1) / 2;
    const destX = g && g.safeZoneRevealed
      ? Math.max(best.corr.x0 + 20, Math.min(best.corr.x1 - 20, g.actualSafeZone.x + g.actualSafeZone.w / 2))
      : corrCx;
    wps.push({ x: destX, y: 50 });

    return wps;
  }

  meleeHit(player, weapon) {
    const g = this.game;
    for (const z of g.zombies) {
      const d = dist(player, z);
      if (d > weapon.range + ZOMBIE_TIERS[z.tier].radius) continue;
      const angle = Math.atan2(z.y - player.y, z.x - player.x);
      const diff = Math.abs(normalizeAngle(angle - player.dir));
      if (diff < Math.PI / 2.5) {
        const dmgMult = player.damageBoost > 0 ? 2 : 1;
        z.hp -= weapon.damage * dmgMult;
        if (z.hp <= 0) {
          g.events.push({ e: 'zkill', x: z.x, y: z.y, tier: z.tier });
          g.zombieSpawnTimer = Math.max(0, g.zombieSpawnTimer - 20);  // delay next wave
        }
      }
    }
    g.zombies = g.zombies.filter(z => z.hp > 0);
  }

  updateProjectiles() {
    const g = this.game;
    const alive = [];
    for (const proj of g.projectiles) {
      proj.x += proj.dx;
      proj.y += proj.dy;
      proj.traveled += Math.sqrt(proj.dx * proj.dx + proj.dy * proj.dy);

      // Out of range or hit obstacle
      if (proj.traveled > proj.maxRange || collidesObstacles(proj.x, proj.y, 3)) continue;

      // Hit zombie?
      let hit = false;
      for (let i = g.zombies.length - 1; i >= 0; i--) {
        const z = g.zombies[i];
        if (dist(proj, z) < ZOMBIE_TIERS[z.tier].radius + 4) {
          z.hp -= proj.damage;
          g.events.push({ e: 'zhit', x: z.x, y: z.y });
          if (z.hp <= 0) {
            g.events.push({ e: 'zkill', x: z.x, y: z.y, tier: z.tier });
            g.zombieSpawnTimer = Math.max(0, g.zombieSpawnTimer - 20);  // delay next wave
            g.zombies.splice(i, 1);
          }
          hit = true;
          break;
        }
      }
      if (!hit) alive.push(proj);
    }
    g.projectiles = alive;
  }

  updateZombies() {
    const g = this.game;
    const activePlayers = Object.values(g.players).filter(p => p.alive && !p.escaped);
    if (activePlayers.length === 0) return;

    for (const z of g.zombies) {
      // Find nearest player NOT in a shelter
      let nearest = null;
      let nearestDist = Infinity;
      for (const p of activePlayers) {
        if (insideShelter(p.x, p.y)) continue;  // Zombies can't target sheltered players
        const d = dist(z, p);
        if (d < nearestDist) { nearestDist = d; nearest = p; }
      }
      if (!nearest) continue;

      const tier = ZOMBIE_TIERS[z.tier];

      // Stagger countdown (Sprinters pause after attacking)
      if (z.stagger > 0) z.stagger--;

      // Attack if close enough (not in shelter, not fleeing from spider lily)
      const nearestHasLily = nearest.spiderLily > 0 && nearestDist < SPIDER_LILY_RADIUS;
      if (nearestDist < tier.radius + PLAYER_RADIUS + 4 && !insideShelter(z.x, z.y) && !nearestHasLily) {
        if (g.tick - z.lastAttackTick >= tier.attackRate) {
          z.lastAttackTick = g.tick;
          if (nearest.invuln <= 0 && nearest.invincible <= 0) {
            nearest.hp -= tier.damage;
            g.events.push({ e: 'phurt', p: nearest.id, x: nearest.x, y: nearest.y });
            if (nearest.hp <= 0) {
              nearest.alive = false;
              nearest.hp = 0;
              nearest.deaths++;
              nearest.respawnTimer = RESPAWN_TICKS;
              g.events.push({ e: 'pdeath', p: nearest.id, x: nearest.x, y: nearest.y });
            }
          }
          // Sprinters stagger after each attack
          if (tier.staggerTicks) {
            z.stagger = tier.staggerTicks;
          }
        }
      }

      // Check if any nearby player has Blue Spider Lily — flee if so
      let fleeing = false;
      let fleeAngle = 0;
      for (const p of activePlayers) {
        if (p.spiderLily > 0 && dist(z, p) < SPIDER_LILY_RADIUS) {
          fleeAngle = Math.atan2(z.y - p.y, z.x - p.x);  // away from player
          fleeing = true;
          break;
        }
      }

      // Move
      const speed = z.stagger > 0 ? tier.speed * 0.15 : tier.speed;
      const moveAngle = fleeing ? fleeAngle : Math.atan2(nearest.y - z.y, nearest.x - z.x);
      const fleeSpeed = fleeing ? speed * 1.5 : speed;  // flee faster
      const mx = Math.cos(moveAngle) * fleeSpeed;
      const my = Math.sin(moveAngle) * fleeSpeed;

      const canMove = (nx, ny) => !collidesObstacles(nx, ny, tier.radius) && !insideShelter(nx, ny);

      if (canMove(z.x + mx, z.y + my)) {
        z.x += mx; z.y += my;
      } else if (canMove(z.x + mx, z.y)) {
        z.x += mx;
      } else if (canMove(z.x, z.y + my)) {
        z.y += my;
      } else {
        const jx = (Math.random() - 0.5) * tier.speed * 2;
        const jy = (Math.random() - 0.5) * tier.speed * 2;
        if (canMove(z.x + jx, z.y + jy)) {
          z.x += jx; z.y += jy;
        }
      }
    }
  }

  spawnZombies() {
    const g = this.game;
    const activePlayers = Object.values(g.players).filter(p => !p.escaped).length;
    const maxZombies = activePlayers * ZOMBIES_PER_PLAYER;
    if (g.zombies.length >= maxZombies) return;

    g.zombieSpawnTimer++;
    const sec = g.tick / TICK_RATE;
    let interval = sec < 8 ? 20 : sec < 20 ? 30 : sec < 35 ? 28 : sec < 50 ? 25 : 20;

    if (g.zombieSpawnTimer < interval) return;
    g.zombieSpawnTimer = 0;

    let t1 = 2, t2 = 0, t3 = 0, t4 = 0;
    if (sec >= 5)  { t1 = 2; t4 = 1; }
    if (sec >= 15) { t1 = 2; t2 = 1; t4 = 1; }
    if (sec >= 25) { t1 = 2; t2 = 2; t3 = 1; t4 = 2; }
    if (sec >= 40) { t1 = 2; t2 = 2; t3 = 2; t4 = 3; }

    // Middle spawn points — open areas between obstacles
    const middleSpawns = [
      { x: 750, y: 200 }, { x: 1400, y: 200 },
      { x: 400, y: 470 }, { x: 1250, y: 470 },
      { x: 550, y: 750 }, { x: 1150, y: 750 },
      { x: 850, y: 1000 }, { x: 1600, y: 1000 },
    ];

    const spawn = (tier) => {
      if (g.zombies.length >= maxZombies) return;
      const td = ZOMBIE_TIERS[tier];

      let x, y;
      // 40% chance to spawn in the middle, 60% from edges
      if (Math.random() < 0.4 && middleSpawns.length > 0) {
        const pt = middleSpawns[Math.floor(Math.random() * middleSpawns.length)];
        x = pt.x + (Math.random() - 0.5) * 60;
        y = pt.y + (Math.random() - 0.5) * 60;
        // Make sure it doesn't land on an obstacle
        if (collidesObstacles(x, y, td.radius)) {
          x = pt.x; y = pt.y;
        }
      } else {
        const side = Math.random() < 0.5 ? 0 : 1;
        x = side === 0 ? td.radius + 2 : MAP.width - td.radius - 2;
        y = 140 + Math.random() * (MAP.height - 280);
      }

      g.zombies.push({
        id: this.nextZId++,
        x, y,
        hp: td.hp, maxHp: td.hp,
        tier,
        lastAttackTick: -999,
        stagger: 0,
      });
    };

    for (let i = 0; i < t1; i++) spawn(1);
    for (let i = 0; i < t2; i++) spawn(2);
    for (let i = 0; i < t3; i++) spawn(3);
    for (let i = 0; i < t4; i++) spawn(4);
  }

  spawnPickups() {
    const g = this.game;
    const lastMinute = g.tick >= TICK_RATE * 120;  // last 60 seconds
    const interval = lastMinute ? 60 : PICKUP_RESPAWN_TICKS;   // ~4s vs ~10s
    const playerCount = Object.keys(g.players).length;
    const baseCap = Math.max(MIN_PICKUPS, playerCount * PICKUPS_PER_PLAYER);
    const cap = lastMinute ? baseCap * 2 : baseCap;

    g.pickupSpawnTimer++;
    if (g.pickupSpawnTimer >= interval && g.pickups.length < cap) {
      g.pickupSpawnTimer = 0;
      this.spawnPickup();
      // Extra pickup in last minute
      if (lastMinute) this.spawnPickup();
    }
  }

  checkSafeZone() {
    const g = this.game;

    // Reveal the safe zone after 30 seconds
    if (!g.safeZoneRevealed && g.tick >= SAFE_ZONE_REVEAL_TICKS) {
      g.safeZoneRevealed = true;
      g.events.push({ e: 'szReveal' });
    }

    // Players can only escape into the actual (narrow) safe zone
    const sz = g.actualSafeZone;
    for (const p of Object.values(g.players)) {
      if (!p.alive || p.escaped) continue;
      if (p.y - PLAYER_RADIUS <= sz.y + sz.h &&
          p.x >= sz.x && p.x <= sz.x + sz.w) {
        p.escaped = true;
        g.escapeOrder.push({ id: p.id, name: p.name });
        g.events.push({ e: 'escape', p: p.id });
      }
    }
  }

  checkGameOver() {
    const g = this.game;
    if (!g || g.phase !== 'playing') return;

    const allPlayers = Object.values(g.players);
    if (allPlayers.length === 0) {
      this.endGame();
      return;
    }

    const notEscaped = allPlayers.filter(p => !p.escaped);

    // All escaped
    if (notEscaped.length === 0) {
      this.endGame();
      return;
    }

    // Only one left and others escaped — they're last
    if (notEscaped.length === 1 && g.escapeOrder.length > 0) {
      const last = notEscaped[0];
      last.escaped = true;
      g.escapeOrder.push({ id: last.id, name: last.name });
      this.endGame();
      return;
    }

    // Time limit reached
    if (g.tick >= GAME_TIME_LIMIT) {
      this.endGame();
    }
  }

  endGame() {
    const g = this.game;
    g.phase = 'finished';
    if (this.gameInterval) {
      clearInterval(this.gameInterval);
      this.gameInterval = null;
    }

    const allPlayers = Object.values(g.players);
    const notEscaped = allPlayers.filter(p => !p.escaped);

    // If everyone escaped, last in escape order is the lead
    let lastPlayer = null;
    let reason = 'last_escape';

    if (notEscaped.length === 0 && g.escapeOrder.length > 0) {
      lastPlayer = g.escapeOrder[g.escapeOrder.length - 1];
    } else if (notEscaped.length > 0) {
      // Time ran out — pick from remaining players
      // Sort by: most deaths first, then lowest HP, then random
      // Sort so the worst performer ends up LAST (= standup lead)
      notEscaped.sort((a, b) => {
        if (a.deaths !== b.deaths) return a.deaths - b.deaths;  // fewest deaths first
        if (b.hp !== a.hp) return b.hp - a.hp;                  // highest HP first
        return Math.random() - 0.5;                              // random tiebreak
      });
      const loser = notEscaped[notEscaped.length - 1];
      // Add remaining players to escape order (losers)
      for (const p of notEscaped) {
        g.escapeOrder.push({ id: p.id, name: p.name, deaths: p.deaths, hp: p.hp, timeout: true });
      }
      lastPlayer = { id: loser.id, name: loser.name, deaths: loser.deaths };
      reason = 'timeout';
    }

    this.broadcast({
      type: 'gameOver',
      escapeOrder: g.escapeOrder,
      lastPlayer,
      reason,
      timeLimit: GAME_TIME_LIMIT / TICK_RATE,
    });

    setTimeout(() => {
      this.game = null;
      this.nextZId = 1;
      this.disconnected.clear();
      // Reassign host to first connected player
      const first = this.sessions.values().next().value;
      this.hostId = first ? first.id : null;
      this.broadcastLobby();
    }, 8000);
  }

  broadcastState() {
    const g = this.game;
    // Compress player data
    const players = {};
    for (const p of Object.values(g.players)) {
      players[p.id] = {
        x: Math.round(p.x), y: Math.round(p.y),
        hp: p.hp, maxHp: p.maxHp,
        weapon: p.weapon, ammo: p.ammo,
        alive: p.alive, escaped: p.escaped,
        name: p.name, color: p.color,
        dir: Math.round(p.dir * 100) / 100,
        atk: p.attacking,
        inv: p.invuln > 0,
        spd: p.speedBoost > 0,
        shield: p.invincible > 0,
        tp: p.teleports,
        lily: p.spiderLily > 0,
        dmg: p.damageBoost > 0,
        deaths: p.deaths,
        respawn: p.respawnTimer,
      };
    }

    const zombies = g.zombies.map(z => ({
      id: z.id,
      x: Math.round(z.x), y: Math.round(z.y),
      hp: z.hp, maxHp: z.maxHp,
      tier: z.tier,
    }));

    const projectiles = g.projectiles.map(pr => ({
      x: Math.round(pr.x), y: Math.round(pr.y),
    }));

    this.broadcast({
      type: 'state',
      tick: g.tick,
      players,
      zombies,
      projectiles,
      pickups: g.pickups,
      escapeOrder: g.escapeOrder,
      events: g.events,
      timeLeft: Math.max(0, Math.ceil((GAME_TIME_LIMIT - g.tick) / TICK_RATE)),
      safeZone: g.safeZoneRevealed ? g.actualSafeZone : null,
      safeZoneRevealIn: g.safeZoneRevealed ? 0 : Math.max(0, Math.ceil((SAFE_ZONE_REVEAL_TICKS - g.tick) / TICK_RATE)),
    });
  }
}
