// The requests that name a place (src/diorama/placeWords.js), from the 75 of docs chapter 44
// (tools/diorama_skeleton_prompts.mjs) and the 74 of chapter 42 (tools/diorama_expand1..4_prompts.mjs), for the place
// yardstick of chapter 46 (tools/diorama_place_eval.mjs) and its pictures (tools/diorama_skeleton_capture.mjs SET=place).
import { SKELETON_PROMPTS } from './diorama_skeleton_prompts.mjs';
import { EXPAND1_PROMPTS } from './diorama_expand1_prompts.mjs';
import { EXPAND2_PROMPTS } from './diorama_expand2_prompts.mjs';
import { EXPAND3_PROMPTS } from './diorama_expand3_prompts.mjs';
import { EXPAND4_PROMPTS } from './diorama_expand4_prompts.mjs';
import { placesIn } from '../src/diorama/placeWords.js';

const ALL = [...SKELETON_PROMPTS.map(p => ({ ...p, set: 'ch44' })), ...[...EXPAND1_PROMPTS, ...EXPAND2_PROMPTS, ...EXPAND3_PROMPTS, ...EXPAND4_PROMPTS].map(p => ({ ...p, set: 'ch42' }))];
export const PLACE_PROMPTS = ALL.filter(p => placesIn(p.text).length);
