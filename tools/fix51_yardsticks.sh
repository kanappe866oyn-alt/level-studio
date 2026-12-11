#!/bin/sh
# (2026-11-26, docs chapter 51) every yardstick of the chapter (as fix49_yardsticks.sh; the 114 compared with ch.50 end), AI 0 calls (saved readings), for the code in the current
# folder, into $1 (absolute). Run in the work folder and in a worktree of the commit before the chapter.
set -u
O="$1"; M=/c/Users/kanap/my-ai-world; mkdir -p "$O"
export NODE_OPTIONS=--max-old-space-size=8192
FIVE=1 PRESSES=1 REUSE=$M/output/skeleton-2026-11-18/stage2-ai OUT="$O/press" node tools/diorama_skeleton_eval.mjs > "$O/press.log" 2>&1
node tools/diorama_press_eval.mjs "$O/press" >> "$O/press.log" 2>&1
COMPARE=$M/output/fix-2026-11-26/yard-after/baseline.json node tools/diorama_baseline.mjs "$O/baseline.json" > "$O/baseline.log" 2>&1
REUSE=$M/output/place-2026-11-22/prompts-after.json OUT="$O/prompts.json" node tools/diorama_prompt_eval.mjs > "$O/prompts.log" 2>&1
REUSE=$M/output/expand-2026-11-18/fidelity40-ai OUT="$O/fid40" node tools/diorama_fidelity_eval.mjs > "$O/fid40.log" 2>&1
OUT="$O/join" node tools/diorama_join_eval.mjs > "$O/join.log" 2>&1
OUT="$O/place" node tools/diorama_place_eval.mjs > "$O/place.log" 2>&1
OUT="$O/frame" node tools/diorama_course_frame.mjs > "$O/frame.log" 2>&1
BEFORE=$M/output/skeleton-2026-11-18/before/local.json OUT="$O/look" node tools/diorama_look_eval.mjs > "$O/look.log" 2>&1
date > "$O/done"
