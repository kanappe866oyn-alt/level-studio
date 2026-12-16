// (2026-12-15, ch.80) /api/account — my page info (GET), delete the account (DELETE).
import { handleAccount, handleDeleteAccount } from '../../_lib/account.js';

export const onRequestGet = context => handleAccount(context);
export const onRequestDelete = context => handleDeleteAccount(context);
