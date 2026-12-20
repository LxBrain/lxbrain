# Changelog

LxBrain follows [Semantic Versioning](https://semver.org/).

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
