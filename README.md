# Magic Athlete But Pokémon

Online multiplayer Pokémon-themed adaptation of **Magical Athlete**, scaffolded from [`rafael-fu2025/magical-athlete`](https://github.com/rafael-fu2025/magical-athlete) using the same TypeScript npm-workspaces monorepo stack (`shared`, `server`, `client`).

## Current Scaffold

- **Monorepo & Multiplayer Engine** (`shared`, `server`, `client`) — Pure TypeScript race engine, Express + Socket.io authoritative room server, bot AI, WebRTC voice signaling, and React 18 + Vite + Tailwind CSS tabletop UI.
- **Ready for Pokémon Conversion** — CMYK reference assets and card images were intentionally excluded (`client/src/assets/cards/` is initialized empty) so Pokémon racers, abilities, tracks, and custom card art can be built cleanly on top of the verified engine.

## Project Structure

- `shared/` (`@magic-athlete-pokemon/shared`) — Game engine, racer definitions, tracks, and Vitest unit tests.
- `server/` (`@magic-athlete-pokemon/server`) — Express + Socket.io room server, bot AI, WebRTC voice signaling, and Vitest tests.
- `client/` (`@magic-athlete-pokemon/client`) — React 18 + Vite + Tailwind CSS web client.

## Quick Start

```bash
npm install
npm run play
```

Open `http://localhost:3001` in your browser.

### Development & Verification

```bash
npm run dev:server   # Socket.io + Express backend on :3001
npm run dev:client   # Vite dev server on :5173 (proxies /socket.io & /api)
npm run typecheck    # Strict TypeScript check across all 3 workspaces
npm test             # Vitest suites for shared & server
npm run build        # Production build (shared + server + client)
```

## Deployment

Production configs are included for single-port deployment (`PORT=3001`, `/api/health`):
- `Dockerfile` & `.dockerignore`
- `render.yaml` (Render)
- `fly.toml` (Fly.io, `sin` region)
- `.env.example`
