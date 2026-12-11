// Keep saved angles in radians, and wrap drag input to the slider's range.
export function normalizeAngle(value: unknown): number {
  if(typeof value!=='number'||!Number.isFinite(value))return 0;
  const turn=2*Math.PI;
  const angle=value%turn;
  return angle>Math.PI?angle-turn:angle< -Math.PI?angle+turn:angle||0;
}
