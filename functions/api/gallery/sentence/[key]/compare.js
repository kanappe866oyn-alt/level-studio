// (2026-12-22) POST /api/gallery/sentence/:key/compare — count one compare screen opening.
import { handleGalleryCompare } from '../../../../_lib/gallery.js';

export const onRequestPost = context => handleGalleryCompare(context);
