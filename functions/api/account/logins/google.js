// (2026-12-22) POST /api/account/logins/google {credential} — join a Google account to the signed-in account.
import { handleLinkGoogle } from '../../../_lib/account.js';
import { googleKeys } from '../../../_lib/google.js';

export const onRequestPost = context => handleLinkGoogle(context, { getKeys: () => googleKeys() });
