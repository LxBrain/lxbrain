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

Add a regression test for bug fixes. Use temporary workspaces and exercise failure paths as well as successful commands. A CLI test proves what is on disk. Report any agent-based resumption experiment separately, with the agent used, the files supplied and the observed result.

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
