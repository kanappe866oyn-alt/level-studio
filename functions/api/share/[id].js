// (2026-12-22, ch.94) /api/share/:id — walk the copy (GET, anyone with the link), stop the link (DELETE, the owner).
import { handleShareRead, handleShareDelete } from '../../_lib/shareLinks.js';

export const onRequestGet = context => handleShareRead(context);
export const onRequestDelete = context => handleShareDelete(context);
