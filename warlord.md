# Warlord Titan — Three.js Reference

## Bone Names

```
root
├── pelvis (PART_Torso_Lower)
│   ├── spine (PART_Torso_Upper) ← WAIST
│   │   ├── arm_L (PART_Arm_L)
│   │   └── arm_R (PART_Arm_R)
│   ├── hip_L (PART_UpperLeg_L)
│   │   └── knee_L (PART_Knee_L)
│   │       └── shin_L (PART_LowerLeg_L)
│   └── hip_R (PART_UpperLeg_R)
│       └── knee_R (PART_Knee_R)
│           └── shin_R (PART_LowerLeg_R)
```

## Pivot Points

| Bone | Position | Parent |
|------|----------|--------|
| spine | (0, 0.32, 0.155) | pelvis |
| arm_L | (0.387, 0.399, 0.386) | spine |
| arm_R | (-0.387, 0.399, 0.386) | spine |

## Rotation Axes & Ranges

| Bone | Axis | Range | What It Does |
|------|------|-------|-------------|
| spine | Y | ±30° | Waist turn left/right |
| arm_L | X | ±20° | Tilt weapon up/down |
| arm_L | Y | ±20° | Swing weapon left/right |
| arm_R | X | ±20° | Tilt weapon up/down |
| arm_R | Y | ±20° | Swing weapon left/right |
| hip_L | X | ±10° | Leg forward/back |
| hip_R | X | ±10° | Leg forward/back |
| knee_L | X | 0–5° | Knee bend (forward only) |
| knee_R | X | 0–5° | Knee bend (forward only) |
| shin_L | X | ±3° | Foot follow-through |
| shin_R | X | ±3° | Foot follow-through |

## Load Model

```javascript
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
loader.load('warlord_titan.glb', (gltf) => {
    const model = gltf.scene;
    scene.add(model);

    const skeleton = {};
    model.traverse((child) => {
        if (child.isBone) skeleton[child.name] = child;
    });
});
```

## Walk Cycle

```javascript
function animateWalk(skeleton, time, speed = 1.0) {
    const t = time * speed;
    const deg = Math.PI / 180;

    // Left leg
    skeleton.hip_L.rotation.x  = -10 * deg * Math.sin(t);
    skeleton.knee_L.rotation.x =   5 * deg * Math.max(0, Math.sin(t));
    skeleton.shin_L.rotation.x =   3 * deg * Math.sin(t);

    // Right leg (offset π)
    skeleton.hip_R.rotation.x  = -10 * deg * Math.sin(t + Math.PI);
    skeleton.knee_R.rotation.x =   5 * deg * Math.max(0, Math.sin(t + Math.PI));
    skeleton.shin_R.rotation.x =   3 * deg * Math.sin(t + Math.PI);

    // Waist sway
    skeleton.spine.rotation.y  =   2 * deg * Math.sin(t);
}
```

## Aim Waist

```javascript
// Turn upper body to face target
skeleton.spine.rotation.y = angleInRadians;
```

## Aim Arms

```javascript
// Tilt down (positive X = down)
skeleton.arm_L.rotation.x = 10 * (Math.PI / 180);

// Swing left/right (Y axis)
skeleton.arm_L.rotation.y = -15 * (Math.PI / 180);

// Combine tilt + swing
skeleton.arm_L.rotation.x = tiltRadians;
skeleton.arm_L.rotation.y = swingRadians;
```

## Walk + Aim Combined

