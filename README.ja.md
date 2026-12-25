<p align="center"><img src="frontend/public/icon.svg" alt="" width="160"></p>

<h1 align="center">Crescode</h1>

<p align="center">プログラムの設計図をマウスで描いて、どこまでできたかを見るアプリです。<br>自分のPCの中だけで動きます。</p>

<p align="center"><a href="README.md">English</a></p>

![ファイルの箱の中に関数が並び、矢印でつながっている画面](docs/images/ja/overview.png)

**どこまでつながっているか、ひと目でわかる**

![loginを選び、つながっている関数と矢印が強調された画面](docs/images/ja/connections.png)

<table>
<tr>
<td align="center"><img src="docs/images/ja/connect.png" alt="関数から別の関数へ矢印を引いているところ"><br>線を引いてつなぐ</td>
<td align="center"><img src="docs/images/ja/status.png" alt="未着手、作業中、完了、保留から状態を選ぶメニュー"><br>進み具合を付ける</td>
<td align="center"><img src="docs/images/ja/library.png" alt="ライブラリとバージョンの一覧"><br>ライブラリのバージョンを残す</td>
</tr>
</table>

**Win32 APIを呼び出す順番も描ける**

![3つの関数の箱の中に、それぞれが呼び出すAPIが順番に並び、矢印でつながっている画面](docs/images/ja/sequence.png)

プロジェクトを作るときに「Win32 API」を選ぶと、関数の箱の中に、APIを呼び出す順番を描けます。

## 始める

Docker（Compose v2）が必要です。

```sh
docker compose up -d --build
```

http://localhost:8888 を開きます。

Linuxでは、クリックで起動し、閉じると止まるアイコンも作れます。

```sh
scripts/desktop.sh install
```

操作方法、パスワード、プラグイン、バックアップ、開発については[手引き](docs/guide.ja.md)にあります。

## ライセンス

Copyright 2026 H0td0gd0g。[Apache License 2.0](LICENSE) で公開しています。同梱フォントは SIL Open Font License 1.1 です。
