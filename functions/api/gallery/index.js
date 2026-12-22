// (2026-12-22) GET /api/gallery (list) and POST /api/gallery (publish). Rules live in functions/_lib/gallery.js.
import { handleGalleryList, handleGalleryPublish } from '../../_lib/gallery.js';

export const onRequestGet = context => handleGalleryList(context);
export const onRequestPost = context => handleGalleryPublish(context);
