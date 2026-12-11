# 机上の小物

prop/72 本とノートの束、prop/73 マグカップとペン立て、prop/74 制作道具のトレー。実寸m、Y上、原点XZ中央、Y=0接地。元の複数材質はmaterial=0・surfaceなし。外部画像や素材は使っていない。

本と道具トレーの形状データはClaude Code、マグカップ類はCodexによる独自制作。Claudeへの依頼と生応答は output/desktop-details/parts、採用したデータは accepted-shapes.json。Codexの生成元は build_shapes.mjs（全3種類の予備案を含むが、採用した本と道具はClaude由来）。

再生成: node tools/build_desktop_details.mjs --accepted-source。再登録: node tools/register_desktop_details.mjs。変更のない再生成・再登録で同一ハッシュを確認。既登録モデルと異なる場合は停止する。明示的な見直し時だけ --revise を使い、旧GLB・形状データ・ハッシュを保持する。

マグの取っ手の弧の開口方向を修正済み。旧版は revisions、旧ハッシュは model_author_registry の previousHashes。前後で寸法が変わったため、最終の実AI検証もやり直した。

検証: node --test tests/desktopDetails.test.mjs、node tools/check_desktop_details.mjs。全景密度の課題がこのモデル追加だけで解消したとは説明しない。
