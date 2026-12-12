// (ch.77) POST /api/auth/desktop/token — trade the code + verifier for a desktop Bearer token.
import { handleDesktopToken } from '../../../_lib/handlers.js';

export const onRequestPost = context => handleDesktopToken(context);
