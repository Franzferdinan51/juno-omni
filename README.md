# juno-omni

A real-time 3D avatar companion that runs from Duckets' phone, powered by an
omni model with true realtime duplex — **MiniCPM-o 5.5 first** (OpenBMB,
Apache-2.0). The avatar is **Juno**. Architecture and stack decisions live in
the project plan (`ARCHITECTURE.md`, kept with the project notes).

Status: avatar stage landed (models + motion clips + player). Voice/omni
transport is not wired yet — the speaking state currently runs on simulated
voice energy so the lip-sync layer can be exercised.

## Avatar assets

Copied 2026-12-30 from **DuckBot-Omni-Test** (Duckets + Hermes' companion
project) at Duckets' direction, and verified against the source SHA256SUMS
after copying. All models are VRoid Project (pixiv) sample avatars, CC0-1.0;
the motion clips are CC0-1.0.

**Models** (`web/public/avatars/<id>/model.vrm`, VRM 0.x):

| id | name | note |
|---|---|---|
| `vivi` | Vivi | **default** (the source app's default avatar) |
| `juno` | Juno | **Juno herself** — GLB sculpt (Hunyuan3D, Dec 2026), added Dec 30 at Duckets' order; static mesh, procedural idle, own stage component (JunoStage) |
| `dark-shibu` | Dark Shibu | switchable |
| `shibu` | Shibu | switchable |
| `shino` | Shino | switchable |
| `hair-male` | Hair Male | switchable |
| `victoria` | Victoria | switchable |

**Motion clips** (`web/public/clips/duckbot-cc0/*.json`, 30 fps JSON bone
clips in VRM 1.0 normalized space, played by `web/src/avatar/clipPlayer.ts`):

- State loops: `idle_a`, `idle_b`, `listen_a`, `listen_b`, `talk_calm_1`, `talk_animated_1`
- One-shots: `wave`, `bow`, `think`, `excited_bounce`, `dance`

`dance` shipped in the source clip folder but was never wired into the source
player; it is wired here as a one-shot gesture.

## Web stage

```sh
cd web
npm install
npm run dev      # http://127.0.0.1:5174
npm run build    # typecheck + production build
```

The test stage loads the default model, waves on ready, and offers model
switching, conversation-state loops (idle / listening / thinking / speaking),
and the gesture set.
