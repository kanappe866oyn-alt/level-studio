// (ch.77) POST /api/auth/desktop/code — one-time code for the desktop app (web session required).
import { handleDesktopCode } from '../../../_lib/handlers.js';

export const onRequestPost = context => handleDesktopCode(context);
