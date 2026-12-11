// stepRise: the riser a stair was planned with (a hillside flight of low steps); without it the usual 0.4 m riser.
export function getStairLayout(size, stepRise) {
  const count = Math.max(1, Math.round(size[1] / (Number.isFinite(stepRise) && stepRise >= 0.1 && stepRise <= 0.5 ? stepRise : 0.4)));
  return { count, stepHeight: size[1] / count, stepDepth: size[2] / count };
}
