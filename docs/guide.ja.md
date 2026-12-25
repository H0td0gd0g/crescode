# Crescodeの手引き

[READMEに戻る](../README.ja.md) / [English](guide.md)

## 起動と停止

ポートは `CRESCODE_PORT=9000 docker compose up -d` で変えられます。開けるのはこのPCからだけです。
止めるときは `docker compose down` です。`-v` を付けると**すべての設計図が消えます**。

デスクトップのアイコンにはGoogle ChromeかChromiumが必要です。Crescodeを更新したら `scripts/desktop.sh install` をもう一度実行します。
アイコンを消すには `scripts/desktop.sh uninstall` です。設計図は残ります。

## 操作

| したいこと | 操作 |
|---|---|
| ファイルを追加 | 空白をダブルクリック |
| 関数を追加 | ファイルの「+」 |
| 矢印を引く | 関数の右の○から、呼び出す関数までドラッグ |
| ファイルの中で動く順番を描く | 関数の下の○から、次に動く関数までドラッグ。2本目からは分岐になります |
| 次に動く関数を新しく作る | 関数の下の○から、何もない所までドラッグ |
| つながりをすべて見る | 関数を押す。太い矢印は直接、細い矢印はその先のつながり |
| 状態を変える | 関数の左のアイコンを押す |
| 使うライブラリとバージョンを書く | 関数を押し、右の「ライブラリ」に追加 |
| ライブラリの一覧を見る、JSONで書き出す | 図の上の「ライブラリ」 |
| 名前を変える | 名前をダブルクリック |
| 削除 | 選択してDelete、または右クリック |
| 元に戻す / やり直す | Ctrl+Z / Ctrl+Shift+Z または Ctrl+Y |
| プロジェクト一覧 | 左上の月のアイコン |

### Win32 APIの順番

プロジェクトを作るときに、種類で「Win32 API」を選びます。今あるプロジェクトは「名前と種類を変更」で切り替えられます。
描いた順番は、全体の図の関数の箱の中にそのまま表示されます。

| したいこと | 操作 |
|---|---|
| 関数を開く | 関数の右のリストのアイコン、または箱の中のAPIをダブルクリック |
| APIを順番に追加 | 「APIを追加」。選んでいるAPIの次に入ります |
| 分岐を作る | APIの下の○から、何もない所までドラッグ |
| すでにあるAPIにつなぐ | APIの下の○から、そのAPIまでドラッグ |
| 全体に戻る | 左上の「全体に戻る」 |

変更は自動で保存されます。完了率は「完了」の関数の割合で、「保留」は未完了に数えます。

## パスワード

初めて開くと、パスワードを使うかどうかを選べます。「はい」なら次からログインが必要になり、「いいえ」ならそのまま使えます。
右上の鍵のアイコンから、あとでいつでも切り替えられます。変更とログアウトもここです。

パスワードはbcrypt（Blowfishをもとにした方式）でハッシュ化して保存し、元の文字は残しません。
設計図そのものは暗号化しないため、このPCのDockerを操作できる人は、パスワードなしでも読めます。

忘れたときは次のコマンドで消し、新しく設定します。設計図は残ります。

```sh
docker compose exec app python -m app.auth reset
```

## プラグイン

必要な機能だけを後から足せます。[Crescodeのプラグイン](https://github.com/CrescodePlugins/.github/blob/main/profile/README.ja.md)からZIPをダウンロードします。
右上の「…」→「プラグイン」→「ファイルから追加」で、ZIPを展開せずに選びます。

自分で作るときは[プラグインの作り方](https://github.com/CrescodePlugins/plugin-template/blob/main/docs/making-plugins.ja.md)を見てください。

プラグインは隔離して動かすため、通信はできず、渡された設計図しか読めません。
設計図を変更するプラグインは、追加するときにそう表示されます。

## エディタとの連携

コードの横に設計図を表示し、選んだ関数の場所へ移動できます。

- [VS Code用](https://github.com/CrescodePlugins/crescode-vscode/blob/main/README.ja.md)
- [JetBrains用](https://github.com/CrescodePlugins/crescode-jetbrains/blob/main/README.ja.md)（CLion、PyCharm、IntelliJ IDEAなど）

Crescodeの「プラグイン」からではなく、エディタのほうに入れます。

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
