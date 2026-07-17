# Zoombie Escape

A multiplayer browser game for picking the next daily standup lead. Players navigate a zombie-infested map to reach the safe zone — whoever escapes last leads the next standup.

**Live**: [https://zoombie-escape.kasasa-gc.workers.dev](https://zoombie-escape.kasasa-gc.workers.dev)

## How to Play

1. Open the link — enter your name and **Create Room**
2. Share the link with your team — they click your room to join
3. Host can **Add Bots** for absent team members (type their name)
4. Host clicks **Start Game**
5. Use **Arrow Keys** (or WASD) to move, **Spacebar** to attack
6. Pick up weapons, HP, and speed boosts scattered across the map
7. Navigate through obstacles, fight zombies, reach the **Safe Zone** at the top
8. **Last player to escape = next standup lead**

### Game Rules

- Everyone starts with a knife — find better weapons on the map
- Dying resets your weapon back to knife and respawns you at a random location
- 10 seconds of invulnerability after respawn
- Blue **shelter zones** are safe from zombies — use them to catch your breath
- **3-minute time limit** — if time runs out, the player with the most deaths is the lead (ties broken by lowest HP, then random)
- Max 12 players per room

### Zombie Types

| Type | Speed | HP | Damage | Behavior |
|------|-------|----|--------|----------|
| Walker | Slow | 50 | 10 | Basic shambler |
| Runner | Medium | 90 | 18 | Faster, tougher |
| Tank | Very slow | 180 | 30 | Huge, hits hard |
| Sprinter | Very fast | 35 | 15 | Charges in, staggers after attacking |

### Pickups

| Item | Effect |
|------|--------|
| Pistol, Shotgun, M14, Axe, Sword | Replaces current weapon (guns have limited ammo) |
| HP (green cross) | Restores 40 HP |
| Speed Boost (blue lightning) | 1.7x movement speed for 5 seconds |

## Cloudflare Services

| Service | Purpose |
|---------|---------|
| **Workers** | Routes HTTP/WebSocket requests, serves API endpoints |
| **Durable Objects** | `GameRoom` (game state + multiplayer) and `RoomDirectory` (lobby room listing) |
| **Workers Assets** | Serves static files (HTML, CSS, JS) |
| **WebSocket Pair** | Persistent connections between players and game rooms |

Runs on the free tier using `new_sqlite_classes` Durable Object migrations.

## Tech Stack

- **Server**: Vanilla JS on Cloudflare Workers (no Node.js, no frameworks)
- **Client**: Vanilla HTML/CSS/JS + Canvas 2D API (no game engine)
- **Audio**: Web Audio API — all sounds and music procedurally generated (no audio files)
- **Networking**: Native WebSockets (no Socket.io)
- **Build**: Wrangler CLI (no bundler/transpiler)
- **Zero runtime dependencies**

## Architecture

```
Browser (Client)                    Cloudflare Edge
+--------------+                   +------------------+
|  index.html  |                   |     Worker       |
|  style.css   |  <-- static ---  |  (routes + API)  |
|  game.js     |                   |                  |
|              |                   |  GET /api/rooms  |---> RoomDirectory DO
|  Canvas 2D   |                   |  POST /create    |      (singleton)
|  Web Audio   |                   |                  |
|              |  <-- WebSocket -> |  /api/ws/:roomId |---> GameRoom DO
|  Input ----->|--- send input     |                  |    (one per room)
|  Render <----|--  recv state     +------------------+
+--------------+
```

### Server Game Loop (15 ticks/second)

1. Process player inputs (real players from WebSocket, bots from AI)
2. Move players with collision detection (circle-rect, wall sliding)
3. Check pickup collisions (weapons, HP, speed)
4. Process attacks (projectiles for ranged, cone check for melee)
5. Update projectiles (move, hit detection, damage)
6. Update zombies (pathfinding, shelter avoidance, attack, Sprinter stagger)
7. Spawn zombie waves (escalating difficulty, edge + middle spawns)
8. Respawn pickups periodically
9. Check safe zone arrivals and game-over conditions
10. Broadcast compressed state + events to all clients

### Bot AI

- Waypoint navigation through pre-computed wall gap locations
- Stuck detection via vertical progress tracking with recovery (sidestep, backtrack, reroute)
- Flees when outnumbered, invulnerable, or unarmed
- Seeks weapon/HP pickups when needed

## Project Structure

```
zoombie-escape/
├── wrangler.toml          # Cloudflare config (account, DO bindings, migrations)
├── package.json           # wrangler as sole devDependency
├── src/
│   └── index.js           # Worker + GameRoom DO + RoomDirectory DO
└── public/
    ├── index.html          # Single page: lobby, game canvas, results
    ├── css/style.css       # Dark theme UI
    └── js/game.js          # Client: networking, input, rendering, audio
```

## Development

```bash
npm install
npm run dev        # local dev server at http://localhost:8787
```

## Deployment

```bash
npm run deploy     # deploys to Cloudflare Workers
```

Requires a Cloudflare account. Set `account_id` in `wrangler.toml` or the `CLOUDFLARE_ACCOUNT_ID` environment variable.
