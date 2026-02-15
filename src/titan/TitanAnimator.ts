import { TitanModel } from '@/titan/TitanModel';
import { degToRad, lerp } from '@/utils/MathUtils';

export class TitanAnimator {
  private titanModel: TitanModel;
  private walkTimer = 0;

  // Stride length in meters — one full leg swing (left step + right step)
  // For a 50m Titan, each step covers about 15m, so a full cycle is ~30m
  private readonly strideLength = 30;

  // Current animation delta values (added on top of rest pose)
  private hipLX = 0;
  private hipRX = 0;
  private kneeLX = 0;
  private kneeRX = 0;
  private shinLX = 0;
  private shinRX = 0;

  constructor(titanModel: TitanModel) {
    this.titanModel = titanModel;
  }

  update(deltaTime: number, isMoving: boolean, currentSpeed: number, relativeMoveAngle: number): void {
    const skeleton = this.titanModel.getSkeleton();
    if (!skeleton.hip_L) return;

    const deg = degToRad(1);

    if (isMoving && currentSpeed > 0) {
      // Compute walk animation rate from actual movement speed
      // Full sin cycle = 2π, covers one strideLength of distance
      const walkRate = (currentSpeed / this.strideLength) * Math.PI * 2;

      // Walk direction: forward if moving in front hemisphere, reversed if backward
      const forwardComponent = Math.cos(relativeMoveAngle);
      const walkSign = forwardComponent >= 0 ? 1 : -1;
      this.walkTimer += deltaTime * walkRate * walkSign;
      const t = this.walkTimer;

      // Target animation deltas from warlord.md walk cycle
      const targetHipLX = -10 * deg * Math.sin(t);
      const targetKneeLX = 5 * deg * Math.max(0, Math.sin(t));
      const targetShinLX = 3 * deg * Math.sin(t);

      const targetHipRX = -10 * deg * Math.sin(t + Math.PI);
      const targetKneeRX = 5 * deg * Math.max(0, Math.sin(t + Math.PI));
      const targetShinRX = 3 * deg * Math.sin(t + Math.PI);

      // Smoothly blend toward walk targets
      const blendSpeed = 1 - Math.exp(-8 * deltaTime);
      this.hipLX = lerp(this.hipLX, targetHipLX, blendSpeed);
      this.hipRX = lerp(this.hipRX, targetHipRX, blendSpeed);
      this.kneeLX = lerp(this.kneeLX, targetKneeLX, blendSpeed);
      this.kneeRX = lerp(this.kneeRX, targetKneeRX, blendSpeed);
      this.shinLX = lerp(this.shinLX, targetShinLX, blendSpeed);
      this.shinRX = lerp(this.shinRX, targetShinRX, blendSpeed);
    } else {
      // Smoothly return to zero delta (rest position)
      const returnSpeed = 1 - Math.exp(-3 * deltaTime);
      this.hipLX = lerp(this.hipLX, 0, returnSpeed);
      this.hipRX = lerp(this.hipRX, 0, returnSpeed);
      this.kneeLX = lerp(this.kneeLX, 0, returnSpeed);
      this.kneeRX = lerp(this.kneeRX, 0, returnSpeed);
      this.shinLX = lerp(this.shinLX, 0, returnSpeed);
      this.shinRX = lerp(this.shinRX, 0, returnSpeed);

      // Reset walk timer when stopped so next walk starts from a consistent phase
      if (Math.abs(this.hipLX) < 0.001) {
        this.walkTimer = 0;
      }
    }

    // Apply animation deltas on top of rest pose rotations
    const restHipL = this.titanModel.getRestPose('hip_L');
    const restHipR = this.titanModel.getRestPose('hip_R');
    const restKneeL = this.titanModel.getRestPose('knee_L');
    const restKneeR = this.titanModel.getRestPose('knee_R');
    const restShinL = this.titanModel.getRestPose('shin_L');
    const restShinR = this.titanModel.getRestPose('shin_R');

    skeleton.hip_L.rotation.x = restHipL.x + this.hipLX;
    skeleton.knee_L.rotation.x = restKneeL.x + this.kneeLX;
    skeleton.shin_L.rotation.x = restShinL.x + this.shinLX;

    skeleton.hip_R.rotation.x = restHipR.x + this.hipRX;
    skeleton.knee_R.rotation.x = restKneeR.x + this.kneeRX;
    skeleton.shin_R.rotation.x = restShinR.x + this.shinRX;
  }
}
