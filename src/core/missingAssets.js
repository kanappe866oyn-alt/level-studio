// (2026-11-27) Model and picture files a stage asks for but the app does not ship. The desktop build carries only the
// files the diorama generator uses (tools/desktop_assets.mjs); a stage saved by the old model-placing generator may
// name others. Each missing file is reported once, and the editor shows one notice (App.jsx).
const missing = new Set();
export const MISSING_ASSET_EVENT = 'levelstudio-missing-asset';

export function reportMissingAsset(path) {
  if (!path || missing.has(path)) return;
  missing.add(path);
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') window.dispatchEvent(new CustomEvent(MISSING_ASSET_EVENT, { detail: { path, count: missing.size } }));
}
export const missingAssets = () => [...missing];
export function clearMissingAssets() { missing.clear(); }
