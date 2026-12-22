// (2026-12-22) /api/account/logins — remove a linked sign-in (DELETE {sub}). The list itself comes with GET /api/account.
import { handleUnlink } from '../../../_lib/account.js';

export const onRequestDelete = context => handleUnlink(context);
