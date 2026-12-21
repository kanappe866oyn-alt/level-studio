// (2026-12-22) GET /api/auth/microsoft/callback — Microsoft sends the person back here with a code.
import { handleMicrosoftCallback, microsoftKeys } from '../../../_lib/microsoft.js';

export const onRequestGet = context => handleMicrosoftCallback(context, { getKeys: () => microsoftKeys() });
