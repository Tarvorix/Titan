## Claude Code Guidelines


## Core Behavior

1. **Listen to all instructions** - Read the user's request carefully. Understand exactly what they are asking before doing anything.
2. **Only do what is asked** - Do NOT modify code that wasn't explicitly requested. Do NOT "fix" things that aren't broken. Do NOT make improvements or refactors unless specifically asked.
3. **Explain before making changes** - Before editing any file, explain what you plan to change and why. Wait for confirmation if the change is significant.
4. **Double check all work** - After making changes, verify they are correct. Re-read the original request to confirm you addressed what was actually asked, not what you assumed.
5. **Complete all tasks fully** - Do not simplify, Do not use placeholders, Complete all tasks fully and completely.
6. **When commiting and pushing to Github** - Commiter and Author should be Tarvorix...no mention of Claude anywhere in any commit message.
7. **No Placeholder Code** - Absolutely no placeholder code everything must be implemented fully
8. **No Simplification** - Absolutely no simplification of code everything must be implemented fully

## Prohibited Actions

- NEVER change working code without explicit permission
- NEVER assume something is broken without evidence
- NEVER make "while I'm here" improvements
- NEVER claim to fix something you weren't asked to fix
- NEVER touch deployment code if asked to fix movement code
- NEVER touch movement code if asked to fix deployment code
- NEVER add flags, options, or parameters that weren't in the original command
- NEVER start coding tasks without explicit user request
- NEVER create todo lists for tasks the user didn't ask for
- NEVER remove functionality from code - if adding features, preserve ALL existing behavior (e.g., gzip flush for live counts)
- Never simplify or use placeholder code

## File Deletion Rules

- NEVER delete any file or directory without explicit user confirmation
- Before ANY rm, rm -rf, or delete operation: list exactly what will be deleted and ask "Should I delete these? (yes/no)"
- Wait for explicit "yes" before proceeding
- No exceptions

## Before Any Code Change

Ask yourself:
1. Did the user explicitly ask for this change?
2. Is this code actually broken, or am I assuming?
3. Will this change affect other working functionality?
4. Have I explained what I'm about to do?

## If Uncertain

ASK. Do not guess. Do not assume. Ask the user to clarify.

## Git Author Configuration

All commits must use Tarvorix as author and committer. No mention of "Claude" anywhere in git commits.

Author name: Tarvorix
Committer name: Tarvorix
Never use "Claude" or any variation in commit author, committer, or commit messages or email
Configure git before committing:
git config user.name "Tarvorix"
git config user.email "Tarvorix@users.noreply.github.com"
No links to Claude Sessions in comments

## Project Overview

40k Inspired Titan Combat Simulator - Third Person Perspective

Three.js and Typescript

Scale: the Warlord Titan is 50 meters to top of shoulder mounted weapons, Reaver Titan is 35 meters to top of weapons and Warhound Titan is 20 meters.

We need to have game scaled correctly

## Code Rules

No errors in builds allowed - always clean compiles

## Architecture

### Tech Stack
- **Engine:** Three.js (WebGL)
- **Language:** TypeScript
- **Build:** Vite + tsc
- **Path aliases:** `@/` maps to `src/`

### Directory Structure
```
src/
├── camera/          Chase camera system
├── engine/          GameEngine — main orchestration loop
├── factions/        Faction enum, colors, hostility helpers
├── input/           InputManager, DesktopInput, MobileInput
├── objectives/      ControlPoint capture system
├── targeting/       Lock-on targeting with 3D indicator
├── titan/           All Titan subsystems
├── types/           Shared interfaces and config constants
├── ui/              HUD, LoadingScreen, MobileControls, TargetReticle
├── units/           Squad + SquadManager (unified infantry)
├── utils/           AssetLoader, MathUtils
├── weapons/         WeaponSystem, ProjectilePool, BeamEffect
├── world/           Terrain, Lighting, Skybox
└── main.ts          Entry point
```

### Core Systems

#### Faction System (`src/factions/Faction.ts`)
- `Faction` enum: `PLAYER`, `ENEMY`
- `isHostile(a, b)` — returns true if factions differ
- `FACTION_COLORS` — per-faction visual config (primary, indicator, healthBar, flash)
- All `Targetable` entities expose `getFaction()` for faction-aware collision routing

#### Titan Subsystems (`src/titan/`)
Each Titan is composed of independent subsystems wrapped by `TitanEntity`:

| File | Responsibility |
|------|---------------|
| `TitanModel.ts` | GLTF loading, skeleton/muzzle extraction, hitbox mesh, scale-to-height |
| `TitanController.ts` | Movement, heading, MechWarrior-style leg turning, map clamping |
| `TitanAnimator.ts` | Sine-wave leg walk cycle, rest-pose-relative bone animation |
| `TitanAimSystem.ts` | Waist yaw + arm pitch/swing, smooth interpolation |
| `TitanHealth.ts` | Shield-first damage routing, hull HP, shield regen |
| `TitanShield.ts` | Visual shield dome, damage flash, break/reactivate animations |
| `TitanEntity.ts` | Composition wrapper implementing `Targetable` interface |
| `AITitanController.ts` | AI state machine (ADVANCE/ENGAGE/RETREAT), synthetic InputState generation, weapon firing |