```javascript
function updateTitan(skeleton, clock) {
    const t = clock.getElapsedTime();

    // Walk legs
    const deg = Math.PI / 180;
    skeleton.hip_L.rotation.x  = -10 * deg * Math.sin(t);
    skeleton.knee_L.rotation.x =   5 * deg * Math.max(0, Math.sin(t));
    skeleton.shin_L.rotation.x =   3 * deg * Math.sin(t);
    skeleton.hip_R.rotation.x  = -10 * deg * Math.sin(t + Math.PI);
    skeleton.knee_R.rotation.x =   5 * deg * Math.max(0, Math.sin(t + Math.PI));
    skeleton.shin_R.rotation.x =   3 * deg * Math.sin(t + Math.PI);

    // Aim waist at target (overrides walk sway)
    skeleton.spine.rotation.y = waistTargetAngle;

    // Aim arms independently
    skeleton.arm_L.rotation.x = leftArmTilt;
    skeleton.arm_L.rotation.y = leftArmSwing;
    skeleton.arm_R.rotation.x = rightArmTilt;
    skeleton.arm_R.rotation.y = rightArmSwing;
}
```

## Quick Reference

- **Positive X rotation** = tilts down / leg back
- **Negative X rotation** = tilts up / leg forward
- **Positive Y rotation** = turns left
- **Negative Y rotation** = turns right
- **Arms inherit spine rotation** — aim is relative to waist
- **Knees only bend forward** — use `Math.max(0, sin(t))`
- **Walk speed** — multiply `t` by speed factor (0.5 = slow heavy, 2.0 = fast)

## Muzzle Points

Empties parented to bones. They move automatically with arm/waist rotation.

| Muzzle | Weapon | Parent Bone | World Position (at rest) |
|--------|--------|------------|--------------------------|
| MUZZLE_L | Main left arm cannon | arm_L | (0.384, -0.638, 0.380) |
| MUZZLE_R | Main right arm cannon | arm_R | (-0.384, -0.638, 0.380) |
| MUZZLE_SHOULDER_L | Left shoulder cannon | spine | (0.427, -0.268, 0.940) |
| MUZZLE_SHOULDER_R | Right shoulder cannon | spine | (-0.427, -0.268, 0.940) |
| MUZZLE_SIDE_L | Left side torso gun | spine | (0.595, -0.087, 0.505) |
| MUZZLE_SIDE_R | Right side torso gun | spine | (-0.595, -0.087, 0.505) |

### Access Muzzles

```javascript
const muzzles = {};
['MUZZLE_L', 'MUZZLE_R', 'MUZZLE_SHOULDER_L', 'MUZZLE_SHOULDER_R',
 'MUZZLE_SIDE_L', 'MUZZLE_SIDE_R'].forEach(name => {
    muzzles[name] = model.getObjectByName(name);
});
```

### Get Muzzle Position at Runtime

```javascript
function getMuzzleWorldPos(muzzle) {
    const pos = new THREE.Vector3();
    muzzle.getWorldPosition(pos);
    return pos;
}

function getMuzzleDirection(muzzle) {
    const pos = new THREE.Vector3();
    const parentPos = new THREE.Vector3();
    muzzle.getWorldPosition(pos);
    muzzle.parent.getWorldPosition(parentPos);
    return pos.clone().sub(parentPos).normalize();
}
```

### Fire Projectile

```javascript
function fireWeapon(muzzleName) {
    const muzzle = muzzles[muzzleName];
    const origin = getMuzzleWorldPos(muzzle);
    const direction = getMuzzleDirection(muzzle);

    const projectile = createProjectile();
    projectile.position.copy(origin);
    projectile.velocity = direction.multiplyScalar(PROJECTILE_SPEED);
    scene.add(projectile);
}

// Fire all weapons
function fireAll() {
    Object.keys(muzzles).forEach(name => fireWeapon(name));
}

// Fire by weapon group
function fireMainCannons() {
    fireWeapon('MUZZLE_L');
    fireWeapon('MUZZLE_R');
}

function fireShoulderCannons() {
    fireWeapon('MUZZLE_SHOULDER_L');
    fireWeapon('MUZZLE_SHOULDER_R');
}

function fireSideGuns() {
    fireWeapon('MUZZLE_SIDE_L');
    fireWeapon('MUZZLE_SIDE_R');
}
```
