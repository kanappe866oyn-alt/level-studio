// (2026-12-22) POST /api/gallery/:id/walk — count one walk (once per person per day).
import { handleGalleryWalk } from '../../../_lib/gallery.js';

export const onRequestPost = context => handleGalleryWalk(context);
