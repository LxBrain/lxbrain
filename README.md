# LxBrain

**Local Markdown memory for AI agents.** Save a decision, the reason behind it and the next step. Pick up work in a new session, even when you change tools.

LxBrain keeps personal notes in your home directory and project notes alongside your code. The CLI works offline after installation, uses no runtime dependencies and leaves every file editable in a text editor. No API key, account or model provider is required.

## Installation

Use Node.js 22 or later. To install the latest published version from [npm](https://www.npmjs.com/package/lxbrain), run the following commands.

```sh
npm install --global lxbrain
lxbrain --version
```

Project commands require **0.2.0 or later**. If npm still reports 0.1.0, use [the source checkout](#run-from-source) to try project memory.

## Quick start

From the root of a project, create its local memory. If the notes are private, add `.lxbrain/` to your project's ignore rules before committing any changes.

```sh
lxbrain project init
lxbrain decision add "Use Markdown" --why "Read notes offline"
lxbrain task add "Test an export"
lxbrain project show
```

Edit `.lxbrain/context.md` to describe the project goal and current state. When you finish an action, change `[ ]` to `[x]` in `.lxbrain/tasks.md`.

### Resume a session

1. Open a new terminal anywhere inside the project and run `lxbrain project show`.
2. Review the output. Share the relevant sections with your agent or give it access to the three project files.
3. Ask the agent to read the notes.

> What did we decide, why, and what should we do next? Cite the source files.

For the example above, a useful answer would be “We chose Markdown to keep notes readable offline (`decisions.md`). Next, test an export (`tasks.md`).”

LxBrain labels each section with its source. You choose what to share. The CLI does not configure agents or send them your notes.

## Personal and project memory

```text
~/.lxbrain/                 # Personal workspace
├── profile.md              # Preferences, background and working principles
└── memory.md               # Cross-project knowledge and journal

my-project/.lxbrain/        # Project workspace
├── context.md              # Goal, current state and constraints
├── decisions.md            # Choices, UTC timestamps and reasons
└── tasks.md                # Next actions as Markdown checkboxes
```

The two workspaces are independent. You can use a project without initializing a personal workspace. To include both in a single view, initialize your personal files first.

```sh
lxbrain init
lxbrain memory add "Prefer examples that work offline."
lxbrain project show --with-global
```

Only `--with-global` adds your personal profile and memory to the project view. It reads both workspaces without copying or changing their files. If either personal file is missing, the command fails without printing a partial view.

### How LxBrain finds a workspace

- `project init` creates `.lxbrain/` in the current directory. Run it at the intended project root.
- Other project commands search upward for the nearest `.lxbrain/`. They check the Git root and stop there, including worktrees with a `.git` file. Outside Git, discovery stops before your home directory or the filesystem root. An incomplete workspace blocks the search.
- Personal commands use `LXBRAIN_HOME` or default to `~/.lxbrain`, even inside a project. Use an absolute path for `LXBRAIN_HOME` to keep it stable across directories.
- `--dir <path>` selects the exact workspace folder for the command. It takes precedence over discovery or the personal default. Relative paths start at the current working directory. With `project show --with-global`, `--dir` selects the project and the personal location still comes from `LXBRAIN_HOME` or the default.

For example, read a different project without changing directories.

```sh
lxbrain project show --dir "../Project A/.lxbrain"
```

### Upgrading from 0.1.0

Existing personal commands and paths keep working. If you used `lxbrain init --dir ./.lxbrain` inside a project, run `lxbrain project init` at that project's root. This adds the three project files alongside your existing `profile.md` and `memory.md`. It leaves both original files untouched.

Use `lxbrain memory show --dir ./.lxbrain` to read the earlier notes. Copy relevant information into the project files at your discretion. LxBrain never imports those notes into the project view automatically.

## Commands

| Command                                        | Effect                                                         |
| ---------------------------------------------- | -------------------------------------------------------------- |
| `lxbrain project init`                         | Create the three project templates.                            |
| `lxbrain project show`                         | Print project context, decisions and tasks with source labels. |
| `lxbrain project show --with-global`           | Include the personal profile and memory in the output.         |
| `lxbrain decision add "choice" --why "reason"` | Append a timestamped decision and its required rationale.      |
| `lxbrain decision show`                        | Print the decision log.                                        |
| `lxbrain task add "text"`                      | Append an unchecked action.                                    |
| `lxbrain task show`                            | Print the task file including completed actions.               |
| `lxbrain init`                                 | Initialize the personal profile and memory.                    |
| `lxbrain profile show`                         | Print the personal profile.                                    |
| `lxbrain memory show`                          | Print the personal memory.                                     |
| `lxbrain memory add "text"`                    | Append a personal note with a UTC timestamp.                   |
| `lxbrain --help` or `-h`                       | Show commands and options.                                     |
| `lxbrain --version` or `-v`                    | Print the installed version.                                   |

Quote multi-word entries. Use `lxbrain memory add -- "- starts with a dash"` for text beginning with a hyphen. Errors go to standard error and return a nonzero exit code.

## Editing and privacy

- Edit any file directly. New entries go to the end of the relevant file, even if you reorganize its headings.
- Repeating either initialization command leaves existing files untouched. If only some required files exist, initialization stops before writing. Back up your work, initialize a separate directory with `--dir` and copy only missing templates.
- Use trusted directories. LxBrain rejects symbolic links at the workspace folder or its Markdown files. On POSIX systems new directories request mode `0700` and files `0600`. Existing permissions stay unchanged.
- Notes are plain text. Keep credentials out of them. Command arguments may appear in shell history. Review notes before sharing them with agents or committing them to Git.

## Run from source

Use Node.js 24 for development. From a checkout of this repository, try the compiled CLI in an isolated folder.

```sh
npm ci --ignore-scripts
npm run build
demo=$(mktemp -d)
node dist/cli.js project init --dir "$demo"
node dist/cli.js decision add "Use Markdown" --why "Read notes offline" --dir "$demo"
node dist/cli.js task add "Test an export" --dir "$demo"
node dist/cli.js project show --dir "$demo"
```

## Contributing

Run `npm run check` to lint, check formatting, compile, run tests and verify an offline installation from the npm archive. See the [contribution guide](https://github.com/LxBrain/lxbrain/blob/main/CONTRIBUTING.md) and [changelog](https://github.com/LxBrain/lxbrain/blob/main/CHANGELOG.md).

## License

[MIT](./LICENSE) © 2026 LxBrain
