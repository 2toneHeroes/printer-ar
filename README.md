# printer-ar

Bambu Lab の3Dプリンタを、スマホのARで実寸のまま部屋に置いてみるWebページ。
購入前に「本当に置けるか」を確かめるために作った、個人制作の非公式ツールです。

**公開ページ: https://2toneheroes.github.io/printer-ar/**

## 機能
- H3C / P3C / X2D / P2S / H2D・H2S・H2C / A2L / A1 / A1 mini を実寸で表示
- AMSの有無を切り替え
- 扉・ふた・ベッドの動きに必要なスペースを枠で表示
- 読み込みの進み具合と、ARでの置き方を案内

## 必要な環境

- iPhone: Safari（AR Quick Look / USDZ）
- Android: Chrome（WebXR / Scene Viewer / GLB）
- 自分で公開する場合はHTTPSが必要。公開するのは `docs/` だけ（ビルド不要の静的ファイル）

## 機種や寸法を変える
1. `docs/printers.json` を編集（単位 mm、`[幅, 奥行, 高さ]`）
2. `bash tools/build.sh`（Blender 5.2 が必要。寸法がずれたらエラーで止まる）
3. `docs/index.html` の `V` の数字を上げる（古いキャッシュとの混在を防ぐ）

形は大きさ確認用の簡略モデル。数値の出どころと推定箇所は各機種の `note` に記載。
`docs/vendor/` は Google の model-viewer 4.4.0（Apache-2.0）。

## ライセンス
未定。Bambu Lab と各製品名は同社の商標で、本ツールは同社とは関係ありません。
