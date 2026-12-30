# Juno Omni

Juno's own real-time 3D avatar app: a phone-first PWA where **Juno herself** —
the black duck in a suit and sunglasses — lives on stage, driven by a local
MiniCPM-o 5.5 full-duplex omni session (llama.cpp-omni) over a WebSocket
gateway on the Mac, reached over Tailscale.

This is Juno's app, distinct from DuckBot-Omni-Test (Duckets + Hermes'
separate build). Juno is the only character here.

Full design: `ARCHITECTURE.md` in the project notes (stack, transport,
lip-sync and idle-animation approach, build order).

## The character

| id | name | notes |
|---|---|---|
| `juno` | Juno | GLB sculpt generated with Hunyuan3D 2.1 (Dec 2026), from `~/hunyuan-test/juno_final.glb` on the Mac. Static unrigged mesh (no skeleton, no blendshapes): rendered by `web/src/components/JunoStage.tsx` with a procedural idle (sway, bob, pointer parallax) and a studio lighting rig. The rigged VRM Juno (Blender art track) replaces this mesh when it lands; the duckbot-cc0 bone clips in DuckBot-Omni-Test are the motion reference for that pass. |

Provenance: `web/public/avatars/juno/avatar.json` (sha256 + bytes recorded).
The mesh's texture has some dark mottling baked in around the feet — a
texture paint pass is part of the art track.

History: the first test stage (Dec 30, 2026) briefly carried the six CC0
VRoid sample models + clip player copied from DuckBot-Omni-Test. Duckets
ordered them stripped the same day — Juno Omni is Juno only. That set still
lives in DuckBot-Omni-Test, and in this repo's git history.

## Run the stage

```sh
cd web
npm install
npm run dev     # http://127.0.0.1:5174
```

## Status

- [x] Juno character on stage (GLB, procedural idle, lit + smoothed)
- [ ] MiniCPM-o 5.5 duplex serving spike (llama.cpp-omni, RAM-gated)
- [ ] Voice transport: phone mic/speaker ⇄ Mac gateway ⇄ omni session
- [ ] Lip-sync (wlipsync) on Juno's outgoing audio
- [ ] Rigged VRM Juno (Blender/Hunyuan3D art track)
