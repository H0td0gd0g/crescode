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
| Show what runs in what order in a file | Drag from the circle under a function to the one that runs next. A second arrow makes a branch |
| Add a new function that runs next | Drag from the circle under a function to an empty spot |
| See everything a function is connected to | Click the function. Thick arrows are direct, thin ones lead further |
| Change a status | Click the icon on the left of the function |
| Note a library and its version | Click a function and add them under "Libraries" on the right |
| List all libraries, or export them as JSON | "Libraries" above the canvas |
| Rename | Double-click the name |
| Delete | Select and press Delete, or right-click |
| Undo / redo | Ctrl+Z / Ctrl+Shift+Z or Ctrl+Y |
| List projects | Click the moon icon at the top left |

### Order of Win32 API calls

Choose the type "Win32 API" when you create a project. To switch an existing project, use "Change name and type".
The order you draw is shown right inside the function's box in the overview.

| To | Do this |
|---|---|
| Open a function | Click the list icon on the right of the function, or double-click the APIs in its box |
| Add APIs in order | "Add API". It goes after the selected one |
| Make a branch | Drag from the circle under an API to an empty spot |
| Join an API that is already there | Drag from the circle under an API to that one |
| Go back | "Back to overview" at the top left |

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

Add only the features you need. Download a ZIP file from [Crescode plugins](https://github.com/CrescodePlugins).
Then click "…" at the top right, choose "Plugins" and "Add from file", and pick the ZIP as it is.

To write your own, see [Make a plugin](https://github.com/CrescodePlugins/plugin-template/blob/main/docs/making-plugins.md).

Plugins run in isolation. They cannot use the network and can read only the design they are given.
If a plugin can change designs, Crescode says so when you add it.

## Editors

These show your design beside the code and jump to a function when you choose it.

- [Crescode for VS Code](https://github.com/CrescodePlugins/crescode-vscode)
- [Crescode for JetBrains](https://github.com/CrescodePlugins/crescode-jetbrains) (CLion, PyCharm, IntelliJ IDEA and others)

Install them in the editor, not from "Plugins" in Crescode.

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
