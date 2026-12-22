// (2026-12-22) DELETE /api/gallery/profile/:userId — admin clears someone's nickname.
import { handleProfileAdminDelete } from '../../../_lib/gallery.js';

export const onRequestDelete = context => handleProfileAdminDelete(context);
