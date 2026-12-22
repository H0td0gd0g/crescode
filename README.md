<img src="frontend/public/icon.svg" alt="" width="72">

# mona

ファイル、関数、呼び出し関係をマウスで描き、実装の進捗も同じ画面で管理する、個人用のWebアプリです。
手元のPCだけで動き、使用中に外部へ通信しません。

## 起動

必要なもの: Docker（Compose v2）

```sh
docker compose up -d --build
```

http://localhost:8080 を開きます。初回のビルドだけ、部品の取得にインターネットを使います。

| したいこと | コマンド |
|---|---|
| 止める（データは残る） | `docker compose down` |
| 別のポートで動かす | `MONA_PORT=9000 docker compose up -d` |
| ログを見る | `docker compose logs app` |

`docker compose down -v` は**すべての設計図を消します**。

ChromeやEdgeでは、アドレスバー右のインストールボタンから追加すると、アプリ一覧のアイコンから単独の
ウィンドウで開けます（先に `docker compose up -d` で起動しておく必要があります）。

ログイン機能はありません。`127.0.0.1` だけに公開しているので、ほかのPCからは開けません。

## 使い方

### キャンバス

| したいこと | 操作 |
|---|---|
| ファイルを追加 | ツールバーのボタン、または空白をダブルクリック |
| 関数を追加 | ファイルの見出しの「+」、またはファイルを選んでツールバーのボタン |
| 矢印を引く | 箱の右の丸から、呼び出し先の箱までドラッグ（左の丸からは逆向き） |
| 再帰の矢印を引く | 箱の右の丸から、同じ箱の左の丸までドラッグ |
| 別のファイルへ移す | 箱をドラッグして、移す先の枠の中で放す |
| 名前を変える | 名前をダブルクリック（Enterで確定、Escで取り消し） |
| 状態を変える | 箱の左のアイコンを押す |
| 削除 | 選択してごみ箱ボタン、右クリックのメニュー、またはDeleteキー |
| 複数選択 | Shiftを押しながら空白をドラッグ |
| 元に戻す / やり直す | ツールバーのボタン、または Ctrl+Z / Ctrl+Shift+Z |

箱や枠を選ぶと、右パネルに詳細が開きます。

### ホーム（プロジェクト一覧）

左上の月のアイコンを押すと、すべてのプロジェクトと完了率が並びます。行を押すと開きます。
作成、名前の変更、削除、JSONの読み込みもここでできます。起動したときは、前回のプロジェクトを直接開きます。

### 一覧

検索、状態、ファイルで絞り込み、列の見出しで並べ替えます。編集はキャンバスにもそのまま反映されます。
関数のないファイルは表示しません。

### 完了率

「完了」の関数の数 ÷ 全関数の数です。「保留」は未完了として数えます。

### 保存

操作が止まって0.6秒後に自動で保存します。同じプロジェクトを2つのタブで編集すると、後から保存した側に
「別のタブで変更されています」と出ます。再読み込みすると、そのタブの未保存の変更は失われます。
元に戻せるのは直近の100手までで、ページを再読み込みすると履歴は消えます。

## バックアップ

1つのプロジェクトなら、ヘッダーの「…」から「JSONを書き出す」を使います。
「JSONを読み込む」は常に新しいプロジェクトとして追加し、既存のものは上書きしません。

すべてまとめて残す場合:

```sh
docker compose exec -T app python -m app.backup dump > mona-backup.db
```

戻す場合（**今のデータはバックアップの内容に置き換わります**）:

```sh
docker compose down
docker compose run --rm -T app python -m app.backup restore < mona-backup.db
docker compose up -d
```

## テスト

```sh
scripts/test.sh
```

専用のコンテナ、ポート（8091）、volumeを使い、終わると消します。普段のデータには触れません。
Dockerのほかに、Node.js 20以上とChromiumが必要です。

| 場所 | 内容 |
|---|---|
| `backend/tests` | API、入力の検証、競合の検出、バックアップ |
| `frontend/tests` | 編集操作、自動整列、完了率、書き出し、翻訳キーの一致 |
| `e2e` | 実際のブラウザでの操作、見切れ、コントラスト比、ちらつき、外部通信の有無 |
| `scripts/test.sh` | 上の全部に加え、再起動後のデータの一致と、バックアップからの復元 |

ブラウザの場所が `/usr/bin/chromium` でなければ `CHROMIUM=/path/to/chrome`、
ポートを変えるなら `MONA_TEST_PORT=8092` を付けます。画面の画像は `e2e/shots` に残ります。

## 構成

```
backend/app      FastAPI + SQLite。APIはエラーコードだけを返す
frontend/src
  styles/        tokens.css に全部の色を定義
  i18n/          ja.json と en.json に全部の文言を定義
  lib/           画面に依存しない処理（編集操作、整列、書き出し）
  store/         状態、元に戻す、自動保存
  home/ canvas/ list/ panel/ header/ ui/
```

- **文言を増やす:** `ja.json` と `en.json` の両方に同じキーを足します。片方だけだとテストが失敗します。
- **色を変える:** `tokens.css` だけを直します。
- **データの場所:** volume `mona_mona-data` の `/data/mona.db`

主なライブラリ: React Flow、Zustand、dagre、Lucide、i18next、Tailwind CSS。
フォント: Nunito Sans、Noto Sans JP、JetBrains Mono（SIL Open Font License、同梱）。
