# 峡谷开蚌 · 江畔小镇 — Canyon Clam Town

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/luu15455a/canyon-clam-town/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/luu15455a/canyon-clam-town/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An open-world life-sim on the Zangke River canyon, built for the make.fun
**best-open-world-game-20261224-0000** contest. You live in a stilt-house
town on the south bank: gather glowing clams on the beach, crack them open
for pearls, fish from the dock, run your market stall, upgrade your
cottage, help the villagers, and cross the wind-and-rain bridge to the
north-bank village and golden rice terraces.

## The loop (first 60 seconds)

1. **Gather clams** on the river beach (E) — the shell cracks open in a
   close-up beat, then 1–3 pearl blind boxes: common 10 · pink 30 ·
   gold 80 · Huajiang-Bridge limited 300 coins at base price, with a
   gold-or-better pity every 6 pearls. At night the limited pearl is
   twice as likely.
2. **Fish** from the dock (E to cast, E on the bite, stop the needle in
   the green — dead centre is a perfect strike that pulls rarer fish) —
   four fish tiers up to the 180-coin River King.
3. **Sell** at the market pearl stall, where **prices drift every minute**
   (pearls peak at night, fish at dawn; the panel shows ▲/▼ trends, so
   timing your sale matters), then **upgrade your
   cottage** through three tiers: lantern yard → two-storey river house →
   golden Pearl Cottage.

## The open world

- A bend of the Zangke river between canyon walls: south-bank town with
  market square and lantern strings, north-bank village, stepped rice
  terraces, a seven-storey Cloud-Sea Pagoda, a waterfall with mist, a
  covered wooden wind-and-rain bridge with corridor benches, and a distant twin-tower suspension bridge
  in the eastern haze. Boats drift the river; egrets circle overhead.
- **Three villager quests**: deliver Granny's parcel across the bridge,
  gather glowing herbs on the terraces, earn the old fisher's rod.
- **Bamboo raft route**: a ferry raft sails the bend between four stops
  (Waterfall Ferry → Fishing Dock → Bridge Ferry → Pagoda Ferry); board
  with E when it docks, ride the river, hop off on the beach any time.
- **6 landmark check-ins** (market, wind-and-rain bridge, Cloud-Sea
  Pagoda, waterfall, terraces, Great Bridge viewpoint) with coin rewards.
- **12 river lanterns** hidden at landmarks to light, **14 achievements**,
  a labelled minimap with objective marker and guide beam, a compass, and
  a full-screen world map (M) showing the raft route, landmarks, lanterns
  and your current objective.
- **Day/night cycle** (4 minutes): dusk gilds the terraces, then the town
  lights its lanterns, windows glow and fireflies come out.
- Procedural WebAudio: river wash that follows you, birdsong by day,
  crickets by night, pentatonic plucks for pearls. Progress saves locally.

## Controls

WASD move · Shift run · Space jump · drag mouse to orbit · wheel zoom ·
E interact / board & leave the raft · M world map · H help.

## Play

Open `game/index.html` in a desktop browser — fully offline, no build
step, no network requests. Three.js is vendored under `game/vendor/`;
everything else is hand-written in `game/js/` (`util` heightfield,
`world` canyon & town, `actors` people & boats, `gameplay` economy &
quests, `main` sky, camera, minimap, audio). Or serve the folder with
any static server.

## Layout

- `game/index.html` + `game/js/*.js` — the game
- `main.ts` — entry program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via `vendor/makefun-game.ts` (kit copy, unchanged)
- `screenshots/` — real renders of the game (cover first)

## License

MIT — see `LICENSE`. Three.js is MIT-licensed by its authors.
