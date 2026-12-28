# Magic Athlete But Pokémon (Alolan Athlete 3D)

Online multiplayer **Three.js 3D tabletop** adaptation of **Alolan Athlete** (Pokémon-themed Magical Athlete inspired by Peebr_Koifish), built as a TypeScript npm-workspaces monorepo (`shared`, `server`, `client`).

## Features

- **Full Three.js 3D Tabletop (`client/src/three/`)**
  - Lush procedural tropical grass tabletop with real-time sunlight shadows, smooth `OrbitControls` (drag to orbit, scroll to zoom, right-drag to pan), and instant camera presets (**Table**, **Board**, **Follow**, **Seats**).
  - **4 Swappable 3D Alola Island Boards + Animated 3D Landmarks** — Active island sits center-stage with animated 3D landmarks (swaying Melemele palms, Akala Wela Volcano with rising smoke, Ula'ula Mount Lanakila & spinning Hokulani Observatory, Poni Ancient Altar & levitating Z-Aura crystal) while the other 3 islands sit staged along the back edge.
  - **Animated 3D Pokémon Standee Meeples** — Upright Pokémon standees on player-colored 3D bases with parabolic tile-to-tile hop arcs, **FAINT!** tip-over + spinning dizzy stars, and **3D Podium** victory hops.
  - **3D Physical Dice, Medal Stacks & Z-Crystals** — Color-matched 3D dice tumble and land pip-accurate on the table, alongside gleaming Gold/Silver medal stacks, glowing Z-Crystal clusters, and player seats with starburst-backed hand cards and raycast-clickable face-up cards.
- **All 4 Alola Island Boards (`shared/src/tracks.ts`)**
  - **Melemele Mile** — 31-space pure-ability sprint with no track hazards.
  - **Akala Adventure** — Boost/knockback **Arrows**, **FAINT!** spaces, and **Z-Crystal (`+1`)** spaces.
  - **Ula'ula Uproar** — Branching route out of Start: gamble on the **Mountain (`6+ TO PASS`)** shortcut or take the scenic **Z-Crystal Trail**.
  - **Poni Pass** — Split canyon showdown between **Arrow Ridge** and **Faint Canyon**.
- **70 Alolan Pokémon Racers (`shared/src/racers.ts`)** — Alolan Raichu, Alolan Sandshrew, Alolan Muk, Alolan Persian, Alolan Dugtrio, Alolan Exeggutor, Alolan Ninetales, Alolan Vulpix, Alolan Rattata, Alolan Graveler, Hakamo-o, Rockruff, Cosmog, Lunala, Necrozma, Silvally, Tapu Koko, Magearna, Zeraora, Toxapex, Mimikyu, Pyukumuku, Wishiwashi, Mudsdale, Incineroar, Oranguru, Crabominable, Lurantis, Charjabug, Cutiefly, Bewear, Guzzlord, Primarina, Decidueye, Tsareena, and Comfey — with official high-res Pokémon artwork and pop-art card inspection zoom.
- **Authoritative Multiplayer & Smart Bots (`server/`)** — Express + Socket.io room server (`PORT=3001`), snake draft, secret race picks, smart bot AI (including branch & Mountain 6+ evaluation), Chaos Feed, Table Chat, and session rejoin.

## Project Structure

- `shared/` (`@magic-athlete-pokemon/shared`) — Graph-based branching race engine, 4 Alola Island boards, 70 Alolan Pokémon racers, and Vitest unit tests.
- `server/` (`@magic-athlete-pokemon/server`) — Express + Socket.io authoritative room server, bot AI, and Vitest tests.
- `client/` (`@magic-athlete-pokemon/client`) — React 18 + Three.js + Vite + Tailwind CSS 3D tabletop client.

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
