# Development Notes

## Camera Perspectives

### Option 1: Over-Shoulder (right side)

**Offset from Titan center:**
- X: 20m right
- Y: 35m up (waist height)
- Z: 70m behind

**Look-at point offset from Titan center:**
- X: 0m (centered)
- Y: 35m up (mid-torso)
- Z: 80m ahead

**Notes:** Titan visible from behind-right, crosshair looks past head toward targets. Good for precise aiming.

### Option 2: Commander's View (Current)

**Offset from Titan center:**
- X: 0m (centered)
- Y: 120m up (over twice Titan height)
- Z: 80m behind

**Look-at point offset from Titan center:**
- X: 0m (centered)
- Y: 10m up (near ground)
- Z: 30m ahead

**Notes:** High tactical view looking down at ~55° angle. Titan and surrounding battlefield visible. Similar to MechWarrior/RTS hybrid.

### Shared Behavior
- Camera orbits based on aim direction (mouse/touch), not body heading
- Smooth position follow: exponential interpolation factor 8
- Smooth look-at follow: exponential interpolation factor 12
- Camera Y clamped to minimum 5m above ground

**File:** src/camera/ChaseCamera.ts
