// (2026-12-22) POST /api/gallery/:id/try — count one "make from this sentence" (once per person per day).
import { handleGalleryTry } from '../../../_lib/gallery.js';

export const onRequestPost = context => handleGalleryTry(context);
