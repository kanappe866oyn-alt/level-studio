// (2026-12-22) POST /api/account/logins/microsoft {return} — start joining a Microsoft account (answers { url }).
import { handleMicrosoftLinkStart } from '../../../_lib/microsoft.js';

export const onRequestPost = context => handleMicrosoftLinkStart(context);
