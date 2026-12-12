// (ch.77) POST /api/auth/logout — end this session only.
import { handleLogout } from '../../_lib/handlers.js';

export const onRequestPost = context => handleLogout(context);
