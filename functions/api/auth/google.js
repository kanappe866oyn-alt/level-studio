// (ch.77) POST /api/auth/google — verify Google's ID token, start a web session.
import { handleGoogle } from '../../_lib/handlers.js';
import { googleKeys } from '../../_lib/google.js';

export const onRequestPost = context => handleGoogle(context, { getKeys: () => googleKeys() });
