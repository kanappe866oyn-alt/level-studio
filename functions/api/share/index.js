// (2026-12-22, ch.94) /api/share — the own share links (GET), make or refresh one (POST).
import { handleShareList, handleShareCreate } from '../../_lib/shareLinks.js';

export const onRequestGet = context => handleShareList(context);
export const onRequestPost = context => handleShareCreate(context);
