// (ch.77) GET /api/auth/config — the public Google client id for the sign-in button.
import { handleConfig } from '../../_lib/handlers.js';

export const onRequestGet = context => handleConfig(context);
