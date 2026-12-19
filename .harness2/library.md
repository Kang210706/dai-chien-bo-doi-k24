# Harness² Improvement Library — Đại chiến bố đời K24

## 2026-12-19 — Online Movement Rubber-Banding & Choppy Jumps
- **Failure / Bottleneck:** Local movement online pulled `me.x` back toward stale server snapshots by `0.36` every packet, and CSP omitted gravity/platform integration while jumping. Also camera tracked `(minX + maxX) * 0.5` raw with instant `vx` snaps.
- **Winning Edit:** Reduced local drift blend to `0.14` (only when `drift < 65`), integrated `GRAVITY` + `ARENA_PLATFORMS` in client-side prediction (`src/App.tsx`), switched grounded movement to `1 - Math.exp(-26 * dt)` accel/decel (`src/game/engine.ts`), and added exponential camera damping (`src/game/renderer.ts`).
- **Evidence:** `node` probe confirmed smooth tick-1 acceleration (`accelVx1=147.7` instead of `420` snap) and `6/6` engine tests passed.
- **Reuse Rule:** Never blend local predicted positions toward delayed server packets above `~0.15` alpha when inputs are active; always run matching gravity/platform physics locally.

## 2026-12-19 — Duplicate Replacement Bug in `edit_file` on Repeated `ctx.restore(); }`
- **Failure / Bottleneck:** Replacing `ctx.restore();\n}` in `src/game/renderer.ts` matched the end of multiple functions simultaneously, causing `ReferenceError: p is not defined` or stray `drawUltCutIn` calls.
- **Winning Edit:** Always include unique surrounding lines inside `Target`, grep for the inserted symbol immediately after editing, and run a Node mock-canvas smoke test covering `renderMatchFrame`, `renderTitleIntroFrame`, and `renderFighterPortrait`.
- **Evidence:** Caught 4 stray `ultIntroTimer` blocks before pushing; smoke test passed across `1280x720` (`neon`) and `844x390` (`pasture`).
- **Reuse Rule:** Never use a generic closing brace pattern as an `edit_file` Target in multi-function canvas renderers, and always execute mock-canvas smoke tests before pushing.

## 2026-12-19 — Render Default Region Latency (>200ms from VN)
- **Failure / Bottleneck:** Render free service defaulted to Oregon (US West), producing `266–828ms` physical RTT despite Cloudflare edge in `SIN`.
- **Winning Edit:** Added `region: singapore` in `render.yaml`, recreated Web Service in Singapore, quantized server JSON snapshots, set `perMessageDeflate: false` + `socket.setNoDelay(true)`.
- **Evidence:** Live screenshot ping dropped from `243ms` to `54ms` on mobile (`PLZ39`).
- **Reuse Rule:** Always specify `region: singapore` in `render.yaml` upfront for Vietnam/SEA multiplayer apps because Render does not migrate existing services' regions.

## 2026-12-19 — Adaptive Graphics Tier + Per-Fighter Entrance Transitions
- **Failure / Bottleneck:** High visual polish (volumetric beams, 2x DPR, extra clouds) can drop FPS on budget phones, while plain round starts felt abrupt and local player blended into 2v2 crowds.
- **Winning Edit:** Added automatic FPS governor in `src/App.tsx` (`lowQuality` starts true on small/<=4-core devices and auto-triggers if rolling `avgDt > 0.022s`, capping DPR to `1.15x` and skipping volumetric beams/extra clouds). Added high-contrast golden hero pedestal + compass dots + rim aura oval around `localSlot`, cinema letterbox + spotlights on `renderTitleIntroFrame`, and 10 unique `renderEntranceTransition` intros.
- **Evidence:** `node` smoke-test ran all 10 fighter entrances (`0.25` & `0.8` progress across `1280x720` and `844x390`), both quality tiers, and `6/6` unit tests passed.
- **Reuse Rule:** Pair high-craft canvas overlays with a zero-config rolling-FPS quality tier so desktop gets cinema polish while budget phones stay locked at 60fps.
