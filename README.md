<p align="center"><img src="frontend/public/icon.svg" alt="" width="160"></p>

<h1 align="center">Crescode</h1>

ファイル、関数、呼び出し関係をマウスで描き、実装の進捗も管理できる個人用のWebアプリです。
手元のPCだけで動き、使用中に外部へ通信しません。日本語と英語、ダークとライトに対応しています。

## 起動

Docker（Compose v2）が必要です。

```sh
docker compose up -d --build
```

http://localhost:8080 を開きます。止めるときは `docker compose down` です。
`-v` を付けると**すべての設計図が消えます**。

開けるのはこのPCからだけです。ポートは `CRESCODE_PORT=9000 docker compose up -d` で変えられます。

## パスワード

初めて開くと、パスワードを使うかどうかを選べます。「はい」なら次からログインが必要になり、「いいえ」ならそのまま使えます。
右上の鍵のアイコンから、あとでいつでも切り替えられます。変更とログアウトもここです。

パスワードはbcrypt（Blowfishをもとにした方式）でハッシュ化して保存し、元の文字は残しません。
設計図そのものは暗号化しないため、このPCのDockerを操作できる人は、パスワードなしでも読めます。

忘れたときは次のコマンドで消し、新しく設定します。設計図は残ります。

```sh
docker compose exec app python -m app.auth reset
```

## 使い方

| したいこと | 操作 |
|---|---|
| ファイルを追加 | 空白をダブルクリック |
| 関数を追加 | ファイルの「+」 |
| 矢印を引く | 箱の右の丸から、呼び出し先の箱までドラッグ |
| 名前を変える | 名前をダブルクリック |
| 状態を変える | 箱の左のアイコンを押す |
| 削除 | 選択してDelete、または右クリック |
| 元に戻す / やり直す | Ctrl+Z / Ctrl+Shift+Z |
| プロジェクト一覧 | 左上の月のアイコン |

変更は自動で保存されます。完了率は「完了」の関数の割合で、「保留」は未完了に数えます。

## プラグイン

必要な機能だけを後から足せます。右上の「…」→「プラグイン」→「ファイルから追加」で、ZIPファイルを選びます。

| プラグイン | できること |
|---|---|
| `skeleton-python` | 設計図から、空の関数が入ったPythonファイルを作る |
| `next-functions` | 呼び出し先がすべて完了していて、今すぐ着手できる関数を示す |

ZIPは次のコマンドで `plugins/dist` にできます（Python 3が必要）。

```sh
scripts/pack-plugins.py
```

プラグインは隔離して動かすため、通信はできず、渡された設計図しか読めません。
設計図を変更するプラグインは、追加するときにそう表示されます。

## バックアップ

プロジェクト単位なら、右上の「…」からJSONで書き出せます。全体は次のコマンドです。

```sh
docker compose exec -T app python -m app.backup dump > crescode-backup.db
```

復元すると、**今のデータはバックアップの内容に置き換わります**。パスワードもバックアップしたときのものに戻ります。

```sh
docker compose down
docker compose run --rm -T app python -m app.backup restore < crescode-backup.db
docker compose up -d
```

## 開発

React、React Flow、FastAPI、SQLiteで作っています。テストは次のコマンドで実行します。
普段のデータには触れません（Node.js 20以上、Python 3、Chromiumが必要）。

```sh
scripts/test.sh
```

文言は `frontend/src/i18n` の `ja.json` と `en.json`、色は `frontend/src/styles/tokens.css` にまとめています。

## ライセンス

Copyright 2026 H0td0gd0g。[Apache License 2.0](LICENSE) で公開しています。同梱フォントは SIL Open Font License 1.1 です。