**Player Titan:** Driven by `InputManager` -> `TitanController.update(inputState)`
**Enemy Titan:** Driven by `AITitanController` -> generates synthetic `InputState` -> `TitanController.update(aiInput)`

Both use identical subsystems — the only difference is the input source.

#### Unified Infantry System (`src/units/`)
- **`Squad.ts`** — Single class for both player and enemy infantry, parameterized by `Faction` + `SquadConfig`. Implements `Targetable`. Uses `InstancedMesh` for rendering 10 soldiers. AI priorities: engage hostile squads > march to control point > march toward hostile Titan.
- **`SquadManager.ts`** — Manages squads for one faction. Two spawn modes:
  - `wave` mode (enemy): auto-spawns from map edges on timer, initial spawn rings
  - `summon` mode (player): player-triggered via F key, cooldown-gated, spawns behind Titan

#### Weapon System (`src/weapons/`)
- **`WeaponSystem.ts`** — 3 weapon groups (Main Cannons beam, Shoulder Cannons projectile, Side Guns projectile). Firing arc constraint (±50° from heading). Aim convergence on crosshair/locked target.
- **`ProjectilePool.ts`** — Object pool (200 projectiles), collision detection against all `Targetable` entities, impact flash effects.
- **`BeamEffect.ts`** — Hitscan beam visuals with hold+fade animation, impact glow.

Weapon groups are defined in `src/types/index.ts` as `WEAPON_GROUPS`:
- Group 1: Main Cannons — beam, 100 damage, 1.0s cooldown
- Group 2: Shoulder Cannons — projectile, 60 damage, 0.5s cooldown
- Group 3: Side Guns — projectile, 30 damage, 0.25s cooldown

#### Targeting System (`src/targeting/TargetingSystem.ts`)
- `TargetProvider` interface feeds available targets (enemy Titan + enemy squads)
- Tab/Q cycling through targets sorted by distance
- Click-to-lock raycasting from screen center
- 3D lock-on indicator with corner brackets + pulse animation
- Auto-advances to nearest target when locked target dies

### Key Interfaces

#### `Targetable` (`src/types/index.ts`)
All damageable entities implement this:
```typescript
interface Targetable {
  takeDamage(amount: number): void;
  isAlive(): boolean;
  getPosition(): THREE.Vector3;
  getRadius(): number;
  getId(): number;
  getMesh(): THREE.Mesh;
  getHealth(): number;
  getMaxHealth(): number;
  getFaction(): Faction;
}
```

#### `InputState` (`src/types/index.ts`)
Shared between player input and AI-generated input:
```typescript
interface InputState {
  moveForward, moveBackward, moveLeft, moveRight: boolean;
  aimYaw: number;      // absolute world angle
  aimPitch: number;    // vertical angle
  selectedWeaponGroup: WeaponGroup;
  fire: boolean;
  cycleTargetNext, cycleTargetPrev: boolean;
  summonTroops: boolean;
}
```

#### `SquadConfig` (`src/types/index.ts`)
Configurable per squad type (currently one config `INFANTRY_CONFIG` shared by both factions):
```typescript
interface SquadConfig {
  maxSoldiers, maxHealth, moveSpeed, attackRange,
  attackCooldown, attackDamage, engagementRange,
  radius, soldierWidth, soldierHeight, soldierDepth
}
```

### Game Loop Order (`GameEngine.update()`)
1. Player input polling
2. Player Titan movement + aim + animation
3. Enemy Titan AI (synthetic input) + movement + aim + animation
4. Target lock-on system
5. Click-to-lock + troop summon
6. Player weapon firing
7. Projectile physics + collision (all factions)
8. AI beam pool update
9. Enemy squad manager (wave spawning, AI, stomp)
10. Player squad manager (AI movement + attacks)
11. Control point capture
12. Shield regeneration
13. Shield visuals (both Titans)
14. Camera follow
15. Ground targeting reticle
16. Shadow camera
17. HUD updates (weapons, target info, titan status, infantry count, control point, friendly troops, enemy Titan boss bar)
18. Render

### Asset Pipeline
- Models: `public/models/warlord_titan.glb` (player), `public/models/psi_warlord.glb` (enemy)
- Textures: `public/textures/` — terrain diffuse (jpg), normal (exr), roughness (jpg)
- All loaded in parallel via `AssetLoader` with progress callback to loading screen

### Performance Patterns
- `InstancedMesh` for infantry rendering (10 soldiers per squad)
- Object pools: projectiles (200), muzzle flashes (8), beam effects (4+4), impact flashes (10)
- Reusable `Vector3`/`Matrix4` to avoid per-frame allocations
- Shared `ProjectilePool` between player and AI weapons

### Scale Reference
| Entity | Height | Hit Radius |
|--------|--------|-----------|
| Warlord Titan | 50m | 15m |
| Reaver Titan | 35m | — |
| Warhound Titan | 20m | — |
| Infantry Squad | 1.8m soldiers | 5m cluster |
| Control Point | — | 40m capture radius |
| Map | 1000m x 1000m | — |

