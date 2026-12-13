// (ch.78) GET /api/stages (list) and POST /api/stages (save a new stage).
import { handleList, handleCreate } from '../../_lib/stages.js';

export const onRequestGet = context => handleList(context);
export const onRequestPost = context => handleCreate(context);
