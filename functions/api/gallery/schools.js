// (2026-12-22) GET /api/gallery/schools — admins only: schools that have items. A static name: wins over [id].
import { handleGallerySchools } from '../../_lib/gallery.js';

export const onRequestGet = context => handleGallerySchools(context);
