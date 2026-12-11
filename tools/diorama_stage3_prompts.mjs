// 16 requests for stage 3 of the finishing work (2026-11-16: more parts), written before any stage-3 code, naming things
// the yardsticks reported as 「この部品はまだありません」 or that chapters 28-34 and the user's list name (graveyard,
// shrine, train and station, playground equipment, horizontal bar, stone lantern, kinds of fountain), and a few the
// new worlds call for (merry-go-round, roller coaster, fish, a treasure chest, parked cars).
// Do not edit after this commit: stage 3 is measured on them as they are.
//   Honest note: written by the same worker, from the list above; graves and a horizontal bar were already added in
//   stage 2 (kept here so the stage-3 measure shows them).
//   intent: the mode the writer had in mind (never passed to the generator)
//   want:   tag ids a person would look for (centerpiece: one, scenery: things around); judged on the built tags
export const STAGE3_PROMPTS = [
  { id: 'k01', intent: 'free', text: '鳥居をくぐって山の上の神社へお参りする', want: { centerpiece: 'shrine', scenery: ['torii'] } },
  { id: 'k02', intent: 'free', text: '石灯籠が並ぶ参道のある和風の町', want: { scenery: ['stone_lantern'] } },
  { id: 'k03', intent: 'free', text: '小さな駅があって、電車が止まっている田舎町', want: { centerpiece: 'station', scenery: ['train'] } },
  { id: 'k04', intent: 'fps', text: '駅のホームと線路のまわりで撃ち合う', want: { centerpiece: 'station', scenery: ['train'] } },
  { id: 'k05', intent: 'free', text: 'すべり台とブランコとジャングルジムがある公園', want: { scenery: ['slide', 'swing', 'jungle_gym'] } },
  { id: 'k06', intent: 'athletic', text: '公園の遊具を渡っていくアスレチック。ジャングルジムを登る', want: { scenery: ['jungle_gym'] } },
  { id: 'k07', intent: 'free', text: '校庭に鉄棒とすべり台がある学校', want: { centerpiece: 'school', scenery: ['bars', 'slide'] } },
  { id: 'k08', intent: 'free', text: '墓地のある古い教会の村', want: { centerpiece: 'church', scenery: ['grave'] } },
  { id: 'k09', intent: 'free', text: '三段の大きな噴水がある広場', want: { scenery: ['fountain'] } },
  { id: 'k10', intent: 'free', text: 'メリーゴーランドとジェットコースターのある遊園地', want: { centerpiece: 'carousel', scenery: ['coaster'] } },
  { id: 'k11', intent: 'athletic', text: 'ジェットコースターのレールの上を走るアスレチック', want: { scenery: ['coaster'] } },
  { id: 'k12', intent: 'free', text: '魚の群れが泳ぐ海底の街', want: { scenery: ['fish'] } },
  { id: 'k13', intent: 'fps', text: '宝箱を奪い合う海賊の島', want: { scenery: ['treasure'] } },
  { id: 'k14', intent: 'fps', text: '車がたくさん止まっている駐車場で撃ち合う', want: { scenery: ['car'] } },
  { id: 'k15', intent: 'free', text: '神社の境内で夏祭り。提灯と屋台が並ぶ', want: { centerpiece: 'shrine', scenery: ['lantern', 'market'] } },
  { id: 'k16', intent: 'athletic', text: '噴水と花壇のある庭園を跳んで進むコース', want: { scenery: ['fountain', 'planter'] } },
];
