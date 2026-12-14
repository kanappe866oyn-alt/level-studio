// (2026-12-14, ch.79) POST /api/ai/ask: one AI call through the owner's proxy key.
import { handleAsk } from '../../_lib/aiProxy.js';

export const onRequestPost = context => handleAsk(context);
