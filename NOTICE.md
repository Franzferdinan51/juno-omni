# NOTICE — asset and code provenance

Avatar models, motion clips, and the avatar player code in this repository
were copied on 2026-12-30 from **DuckBot-Omni-Test**
(https://github.com/Franzferdinan51/DuckBot-Omni-Test), a companion project
by the same owner, at the owner's direction.

- Models (`web/public/avatars/`): VRoid Project (pixiv Inc.) sample avatars,
  CC0-1.0. See each folder's `avatar.json`, `README.md`, and `SHA256SUMS`.
- Motion clips (`web/public/clips/duckbot-cc0/`): CC0-1.0. See the folder's
  `README.md` and `SHA256SUMS`.
- Player code (`web/src/avatar/`, `web/src/components/AvatarStage.tsx`,
  `web/src/lib/avatars.ts`): adapted from DuckBot-Omni-Test's web client.
  Local changes: the `dance` clip is registered and playable, window-global
  names were renamed to Juno Omni, and labels updated.
