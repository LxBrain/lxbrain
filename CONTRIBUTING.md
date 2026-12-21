# Contributing to LxBrain

LxBrain aims to make personal memory portable across AI tools. Keep the local workflow simple, preserve hand-edited Markdown and use fictional data in examples and tests.

## Development

Use Node.js 24 and npm. If you use nvm, run `nvm use` in the repository. CI checks the latest Node.js 22 and 24 releases.

```sh
npm ci --ignore-scripts
npm run build
node dist/cli.js --help
npm run check
```

Use temporary directories for manual checks. Pass `--dir` on every command or test discovery from a temporary project. Set `LXBRAIN_HOME` to a separate absolute temporary path when testing `--with-global`.

## Code layout

- `src/cli.ts` handles arguments, output and exit codes.
- `src/core.ts` handles personal memory and shared entry formatting.
- `src/project.ts` handles project discovery, decisions, tasks and the combined view.
- `src/context.ts` selects notes, measures their UTF-8 size and renders Markdown or JSON.
- `src/compact.ts` identifies list items outside fences and keeps indented explanations together.
- `src/resume.ts` extracts project facts, checks readiness and renders the short handoff.
- `src/session.ts` reviews the end of a session and plans project-only appends.
- `src/prompts.ts` shares input and confirmation handling between setup and session review.
- `src/agents.ts` checks and generates project guides using shared conflict rules.
- `src/onboarding.ts` prompts for personal and project setup, previews changes and requests confirmation.
- `src/preferences.ts` validates personal tool settings and handles updates to `config.json`.
- `src/detection.ts` checks for executables and handles optional loopback model listings.
- `src/local.ts` handles fixed loopback endpoints, transport limits and errors.
- `src/chat.ts` selects the local model, checks metadata and manages questions and in-memory history.
- `src/benchmark.ts` defines the fictional project, the shared question and the scoring rules.
- `src/evaluation.ts` prepares agent cases, runs independent local requests and formats evaluation reports.
- `src/storage.ts` owns filesystem checks, exclusive creation and append-only writes.
- `src/templates.ts` holds the generic Markdown templates.

Keep terminal behavior in the CLI and use Node.js built-ins where practical. Discuss new runtime dependencies or changes to the on-disk format before implementation.

## Tests and packaging

| Command                | Purpose                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `npm run format`       | Format tracked source and documentation with Prettier.                                                     |
| `npm run lint`         | Run ESLint with zero warnings allowed.                                                                     |
| `npm test`             | Build and run core and CLI tests using the Node.js test runner.                                            |
| `npm run test:package` | Pack, check the exact file list, install offline in a temporary directory and invoke the installed binary. |
| `npm run check`        | Run all checks including formatting and package verification.                                              |
| `npm run test:codex`   | Optionally check instruction discovery with Git and a local Codex CLI supporting `debug prompt-input`.     |

Add a regression test for bug fixes. Use temporary workspaces and exercise failure paths as well as successful commands. The optional Codex check uses an isolated home and a temporary Git repository. It inspects the rendered input without asking a model to respond. It runs separately from CI.

Use `--interactive` with scripted answers to test guided setup. Verify cancellation, compatibility with existing Markdown and separation between personal settings and project exports. Keep network tests independent of real services by mocking the HTTP transport. Detection must never start a tool or send workspace data.

For context changes, check the default Markdown against the previous release. Keep both formats on the same selection and filtering path. Test omission counts, multi-line entries, fenced examples, empty files and explicit access to personal sources. Keep machine-specific paths and tool preferences out of export metadata.

For chat changes, test the exact outgoing requests against a mock transport. A preview must work offline. Test rejection of unknown or remote models before sharing notes, history reset and failure paths without leaking server error bodies. For a live check, create a fictional project, ask about one recorded decision, follow up about a task, then ask for a missing fact. Compare each answer to `/sources`. Record model quality separately from transport and isolation results.

For `session close`, test cancellation, piped input, an earlier open task and stale or invalid files before either append. For `resume`, check the exact line ranges and repeat after manual edits. Use both the full and updated fictional projects. Test duplicate headings and missing reasons. Check that `context inspect` counts the bytes in the selected export and that an over-limit chat makes no HTTP requests. Verify `agent status` against `agent init` with pre-existing, edited and linked files.

For 1.x, preserve the documented Markdown layout and versioned JSON contracts. The check command returns exit code 2 with a diagnostic on standard output when facts are missing or ambiguous. Test this separately from exit code 1 on an invalid workspace. Ensure previous guides remain recognized, including the original `saffron-v1` instructions.

### Manual session check

Use `lxbrain eval prepare <agent> <case>` and `lxbrain eval score <agent> <case>` for a reproducible extraction test. Verify that `eval run --dry-run` matches the actual requests and that full, compact and updated messages match regular chat previews. Record any change to the facts, question or grading rules with a new benchmark ID so results remain comparable. Keep raw answers out of the repository.

Create two fictional projects with different decisions. Install the guide in each, then open a fresh Codex or Claude Code session in one of them. Ask for the decision, rationale and next action with source files. Check that the answer cites `decisions.md` and `tasks.md` and omits the second project's notes and personal data. Edit one note, start another session and repeat. Record the agent version, sources and observed answer separately from CLI test results.

For a comparison, use the same question in fresh directories with no notes, with the same facts written directly in the agent's instruction file, and with a generated guide and LxBrain notes. Ask about one deliberately missing fact. Score correct facts, unsupported claims and source citations separately. Note whether the agent actually read the notes, whether automatic memory was enabled and which model ran. A manually populated instruction file and automatic recall are separate controls.

## Pull requests

1. Branch from `main` and keep changes focused.
2. Use Conventional Commits such as `feat: add a memory command` or `fix: preserve edited profiles`.
3. Update the README and changelog for user-visible changes. Run `npm run check`.
4. Explain the behavior change and the checks you ran. Exclude credentials, private paths, local workspaces and generated archives.

## Release checks

Use Semantic Versioning. Review the version, changelog, license, public package metadata and the contents of the actual tarball. Run these checks from a clean checkout after `npm run check`.

```sh
npm whoami
npm view lxbrain version
archive=$(npm pack --silent)
tar -tzf "$archive"
npm publish "./$archive" --access public --dry-run
```

Check that the archive contains only the license, README, npm manifest and expected compiled modules. A dry run does not prove that the account can publish. Public releases require explicit maintainer approval. CI only runs checks.
