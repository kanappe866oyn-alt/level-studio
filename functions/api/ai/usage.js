// (2026-12-14, ch.79) GET /api/ai/usage: today's AI-proxy count for the signed-in user.
import { handleUsage } from '../../_lib/aiProxy.js';

export const onRequestGet = context => handleUsage(context);
