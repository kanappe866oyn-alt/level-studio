// Keep GLB base-colour factors, emissive factors and texture references intact
// unless the user explicitly replaces the image texture.
export function applyModelTextureOverride(material, texture) {
  if (!texture) return;
  material.map = texture;
  material.color.set('#ffffff');
  material.emissive?.set('#000000');
  material.emissiveIntensity = 0;
  material.needsUpdate = true;
}
