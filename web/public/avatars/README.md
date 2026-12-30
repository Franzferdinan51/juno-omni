# Bundled avatars

`catalog.json` lists every avatar shown in **Settings → Avatar**. Each avatar folder contains:

- `model.vrm` — the VRM 0.x model loaded by the browser
- `thumb.jpg` — 4:5 card thumbnail rendered from the real app stage
- `avatar.json` — source URL, embedded VRM metadata, SHA-256, license evidence
- `SHA256SUMS` — checksum for `model.vrm`
- `README.md` — short attribution note

## Included avatars

| id | Name | Look | License |
| --- | --- | --- | --- |
| `vivi` | Vivi | Warm, classic VRoid companion | CC0 1.0 |
| `shibu` | Shibu | Short-hair student with an orange ribbon | CC0 1.0 |
| `victoria` | Victoria | Blonde idol in frilly pink | CC0 1.0 |
| `shino` | Shino | Calm senior with a blue ribbon | CC0 1.0 |
| `dark-shibu` | Dark Shibu | Purple bob, midnight floral dress | CC0 1.0 |
| `hair-male` | Hair Male | Easygoing hoodie guy | CC0 1.0 |

All six are VRoid Project (pixiv Inc.) sample models. Vivi came from VRoid Hub via `madjin/vrm-samples`; the other five were fetched from the `madjin/vrm-samples` mirror at commit `e16eb187100149a315ad92c3c9968f1d5baa6c7d`. Embedded VRM metadata reports `licenseName: CC0`, and the VRoid FAQ lists the beta sample models and HairSample models as CC0: https://vroid.pixiv.help/hc/en-us/articles/4402614652569

To add another avatar: create `<id>/model.vrm`, write `avatar.json`, render a 4:5 `thumb.jpg` from the app, add the entry to `catalog.json`, then run `npm run verify:avatars`.
