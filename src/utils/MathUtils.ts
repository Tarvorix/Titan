export function clampAngle(angle: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, angle));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpAngle(from: number, to: number, t: number): number {
  let delta = to - from;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return from + delta * t;
}

export function degToRad(degrees: number): number {
  return degrees * (Math.PI / 180);
}

export function radToDeg(radians: number): number {
  return radians * (180 / Math.PI);
}

export function smoothDamp(current: number, target: number, deltaTime: number, smoothTime: number): number {
  const t = 1 - Math.exp(-deltaTime / Math.max(smoothTime, 0.0001));
  return lerp(current, target, t);
}
