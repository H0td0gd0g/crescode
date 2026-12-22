<p align="center"><img src="frontend/public/icon.svg" alt="" width="160"></p>

<h1 align="center">Crescode</h1>

<p align="center">プログラムの設計図をマウスで描いて、どこまでできたかを見るアプリです。<br>自分のPCの中だけで動きます。</p>

![ファイルの箱の中に関数が並び、矢印でつながっている画面](docs/images/overview.png)

## 使い方

### 1. 箱を置く

何もないところをダブルクリックするとファイルの箱ができます。箱の「+」で関数を足します。

### 2. つなぐ

関数の右の○から、呼び出す関数までドラッグします。

<img src="docs/images/connect.png" alt="関数から別の関数へ矢印を引いているところ" width="640">

### 3. つながりを見る

関数を押すと、関係する矢印だけが光ります。右には、呼び出す関数と呼び出し元が並びます。

![loginを選び、つながっている関数と矢印が強調された画面](docs/images/connections.png)

### 4. 進み具合を付ける

左のアイコンを押して状態を選びます。完了率は自動で計算されます。

<img src="docs/images/status.png" alt="未着手、作業中、完了、保留から状態を選ぶメニュー" width="640">

### 5. 使うライブラリを書く

右の欄に書いておくと箱に印が付き、押すと一覧が出ます。

<img src="docs/images/library.png" alt="関数が使うライブラリの一覧" width="640">

## 始める

Docker（Compose v2）が必要です。

```sh
docker compose up -d --build
```

http://localhost:8080 を開きます。

Linuxでは、クリックで起動し、閉じると止まるアイコンも作れます。

```sh
scripts/desktop.sh install
```

パスワード、プラグイン、バックアップ、開発については[手引き](docs/guide.md)にあります。

## ライセンス

Copyright 2026 H0td0gd0g。[Apache License 2.0](LICENSE) で公開しています。同梱フォントは SIL Open Font License 1.1 です。
