// (2026-12-22) /api/gallery/:id/thumb — picture (GET) and its upload (PUT).
import { handleGalleryThumbGet, handleGalleryThumbPut } from '../../../_lib/gallery.js';

export const onRequestGet = context => handleGalleryThumbGet(context);
export const onRequestPut = context => handleGalleryThumbPut(context);
