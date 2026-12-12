// (ch.77) GET /api/auth/me — who is signed in (cookie or Bearer).
import { handleMe } from '../../_lib/handlers.js';

export const onRequestGet = context => handleMe(context);
