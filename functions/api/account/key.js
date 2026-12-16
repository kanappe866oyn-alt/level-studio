// (2026-12-15, ch.80) /api/account/key — register (POST) or delete (DELETE) the user's own Gemini key.
import { handleSetKey, handleDeleteKey } from '../../_lib/account.js';

export const onRequestPost = context => handleSetKey(context);
export const onRequestDelete = context => handleDeleteKey(context);
