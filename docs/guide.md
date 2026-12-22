# Crescode guide

[Back to the README](../README.md) / [日本語](guide.ja.md)

## Start and stop

To use another port, run `CRESCODE_PORT=9000 docker compose up -d`. Crescode can only be opened from this computer.
To stop it, run `docker compose down`. Adding `-v` **deletes every design**.

The desktop icon needs Google Chrome or Chromium. After updating Crescode, run `scripts/desktop.sh install` again.
To remove the icon, run `scripts/desktop.sh uninstall`. Your designs are kept.

## Controls

| To do this | Do this |
|---|---|
| Add a file | Double-click an empty spot |
| Add a function | Click "+" on the file |
| Draw an arrow | Drag from the circle on the right of a function to the function it calls |
| See connections | Click a function |
| Change a status | Click the icon on the left of the function |
| Note a library | Click a function and add it under "Libraries" on the right |
| Rename | Double-click the name |
| Delete | Select and press Delete, or right-click |
| Undo / redo | Ctrl+Z / Ctrl+Shift+Z or Ctrl+Y |
| List projects | Click the moon icon at the top left |

Changes are saved automatically. Completion is the share of functions that are "Done". "On hold" counts as not done.

## Password

The first time you open Crescode, you choose whether to use a password. With "Yes", you log in from then on. With "No", you can start right away.
You can switch at any time with the lock icon at the top right, which is also where you change the password or log out.

The password is stored only as a bcrypt hash (based on Blowfish), never as plain text.
Designs themselves are not encrypted, so anyone who can control Docker on this computer can read them without the password.

If you forget the password, remove it with this command and set a new one. Your designs are kept.

```sh
docker compose exec app python -m app.auth reset
```

## Plugins

Add only the features you need. Click "…" at the top right, then "Plugins" and "Add from file", and choose a ZIP file.

| Plugin | What it does |
|---|---|
| `skeleton-python` | Creates Python files with empty functions from the design |
| `next-functions` | Shows functions you can start now because everything they call is done |

This command creates the ZIP files in `plugins/dist` (needs Python 3).

```sh
scripts/pack-plugins.py
```

Plugins run in isolation. They cannot use the network and can read only the design they are given.
If a plugin can change designs, Crescode says so when you add it.

## Backup

To export one project as JSON, use "…" at the top right. To back up everything, run:

```sh
docker compose exec -T app python -m app.backup dump > crescode-backup.db
```

Restoring **replaces all current data with the backup**. The password also goes back to the one in the backup.

```sh
docker compose down
docker compose run --rm -T app python -m app.backup restore < crescode-backup.db
docker compose up -d
```

## Development

Crescode is built with React, React Flow, FastAPI and SQLite. Run the tests with the command below.
They never touch your own data (needs Node.js 20 or later, Python 3 and Chromium).

```sh
scripts/test.sh
```

Texts are in `ja.json` and `en.json` under `frontend/src/i18n`, and colors are in `frontend/src/styles/tokens.css`.
