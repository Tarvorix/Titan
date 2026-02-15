import { InputState } from '@/types/index';
import { TitanModel } from '@/titan/TitanModel';
import { clampAngle, degToRad } from '@/utils/MathUtils';

export class TitanAimSystem {
  private titanModel: TitanModel;

  // Current smoothed aim delta values (added on top of rest pose)
  private currentWaistY = 0;
  private currentArmLX = 0;
  private currentArmLY = 0;
  private currentArmRX = 0;
  private currentArmRY = 0;

  // Limits from warlord.md
  private readonly waistYawLimit = degToRad(30);
  private readonly armTiltLimit = degToRad(20);
  private readonly armSwingLimit = degToRad(20);

  constructor(titanModel: TitanModel) {
    this.titanModel = titanModel;
  }

  update(inputState: InputState, titanHeading: number, deltaTime: number): void {
    const skeleton = this.titanModel.getSkeleton();
    if (!skeleton.spine) return;

    // Calculate aim relative to Titan's body heading
    // aimYaw is absolute world angle, heading is the body's facing direction
    let relativeYaw = inputState.aimYaw - titanHeading;

    // Normalize to -PI to PI
    while (relativeYaw > Math.PI) relativeYaw -= Math.PI * 2;
    while (relativeYaw < -Math.PI) relativeYaw += Math.PI * 2;

    // Clamp waist rotation to ±30°
    const targetWaistY = clampAngle(relativeYaw, -this.waistYawLimit, this.waistYawLimit);

    // Arm tilt (pitch) — negative aimPitch = looking up = negative X rotation (tilt up)
    // Positive aimPitch = looking down = positive X rotation (tilt down)
    const targetArmTilt = clampAngle(-inputState.aimPitch, -this.armTiltLimit, this.armTiltLimit);

    // Any remaining yaw beyond what the waist handles goes to the arms
    const remainingYaw = relativeYaw - targetWaistY;
    const targetArmSwing = clampAngle(remainingYaw, -this.armSwingLimit, this.armSwingLimit);

    // Smooth interpolation
    const smoothFactor = 1 - Math.exp(-12 * deltaTime);

    this.currentWaistY += (targetWaistY - this.currentWaistY) * smoothFactor;
    this.currentArmLX += (targetArmTilt - this.currentArmLX) * smoothFactor;
    this.currentArmRX += (targetArmTilt - this.currentArmRX) * smoothFactor;
    this.currentArmLY += (targetArmSwing - this.currentArmLY) * smoothFactor;
    this.currentArmRY += (targetArmSwing - this.currentArmRY) * smoothFactor;

    // Apply aim deltas on top of rest pose rotations
    const restSpine = this.titanModel.getRestPose('spine');
    const restArmL = this.titanModel.getRestPose('arm_L');
    const restArmR = this.titanModel.getRestPose('arm_R');

    skeleton.spine.rotation.y = restSpine.y + this.currentWaistY;

    skeleton.arm_L.rotation.x = restArmL.x + this.currentArmLX;
    skeleton.arm_L.rotation.y = restArmL.y + this.currentArmLY;

    skeleton.arm_R.rotation.x = restArmR.x + this.currentArmRX;
    skeleton.arm_R.rotation.y = restArmR.y + this.currentArmRY;
  }
}
