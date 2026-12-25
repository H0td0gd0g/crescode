<p align="center"><img src="frontend/public/icon.svg" alt="" width="160"></p>

<h1 align="center">Crescode</h1>

<p align="center">Draw program designs with the mouse and see how far along they are.<br>It runs entirely on your own computer.</p>

<p align="center"><a href="README.ja.md">日本語</a></p>

![Functions inside file boxes, connected by arrows](docs/images/en/overview.png)

**See at a glance everything a function connects to**

![The login function is selected, and the arrows and functions connected to it stand out](docs/images/en/connections.png)

<table>
<tr>
<td align="center"><img src="docs/images/en/connect.png" alt="Drawing an arrow from one function to another"><br>Draw lines to connect</td>
<td align="center"><img src="docs/images/en/status.png" alt="A menu with the statuses To do, In progress, Done and On hold"><br>Track progress</td>
<td align="center"><img src="docs/images/en/library.png" alt="A list of libraries with the version of each"><br>Keep library versions</td>
</tr>
</table>

**Draw the order of Win32 API calls, too**

![Three function boxes, each showing the APIs it calls in order, joined by arrows](docs/images/en/sequence.png)

Choose "Win32 API" when you create a project to draw, inside each function's box, the order in which it calls APIs.

## Get started

You need Docker with Compose v2.

```sh
docker compose up -d --build
```

Then open http://localhost:8888.

On Linux, you can also add an icon that starts Crescode with a click and stops it when you close the window.

```sh
scripts/desktop.sh install
```

The [guide](docs/guide.md) covers controls, passwords, plugins, backups and development.

## License

Copyright 2026 H0td0gd0g. Released under the [Apache License 2.0](LICENSE). The bundled fonts are under the SIL Open Font License 1.1.
