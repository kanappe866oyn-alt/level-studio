// 14 requests for stage 5 of the finishing work (2026-11-16: size without sparseness), written before any stage-5 code.
// Chapter 30 made size and play time into numbers; growing a free or FPS map spread it out (spreadStage), and the
// pictures looked sparse. Stage 5 keeps the density by adding blocks, sections and scenery, picks a type that can
// change size when a time or a length is asked for, and fills the river type's empty front half.
// Do not edit after this commit: stage 5 is measured on them as they are.
//   Honest note: written by the same worker; the river request is named because its sparse front half was seen in
//   chapter 30's pictures.
//   intent: the mode the writer had in mind (never passed to the generator)
//   want:   bigger  the island must be larger than the type's usual size (true) / smaller (false) / unchanged (omitted)
//           minutes the play time asked for (the yardstick reports the estimate against it)
//           dense   the built density (share of the floor taken by buildings, pieces and scenery) must not fall below
//                   the same type's usual density by more than a fifth
export const STAGE5_PROMPTS = [
  { id: 'z01', intent: 'free', text: 'とても広い港町をゆっくり散歩したい', want: { bigger: true, dense: true } },
  { id: 'z02', intent: 'free', text: '大きな城下町。端から端まで歩くと5分くらい', want: { bigger: true, minutes: 5, dense: true } },
  { id: 'z03', intent: 'free', text: '広大な森の村を探検する', want: { bigger: true, dense: true } },
  { id: 'z04', intent: 'fps', text: '広いマップで10対10の撃ち合い', want: { bigger: true, dense: true } },
  { id: 'z05', intent: 'fps', text: '大きな市街地で撃ち合う。建物がぎっしり', want: { bigger: true, dense: true } },
  { id: 'z06', intent: 'athletic', text: '10分くらい遊べる長いアスレチック', want: { bigger: true, minutes: 10 } },
  { id: 'z07', intent: 'athletic', text: '長い長いコース。ゴールまで遠い', want: { bigger: true } },
  { id: 'z08', intent: 'athletic', text: '3分で終わる短いアスレチック', want: { minutes: 3 } },
  { id: 'z09', intent: 'free', text: '小さな村をちょっとだけ歩く', want: { bigger: false, dense: true } },
  { id: 'z10', intent: 'fps', text: '狭いマップで2対2', want: { bigger: false, dense: true } },
  { id: 'z11', intent: 'free', text: '川沿いの町を歩く', want: { dense: true } },
  { id: 'z12', intent: 'fps', text: '川を挟んで撃ち合う広いマップ', want: { bigger: true, dense: true } },
  { id: 'z13', intent: 'free', text: '広い運河の街を一周する', want: { bigger: true, dense: true } },
  { id: 'z14', intent: 'free', text: '15分くらい歩いて回れる大きな町', want: { bigger: true, minutes: 15, dense: true } },
];
