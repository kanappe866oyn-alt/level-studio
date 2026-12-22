// (2026-12-22) Every word of the school gallery page in one place: short, plain, nothing the person does not need.
export const GALLERY_TEXT = {
  title: '学内ギャラリー',
  nav: 'ギャラリー',
  back: '戻る',
  loading: '読み込んでいます…',
  retry: 'もう一度読む',
  empty: 'まだ作品がありません。エディタの『その他の操作』から公開できます。',
  noName: '名前なし',
  walks: n => `👣 ${n}`,
  walksLabel: n => `歩いた数 ${n}`,
  same: n => `同じ1文 ${n}件`,
  sameHeading: '同じ1文の作品',
  sameEmpty: 'この1文の作品は、いまはありません。',
  all: 'すべて',
  more: 'ほかの操作',
  tryThis: 'この1文で作ってみる',
  unpublish: '公開をやめる',
  adminRemove: '管理者として消す',
  walk: title => `「${title}」を歩く`,
  school: '学校',
  ownSchool: '自分の学校',
  schoolOption: s => `${s.label || s.school}（${s.items}）`,
  published: '公開中',
  publishHint: 'エディタで開くと学内に公開できます',
};

export const unpublishConfirmText = title => `「${title}」の公開をやめます。歩いた数も消えます。`;
export const adminRemoveConfirmText = title => `「${title}」を管理者として消します。元に戻せません。`;
