// (ch.78) /api/stages/:id — read (GET), overwrite (PUT), rename (PATCH), delete (DELETE).
import { handleRead, handleReplace, handleRename, handleDelete } from '../../_lib/stages.js';

export const onRequestGet = context => handleRead(context);
export const onRequestPut = context => handleReplace(context);
export const onRequestPatch = context => handleRename(context);
export const onRequestDelete = context => handleDelete(context);
