// (2026-11-27) A model or picture file that cannot be loaded (not shipped in the desktop build, or broken) draws the
// fallback (a plain box or colour) instead of stopping the whole 3D view, and is reported once (core/missingAssets.js).
import React from 'react';
import { reportMissingAsset } from '../core/missingAssets.js';

export default class AssetBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { reportMissingAsset(this.props.path); }
  render() { return this.state.failed ? (this.props.fallback ?? null) : this.props.children; }
}
