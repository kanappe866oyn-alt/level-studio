// (2026-12-22) /api/gallery/profile — own nickname (GET, PUT). A static name: wins over [id].
import { handleProfileGet, handleProfilePut } from '../../_lib/gallery.js';

export const onRequestGet = context => handleProfileGet(context);
export const onRequestPut = context => handleProfilePut(context);
