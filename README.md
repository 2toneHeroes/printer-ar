# printer-ar

Bambu Lab の3Dプリンタを、スマホのARで実寸のまま部屋に置いてみるWebページ。
購入前に「本当に置けるか」を確かめるために作った、個人制作の非公式ツールです。

**公開ページ: https://2toneheroes.github.io/printer-ar/**

## 機能
- H3C / P3C / X2D / P2S / H2D・H2S・H2C / A2L / A1 / A1 mini を実寸で表示
- AMSの有無を切り替え
- 扉・ふた・ベッドの動きに必要なスペースを枠で表示
- 読み込みの進み具合と、ARでの置き方を案内
- スキャンできた面を色分け（床=緑、机=青、壁=紫）し、10cmの方眼と設置場所のスキャン率、床からの高さ、カメラからの距離を表示

## 必要な環境

- iPhone: Safari。Needle Go（App Clip、インストール不要）で `ar.html` を開く。予備として標準のAR（Quick Look）も使える
- Android: Chrome（WebXR / Scene Viewer）。`ar.html` を直接開けば色分け表示も使える
- 自分で公開する場合はHTTPSが必要。公開するのは `docs/` だけ（ビルド不要の静的ファイル）

## 機種や寸法を変える
1. `docs/printers.json` を編集（単位 mm、`[幅, 奥行, 高さ]`）
2. `bash tools/build.sh`（Blender 5.2 が必要。寸法がずれたらエラーで止まる）
3. `docs/index.html` の `V` の数字を上げる（古いキャッシュとの混在を防ぐ）

形は大きさ確認用の簡略モデル。数値の出どころと推定箇所は各機種の `note` に記載。
`docs/vendor/` は Google の model-viewer 4.4.0（Apache-2.0）と、three.js 0.183.2（MIT、`tools/three-entry.js` を esbuild でまとめたもの）。

iPhoneの色分けARは外部サービスの [Needle Go](https://engine.needle.tools/docs/how-to-guides/xr/ios-webxr-app-clip) に依存する。

## ライセンス
未定。Bambu Lab と各製品名は同社の商標で、本ツールは同社とは関係ありません。
