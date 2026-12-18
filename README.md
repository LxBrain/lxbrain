# LxBrain

**Local Markdown memory for AI agents.** Keep a profile, record decisions and pick up work in a new session, even when you change tools.

LxBrain stores two UTF-8 files you can inspect, edit and back up with a text editor. The CLI works offline after installation and has no runtime dependencies. It requires no API key, account or model provider.

## Quick start

Use Node.js 22 or later. To try the CLI from a source checkout before the first npm release, see [Run from source](#run-from-source).

Once version 0.1.0 is published, install it with npm.

```sh
npm install --global lxbrain@0.1.0
lxbrain init
lxbrain memory add "We chose Markdown so the notes are readable offline."
lxbrain memory add "Next step — test an export."
lxbrain memory show
```

For a one-off initialization after publication, use `npx lxbrain@0.1.0 init`.

### Resume a session

1. Edit `~/.lxbrain/profile.md` in your editor. Add preferences such as “Explain trade-offs in two sentences.”
2. Start a fresh session in your agent of choice. Give it access to the relevant files or paste only the excerpts you want to share.
3. Ask the agent to read the notes.

> What did we decide, why, and what should we do next? Cite the source file.

For the example above, the answer should cite `memory.md`, identify Markdown as the choice, explain offline reading and suggest testing an export. LxBrain 0.1.0 leaves context sharing to you. It does not configure agents, run models or send them your notes.

## Commands

| Command                     | Effect                                           |
| --------------------------- | ------------------------------------------------ |
| `lxbrain init`              | Create the workspace and its two Markdown files. |
| `lxbrain profile show`      | Print the profile exactly as stored.             |
| `lxbrain memory show`       | Print the full memory.                           |
| `lxbrain memory add "text"` | Append one Markdown bullet with a UTC timestamp. |
| `lxbrain --help` or `-h`    | Show commands and options.                       |
| `lxbrain --version` or `-v` | Print the installed version.                     |

Quote multi-word entries. Use `lxbrain memory add -- "- starts with a dash"` for text beginning with a hyphen. Errors go to standard error and return a nonzero exit code.

## Workspaces

The default workspace is personal and global.

```text
~/.lxbrain/
├── profile.md    # Preferences, background and working principles
└── memory.md     # Decisions, knowledge, next actions and journal
```

LxBrain uses the first available location in this order.

1. `--dir <path>` on the current command.
2. The `LXBRAIN_HOME` environment variable.
3. `.lxbrain` in your home directory.

Relative paths are resolved from the current working directory. Choose a separate folder for project notes to keep them out of the global memory.

```sh
lxbrain init --dir "./Project A/.lxbrain"
lxbrain --dir "./Project A/.lxbrain" memory add "Review the export format."
lxbrain --dir "./Project A/.lxbrain" memory show
```

Each workspace has its own profile and memory. Repeat `--dir` on each command or set `LXBRAIN_HOME` for the session. Version 0.1.0 does not discover project folders or combine workspaces automatically.

### Editing and recovery

- Edit either file directly. New entries go to the end of `memory.md`, even if you reorganize its headings.
- Repeating `init` with both regular files present leaves their contents untouched.
- If only one file exists, initialization stops before writing. Back up the existing file, then restore the missing one manually or initialize a separate directory and copy the missing template.
- LxBrain rejects symbolic links at the workspace directory or either file. Existing file permissions stay unchanged.

### Privacy

Files are plain text. On POSIX systems new directories request mode `0700` and new files `0600`. Keep private workspaces out of version control and use trusted directories. Command arguments may appear in shell history. Keep credentials and secrets out of your notes.

## Run from source

Use Node.js 24 for development. From a checkout of this repository, run the following commands.

```sh
npm ci --ignore-scripts
npm run build
node dist/cli.js init --dir ./.lxbrain
node dist/cli.js --dir ./.lxbrain memory add "Test a local export."
node dist/cli.js --dir ./.lxbrain memory show
```

## Contributing

Run `npm run check` to lint, check formatting, compile, run tests and verify an offline installation from the npm archive. See the [contribution guide](https://github.com/LxBrain/lxbrain/blob/main/CONTRIBUTING.md) and [changelog](https://github.com/LxBrain/lxbrain/blob/main/CHANGELOG.md).

## License

[MIT](./LICENSE) © 2026 LxBrain
