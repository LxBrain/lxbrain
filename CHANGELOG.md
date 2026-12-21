# Changelog

LxBrain follows [Semantic Versioning](https://semver.org/).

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
