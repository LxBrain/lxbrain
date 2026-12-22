# Changelog

LxBrain follows [Semantic Versioning](https://semver.org/).

## 1.0.1

### Changed

- The README now shows how to continue a study session in another AI assistant, what stays on your device and what you choose to share.
- The npm description and keywords highlight portable personal memory. Commands, note formats and dependencies are unchanged.

## 1.0.0

### Added

- `session check` reports whether the goal, latest decision, reason and next task are present without showing their text. It supports versioned JSON and exits with code 2 for missing or ambiguous fields.
- `session handoff` produces a short Markdown prompt with the same four facts and line references as `resume`. It marks unknowns and excludes personal files.

### Compatibility

- The stable interface covers the documented CLI, Markdown workspace and versioned JSON formats. Existing notes and settings need no migration.
- New agent guides start with `lxbrain resume` and use `context show` for details. Original guides stay installed and unchanged. The `saffron-v1` exercise keeps its original guide for comparable results.

## 0.9.0

### Added

- `session close` reviews a decision and its reason, a task, or both before appending them to project Markdown. Interactive use asks for confirmation. Scripts can preview explicit entries with `--dry-run` and save them with `--yes`.
- Session review reports an earlier open task by line number, detects unfinished code fences and rechecks every target before the first append.

The existing commands, personal settings, guide templates and project file format remain compatible.

## 0.8.0 — 2026-12-21

### Added

- `resume` reads the goal, latest decision, reason and next open task from project Markdown. It cites the file and line range for each known field and works without a model.
- `context inspect` reports selected files, UTF-8 sizes and omitted items without printing note contents. `context show` and `chat` accept `--max-bytes` to stop an oversized handoff before output or network access.
- `agent status [agent]` reviews local guides using the same conflict checks as installation. All three new commands support `--json`.

### Changed

- The Claude Code guide check rejects a linked `.claude` directory before inspecting nested instructions. Existing guide contents and workspace formats are unchanged.

## 0.7.0 — 2026-12-21

### Added

- `eval run` compares a local model across five independent cases using a fixed fictional project. Preview requests with `--dry-run` and include answers in a JSON report with `--json`.
- `eval prepare` creates isolated test directories for agents with no notes, prefilled instructions, project guides or an updated task. `eval score` checks answers from standard input offline.
- The report separates quoted phrases, exact facts, matching filenames and missing information. It flags ambiguous fields and measures the size of the notes.

## 0.6.0 — 2026-12-21

### Added

- `chat "question"` asks Ollama or LM Studio about the current project. Use saved preferences or specify `--provider` and `--model` for one session.
- `chat` starts an in-memory conversation. Use `/sources` to inspect the selected notes, `/clear` to forget earlier turns and `/exit` to quit.
- Chat shares the selection rules of `context show`, including `--only`, `--compact`, `--dir` and the explicit `--with-global` requirement for personal notes.
- `chat "question" --dry-run` previews the URL and request body offline. The CLI checks the model before sending notes, limits requests to loopback services and rejects redirects.

## 0.5.0 — 2026-12-21

### Added

- `context show --only decisions,tasks` selects sources before reading their content. The personal `profile` and `memory` sources also require `--with-global`.
- `context show --compact` keeps the last three decisions and the first three open tasks in file order. It retains indented reasons and reports how many list items were omitted.
- `context show --json` and `--format json` export a versioned object with scope, filename, content and omission count for each source. Selection and compact mode work in both formats.

The default Markdown handoff, project view, agent guides and workspace files remain unchanged.

## 0.4.0 — 2026-12-21

### Added

- Guided personal and project setup with optional profile fields, a project goal and a confirmation step.
- Personal assistant and model preferences in `config.json`. Use `configure` to change them and `config show` to inspect them. Context exports always exclude this file.
- Shared `AGENTS.md` choices for Cursor, GitHub Copilot, OpenCode and other compatible tools, plus `GEMINI.md` for Gemini CLI. Project setup checks for conflicts and writes shared guides once.
- `agent detect` for command discovery and `agent detect --models` for optional local Ollama and LM Studio model listings.

### Changed

- New workspaces prompt in a terminal outside CI. Use `--no-interactive` for the template-only workflow or `--interactive` to add preferences and guides to existing workspaces. Existing notes remain intact.

## 0.3.0 — 2026-12-20

### Added

- `context show` builds a Markdown handoff with source labels and full project notes. Personal files require `--with-global`.
- `agent init codex` and `agent init claude` create project guides that refer to live notes. Use `--dry-run` to preview them.
- Checks for conflicting instructions, symbolic links and global agent configuration directories.
- An optional Codex CLI check for guide discovery in a temporary Git repository.

## 0.2.0 — 2026-12-20

### Added

- Independent project workspaces with editable `context.md`, `decisions.md` and `tasks.md`.
- Project discovery from subdirectories, bounded by the nearest workspace, Git root and home directory.
- `decision add` with a required `--why` rationale and `task add` with Markdown checkboxes.
- `project show` with named sources and optional personal context via `--with-global`.
- Checks for nested workspaces, partial initialization, symbolic links and compatibility with 0.1.0 files.

## 0.1.0 — 2026-12-18

### Added

- An offline CLI with help, version output and configurable workspace selection via `--dir` or `LXBRAIN_HOME`.
- Non-destructive initialization of `profile.md` and `memory.md` in a local directory.
- Profile and memory display, plus timestamped Markdown entries appended with `memory add`.
- Automated checks for workspace isolation, file preservation and installation from the npm archive.
