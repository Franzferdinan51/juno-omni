# DuckBot Omni motion clips

A CC0 subset of the `annie-blender` motion clips from
[open-annie](https://github.com/rehan-remade/open-annie/tree/main/assets/clips),
re-packaged for DuckBot Omni's clip player.

- **License:** CC0 1.0 Universal — confirmed by `assets/clips/annie-blender/pack.json` in open-annie (`"license": "CC0-1.0"`)
- **Bundled:** `idle_a`, `idle_b`, `listen_a`, `listen_b`, `wave`, `think`,
  `talk_calm_1`, `talk_animated_1`, `excited_bounce`, `dance`, `bow`
- **Format:** compact JSON skeletons consumed by `web/src/avatar/clipPlayer.ts`

Verify the bundled bytes with `shasum -a 256 -c SHA256SUMS`.
