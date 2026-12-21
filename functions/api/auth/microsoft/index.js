// (2026-12-22) GET /api/auth/microsoft?return=/path — off to Microsoft's sign-in page.
import { handleMicrosoftStart } from '../../../_lib/microsoft.js';

export const onRequestGet = context => handleMicrosoftStart(context);
