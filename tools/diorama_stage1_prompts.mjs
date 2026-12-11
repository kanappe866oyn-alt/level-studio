// 15 requests for stage 1 of the finishing work (2026-11-16: the asked place as the scene's subject), written to see
// how the generator misses on prominence: a centre piece that is there but small or at the edge, scenery that is a few
// scattered copies instead of a visible patch, rooms that cannot be told apart, an inside without the place's colours.
// Do not edit after this commit: stage 1 is measured on them as they are (with the 40 breadth requests and the 20 room
// and object requests).
//   Honest note: written by the same worker, after the stage-1 code had been started (the prominence yardstick and the
//   larger centre piece were already in the working tree, not committed) and before any of these were run. The wording
//   avoids the exact words of the local reading's lists where a person would say it differently (「でっかい」「並木道」
//   「お花がいっぱい」), so that a miss there stays visible. Some ask for things stage 1 does not plan to make (a slide,
//   a torii), marked in `cannot`.
//   intent: the mode the writer had in mind (never passed to the generator)
//   want:   by tag id (tags.js): centerpiece (one), scenery (things around), rooms (kinds, `count` when said), hall,
//           interior (the inside's colours: hospital / school / office / mansion / library)
export const STAGE1_PROMPTS = [
  // ---- centre piece as the subject (6) ----
  { id: 's01', intent: 'free', text: '丘のてっぺんにでっかい風車が回っている村', want: { centerpiece: 'windmill' } },
  { id: 's02', intent: 'free', text: '町のまんなかに古い時計塔がそびえている', want: { centerpiece: 'clocktower' } },
  { id: 's03', intent: 'fps', text: '大聖堂の前の広場で撃ち合うマップ', want: { centerpiece: 'church' } },
  { id: 's04', intent: 'athletic', text: '観覧車に向かって足場を跳んでいくアスレチック', want: { centerpiece: 'ferris_wheel' } },
  { id: 's05', intent: 'athletic', text: '五重塔のまわりをぐるっと登っていくコース', want: { centerpiece: 'pagoda' } },
  { id: 's06', intent: 'free', text: '学校の校舎と校庭を歩き回りたい。校庭にはすべり台もある', want: { centerpiece: 'school' }, cannot: ['すべり台'] },
  // ---- scenery as a visible patch (5) ----
  { id: 's07', intent: 'free', text: 'お花がいっぱい咲いている村をのんびり散歩', want: { scenery: ['flower_field'] } },
  { id: 's08', intent: 'free', text: '桜の並木道がある川沿いの町', want: { scenery: ['sakura'] } },
  { id: 's09', intent: 'fps', text: '岩だらけの荒れ地で撃ち合う', want: { scenery: ['rock'] } },
  { id: 's10', intent: 'athletic', text: '南の島のヤシの林を抜けていくアスレチック', want: { scenery: ['palm'] } },
  { id: 's11', intent: 'free', text: '紅葉した森と小さな池のある庭園。奥に鳥居がある', want: { scenery: ['maple', 'pond'] }, cannot: ['鳥居'] },
  // ---- rooms and the inside's colours (4) ----
  { id: 's12', intent: 'free', text: '夜の病院を探検する。病室と診察室と長い廊下', want: { rooms: [{ kind: 'ward' }], interior: 'hospital' }, cannot: ['診察室'] },
  { id: 's13', intent: 'fps', text: '学校の中で撃ち合い。教室がいくつもあって、真ん中に体育館', want: { rooms: [{ kind: 'classroom', count: 'many' }], hall: 'gym', interior: 'school' } },
  { id: 's14', intent: 'fps', text: '会社のフロアで戦う。会議室と事務室と休憩室', want: { rooms: [{ kind: 'meeting_room' }, { kind: 'office' }, { kind: 'lounge' }], interior: 'office' } },
  { id: 's15', intent: 'free', text: '洋館の中を見て回りたい。書斎と寝室と大きな食堂がある', want: { rooms: [{ kind: 'study' }, { kind: 'bedroom' }], hall: 'kitchen', interior: 'mansion' } },
];
