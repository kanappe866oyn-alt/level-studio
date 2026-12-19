// Asset bytes stay in project files; AI only needs the layout and appearance choices.
// Match the review endpoint's 20-code-point name limit without shortening editor names.
const reviewName = name => typeof name === 'string' ? [...name].slice(0, 20).join('') : name;
export function serializeSceneForAI(objects, { compactTerrain = false } = {}) {
  return JSON.stringify(objects.map(({ id, name, type, role, pos, size, rot, points, color, color2, color3, variant, material, profile, surface, attachment, facingTargetId, placements, terrainProfile, riverProfile, modelDimensions, modelGrounding, buildingPlacement, spatialAppearance }) => ({
    id, name: reviewName(name), type, role, pos, size, rot, points, color, color2, color3, variant, material, profile,
    ...(surface !== undefined ? { surface } : spatialAppearance?.moduleId === 'direct_generation' && ['ground', 'wall', 'platform', 'corridor', 'bridge', 'climb', 'prop', 'path'].includes(role) ? { surface: spatialAppearance.surface } : {}),
    ...(attachment !== undefined ? { attachment } : {}),
    ...(facingTargetId !== undefined ? { facingTargetId } : {}),
    ...(placements !== undefined ? { placements } : {}),
    terrainProfile: compactTerrain && terrainProfile?.surfaceGrid ? { ...terrainProfile, surfaceGrid: { columns: terrainProfile.surfaceGrid.columns, rows: terrainProfile.surfaceGrid.rows, minRatio: Math.min(...terrainProfile.surfaceGrid.heights), maxRatio: Math.max(...terrainProfile.surfaceGrid.heights), heightsOmitted: true } } : terrainProfile, riverProfile, modelDimensions, modelGrounding, buildingPlacement,
  })));
}
