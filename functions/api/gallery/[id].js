// (2026-12-22) /api/gallery/:id — read the copy (GET), withdraw (DELETE).
import { handleGalleryRead, handleGalleryDelete } from '../../_lib/gallery.js';

export const onRequestGet = context => handleGalleryRead(context);
export const onRequestDelete = context => handleGalleryDelete(context);
