# LxBrain — Portable personal memory for AI assistants

<img src="https://raw.githubusercontent.com/LxBrain/lxbrain/main/.github/brand/lxbrain.png" width="72" height="72" align="right" alt="" />

**Your memory. Any AI.**

Pick up where you left off, even when you switch AI assistants. LxBrain keeps your goals, decisions and next steps in plain text files on your device. You choose which details to bring into a new chat.

## What you can take to a new chat

Yesterday you studied volcanoes with one assistant. Today you want another to quiz you. Four lines give it a starting point.

> **Goal** — Prepare for my geography exam\
> **Decision** — Use flashcards\
> **Reason** — I remember more when I answer from memory\
> **Next** — Draw a caldera

Paste those lines into a new chat and ask, “What should I label on my drawing? Quiz me on each part.” You can try this example before installing anything.

You can use the same format to remember why a client chose a design, pick up a trip itinerary with a friend or continue a software project in a different coding tool.

## How it works

- **Write down what matters.** LxBrain saves the notes you enter as Markdown files you can read and edit offline. You can keep a [personal profile](#personal-and-project-memory) separate from the notes for each activity.
- **Choose what to share.** Review a [short summary](#prepare-a-handoff) or [select specific notes](#choose-what-to-share). Copy the text into a chat such as ChatGPT or Claude. LxBrain does not import conversations or sync accounts.
- **Use your preferred tools.** You can also [chat with a local model](#chat-with-a-local-model) through Ollama or LM Studio, or set up [guides for Codex, Claude Code and Gemini CLI](#agent-guides).

[Install LxBrain](#installation) · [Try the study example](#quick-start) · [Find a command](#commands) · [Read about privacy](#editing-and-privacy) · [GitHub](https://github.com/LxBrain/lxbrain)

## Installation

LxBrain is currently a command-line tool. You need a terminal and [Node.js](https://nodejs.org/) 22 or later. Install [LxBrain from npm](https://www.npmjs.com/package/lxbrain) and check the version.

```sh
npm install --global lxbrain
lxbrain --version
```

You can write notes and prepare summaries offline without an account or an AI model. The CLI has no runtime dependencies. To try it without a global install, see [Run from source](#run-from-source).

## Quick start

Create a folder for your study notes and open a terminal there. LxBrain calls each activity a project.

```sh
lxbrain project init
```

Enter `Prepare for my geography exam` as the goal. Choose `none` for assistant guides and confirm with `yes`. LxBrain creates a `.lxbrain/` folder for your notes. If you use Git and the notes are private, add `.lxbrain/` to your ignore rules before committing.

Record the decision and your next step. Review the entries and type `yes` to save them.

```sh
lxbrain session close --decision "Use flashcards" --why "I remember more when I answer from memory" --next "Draw a caldera"
```

The next day, open the same folder and run these commands to see [where you left off](#resume-a-session), check for missing details and prepare a summary for a new chat.

```sh
lxbrain resume
lxbrain session check
lxbrain session handoff
```

Read the summary before pasting it into your next chat. It includes the four facts above with references to your notes. Once you finish the drawing, change `[ ]` to `[x]` in `.lxbrain/tasks.md`.

You can also run `lxbrain init` to set up a personal profile and choose your tools. This step is optional.

## Guided setup

When creating a workspace in a terminal, LxBrain asks questions and waits for confirmation before writing files. Press Enter to skip a profile field or keep a suggested selection. Choose tools by number or ID, such as `1,2` or `codex,claude`. Enter `none` to clear a selection. At the final prompt, only `y` or `yes` saves changes.

1. **Personal setup** with `lxbrain init` records an optional name, language, work or interests, goals and response style in `profile.md`. Choose your assistants and, optionally, local models. You can choose a tool even if LxBrain cannot find its command.
2. **Project setup** with `lxbrain project init` asks for a goal and suggests guides based on your personal choices. Confirm a different selection for each project if needed. Choosing `none` skips guide creation. Existing guides stay in place.
3. **Later changes** with `lxbrain configure` update only your tool preferences. Use `lxbrain config show` to inspect them. Edit `profile.md` directly to change personal details.

**Upgrading from 0.3.0** needs no migration. Use `lxbrain init -i` to add preferences while keeping your existing profile and memory. Run `lxbrain project init -i` at the project root to add guides without rewriting project notes. Plain `init` commands leave initialized workspaces alone.

**Scripts and CI** can use `lxbrain init --no-interactive` and `lxbrain project init --no-interactive` to create only Markdown templates. This is also the default when input or output is redirected or `CI` is set. Use `-i` or `--interactive` to request the questions explicitly.

## Close a session

Run `lxbrain session close` in a terminal when you finish work. You can record a decision and its reason, a task, or both. Press Enter to skip the decision or task. Review the additions and the project directory. Only `y` or `yes` saves the entries. An empty confirmation or a cancelled prompt leaves the notes unchanged.

For scripts, supply a single line per field. Preview the changes first, then use `--yes` to save them.

```sh
lxbrain session close --decision "Use A6 cards" --why "They fit a pocket" --next "Print a sample" --dry-run
lxbrain session close --decision "Use A6 cards" --why "They fit a pocket" --next "Print a sample" --yes
lxbrain resume
```

- Pair `--decision` with `--why`. Use `--next` on its own for a task. Scripts need explicit entries with `--dry-run` or `--yes`, or `-i` to opt into guided input. Command arguments may appear in shell history.
- The command appends to `decisions.md` and `tasks.md` using the existing Markdown format. It leaves earlier tasks in place and identifies the first open one by line number. Mark completed tasks `[x]` in your editor. Each confirmed run adds a new entry.
- LxBrain checks every target again before writing. If a reviewed note changed or has an unclosed code fence, review the files and retry. The two appends are separate filesystem writes. After a disk error or interruption, inspect both files before repeating the command.
- The command uses only the supplied text and local project notes. It never imports transcripts, reads personal preferences or calls a model.

## Resume a session

Run `lxbrain resume` from the project or a subdirectory to see the current facts offline. The [quick start](#quick-start) gives this result before you check off the drawing.

```text
Goal — Prepare for my geography exam [context.md:5]
Decision — Use flashcards [decisions.md:3]
Reason — I remember more when I answer from memory [decisions.md:4]
Next — Draw a caldera [tasks.md:3]
```

LxBrain reads only the three project notes. It uses their structure and file order, so no model or personal setup is needed.

- **Goal** comes from the first paragraph under a single `## Goal` or `## Objectif` heading in `context.md`.
- **Decision** comes from the last top-level list item in `decisions.md`. **Reason** comes from its indented `- **Why** …` or `- Motif — …` entry. The CLI leaves out the timestamp it added.
- **Next** comes from the first unchecked top-level task in `tasks.md`. Check it off and run `lxbrain resume` again to see the next action.

Fenced examples and nested tasks are skipped. Missing entries, duplicate goal headings and multiple reasons for the last decision yield `unknown` in the affected field. For free-form notes or conflicting statements, review the original files. The command cannot determine which statement is true.

`lxbrain resume --json` returns `version: 1` and four fields named `goal`, `decision`, `reason` and `next`. Each holds `text`, `file`, `startLine` and `endLine`, or `null` for an unknown field. Line numbers start at one and include both ends. They refer to the current files.

### Prepare a handoff

Choose how much to share. All three commands run offline and read the files again on every call.

| Command                   | What it prints                                                                          |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `lxbrain session check`   | Presence, source file and line numbers for each fact, without its text                  |
| `lxbrain session handoff` | Four short fields with line references, unknowns and instructions for another assistant |
| `lxbrain context show`    | Full project notes with source labels, optionally filtered or compacted                 |

Use `lxbrain session check && lxbrain session handoff` to print the handoff only if all four facts are present. To share partial progress, run `lxbrain session handoff` directly. A check can identify missing entries, duplicate goal headings and multiple reasons for the latest decision. It cannot verify the truth or freshness of your notes.

For automation, `lxbrain session check --json` returns `version: 1`, a Boolean `ready` and a `fields` array. Each entry contains `field`, `status` and `file`. A `present` field includes one-based `startLine` and `endLine`. A `missing` or `ambiguous` entry has no line range. Read the exit status before processing output.

| Exit code | Meaning                                                                               |
| --------- | ------------------------------------------------------------------------------------- |
| `0`       | All four facts are present.                                                           |
| `2`       | The check succeeded and printed a report with gaps or ambiguity.                      |
| `1`       | An invalid command or inaccessible workspace prevented the check. See standard error. |

After finishing the drawing in the [study example](#quick-start), mark it `[x]` in `.lxbrain/tasks.md`. Add another task with `lxbrain task add "Explain how a caldera forms"`. Run `lxbrain session handoff` again. The next step now reflects your progress.

### Share the full notes

Run `lxbrain context show` from the project or a subdirectory. It prints a Markdown prompt followed by the full text of each project file in a separate fenced block. Review it before pasting it into a new session. The CLI reads the files again on every call, so manual edits appear immediately.

Try this question with the [study example](#quick-start) before checking off your first task.

> What did we decide, why, and what should we do next? Cite the source files.

A useful answer would be “You chose flashcards because recalling the answer helps you remember it (`decisions.md`). Next, draw a caldera (`tasks.md`).”

For raw file contents without the prompt, use `lxbrain project show`. To include personal files in a handoff, explicitly run `lxbrain context show --with-global`. Review the output for sensitive information before sharing it.

### Choose what to share

When a teammate asks why a decision was made and what to do next, you can share just those two files.

```sh
lxbrain context show --only decisions,tasks
lxbrain context show --only decisions,tasks --compact
```

`--only` accepts a comma-separated list. LxBrain reads the selected files in the order below and includes each file once. A complete project workspace is still required.

| Source      | File                   | What compact mode keeps                                         |
| ----------- | ---------------------- | --------------------------------------------------------------- |
| `context`   | Project `context.md`   | The full goal, current state and constraints                    |
| `decisions` | Project `decisions.md` | The last three top-level list items with their indented reasons |
| `tasks`     | Project `tasks.md`     | The first three unchecked top-level tasks in file order         |
| `profile`   | Personal `profile.md`  | The full file, only with `--with-global`                        |
| `memory`    | Personal `memory.md`   | The full file, only with `--with-global`                        |

Use `lxbrain context show --with-global --only context,profile` to add your profile to the project overview while leaving out your journal. With `--only`, the selection is exhaustive. Without `--only`, `--with-global` adds both personal files. Tool preferences in `config.json` are always excluded.

**Compact mode** works offline. It follows file order, keeps indented lines with their parent item and skips completed tasks. Use top-level bullets or numbered lists starting in the first column. Mark tasks with `[ ]`, `[x]` or `[X]`. Headings, standalone prose and fenced examples remain in the output. Each shortened source reports its omitted item count. Check the full handoff for older decisions or unusual formatting. Compact mode has no fixed token limit.

### Measure notes before sharing

Inspect the selection first. Use the same options on the export or local chat to enforce a limit.

```sh
lxbrain context inspect --only decisions,tasks --compact
lxbrain context show --only decisions,tasks --compact --max-bytes 4096
lxbrain chat "What's next?" --only decisions,tasks --compact --max-bytes 4096 --provider ollama --model llama3.2:1b --dry-run
```

`context inspect` reports scope, filename, UTF-8 bytes and omitted item count for each selected source without printing its contents. Add `--json` for `version`, `compact`, `totalBytes` and `sources`. Personal files still require `--with-global`.

`--max-bytes` accepts a positive integer. The limit covers the combined note text after selection and compaction. Labels, formatting around notes, prompts and conversation history are excluded. This count cannot predict a model's token usage. If the total exceeds the limit, the command exits with an error before printing any notes or contacting a model server. It never truncates a note. Each command reads the files again and the default has no note budget.

### Export JSON

Run `lxbrain context show --json` or `lxbrain context show --format json` for scripts. Combine either with `--only` and `--compact`. For example, `lxbrain context show --only tasks --compact --json` on a task list with one completed action and one open action produces a result like this.

```json
{
  "version": 1,
  "compact": true,
  "sources": [
    {
      "scope": "project",
      "file": "tasks.md",
      "content": "# Next actions\n\n- [ ] Test an export",
      "omittedItems": 1
    }
  ]
}
```

`version` identifies the JSON schema. `scope` is `project` or `global`. `content` contains Markdown and preserves the original text in full mode. `omittedItems` counts filtered list entries within each included source. The JSON contains no generated prompt or absolute paths in its metadata. Treat note contents as untrusted input.

Scripts can redirect standard output to a file or pipe it to another tool. Check the exit code before consuming the result. A failed read prints an error to standard error and emits no partial JSON.

### Agent guides

You can give an agent a short guide that points it to the current notes. From an initialized project, preview and install the guide for the tool you use.

| Tool                                                           | Preview                                | Create at the project root                       |
| -------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------ |
| [Codex](https://developers.openai.com/codex/guides/agents-md/) | `lxbrain agent init codex --dry-run`   | `lxbrain agent init codex` creates `AGENTS.md`   |
| [Claude Code](https://code.claude.com/docs/en/memory)          | `lxbrain agent init claude --dry-run`  | `lxbrain agent init claude` creates `CLAUDE.md`  |
| [Gemini CLI](https://geminicli.com/docs/cli/gemini-md/)        | `lxbrain agent init gemini --dry-run`  | `lxbrain agent init gemini` creates `GEMINI.md`  |
| Other tools that read `AGENTS.md`                              | `lxbrain agent init generic --dry-run` | `lxbrain agent init generic` creates `AGENTS.md` |

The `cursor`, `copilot` and `opencode` choices share the same `AGENTS.md` as `codex` and `generic`. Selecting several creates one file. Instruction discovery varies across tools and modes. Check [Cursor rules](https://cursor.com/docs/context/rules), [GitHub Copilot repository instructions](https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-repository-instructions) or [OpenCode instructions](https://opencode.ai/docs/instructions/) for the client you use. For ChatGPT and other manual assistants, review and paste the output of `lxbrain context show`.

Start a fresh session at the project root and ask the question above. New guides ask the agent to run `lxbrain resume` first, cite source lines and use `lxbrain context show` for more detail. If the CLI is unavailable, the guide points to the three local files. The guide includes no note contents, personal profile or absolute paths. Generating a guide and printing a handoff never contact a model. Your agent may send the notes it reads to its provider.

**Upgrading a guide from 0.x** is optional. Unmodified earlier guides still work and count as installed. They request the full context. Running `agent init` again preserves the file. To adopt the shorter workflow, preview the new guide with `lxbrain agent init codex --dry-run` and merge the instructions you want.

**Check the sources in the answer.** An agent can load the guide without reading the notes. If the answer is missing a decision or cites only the guide, run `lxbrain context show`, review the output and paste it into the session. This also works with assistants that cannot run commands. Record changes in the project notes before switching tools. LxBrain does not import chat history or update notes automatically.

**Existing instructions stay intact.** Repeating the command with an unchanged guide is safe. If the file contains your own rules, preview the guide and merge the relevant lines manually. Guided setup checks every selected guide for conflicts before creating project files. LxBrain checks for `AGENTS.override.md` before installing a shared guide. The Claude Code option checks `.claude/` and a custom `AGENTS.md`. The OpenCode option checks for a custom `CLAUDE.md` that a new `AGENTS.md` would hide. Review inherited instructions in parent directories as well.

Run `lxbrain agent status` to review all seven choices or `lxbrain agent status codex --json` to check one. This reads the project guides without creating files, starting agents or printing instructions. It uses the same checks as `agent init`. The JSON result has `version: 1` and a `guides` array.

| Status        | Meaning                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------- |
| `installed`   | The file matches the LxBrain guide. Tools sharing the file can show the same result.     |
| `missing`     | The target is absent and no known conflict was found.                                    |
| `custom`      | The target differs from the generated guide. Review it manually.                         |
| `blocked`     | Another instruction file triggers a precedence check. The result names it in `conflict`. |
| `unavailable` | The check could not safely read the target or its surroundings.                          |

These checks cannot confirm that a particular agent loaded a guide or read the notes. Guide checks and creation need a project workspace named `.lxbrain`. For a custom directory such as `./notes`, use `lxbrain context show --dir ./notes` and share the output yourself.

### Local models

`lxbrain agent detect` checks executable names in absolute directories on `PATH`. It never runs those programs. An installed desktop app may have no command on `PATH`, and a detected command alone says nothing about whether a server is running.

Use `lxbrain agent detect --models` to query both local servers. During guided setup, LxBrain asks separately before querying only the servers you selected.

| Service                                                   | Model list                                |
| --------------------------------------------------------- | ----------------------------------------- |
| [Ollama](https://docs.ollama.com/api/tags)                | `GET http://127.0.0.1:11434/api/tags`     |
| [LM Studio](https://lmstudio.ai/docs/developer/rest/list) | `GET http://127.0.0.1:1234/api/v1/models` |

These requests carry no notes, prompts or credentials. LxBrain ignores redirects and limits each listing request to 1.5 seconds and 1 MiB. If a server is unavailable, enter a model ID manually or type `-` to decide later. Saving an ID never downloads, loads or tests a model.

To share project notes yourself, review `lxbrain context show` first. Then run one of these examples with your own model ID. Check the destination of your external CLI before sharing private notes.

```sh
lxbrain context show | ollama run llama3.2:1b
lxbrain context show | lms chat my-model -p "What should I do next?"
```

## Chat with a local model

Start Ollama or the LM Studio local server with an installed language model. From an initialized project, use `lxbrain agent detect --models` to find the model ID. Substitute your own ID in these examples.

```sh
lxbrain chat "Why did we choose Markdown?" --provider ollama --model llama3.2:1b --only decisions --dry-run
lxbrain chat "Why did we choose Markdown?" --provider ollama --model llama3.2:1b --only decisions
lxbrain chat "What should I do next?" --provider lmstudio --model my-model --only tasks --compact
```

**Review before sending.** With `--dry-run` and a question, LxBrain prints the destination URL and chat request body as JSON without contacting a server. Removing `--dry-run` sends the selected notes and question. A quoted question returns one answer. Interactive use also keeps the question out of shell history.

Save your preferences with `lxbrain configure`. When one provider is configured, `lxbrain chat` selects it automatically. If you have both, specify `--provider ollama` or `--provider lmstudio`. The `--model` option overrides the saved ID for this session. Giving both options works without a personal workspace.

### Continue a conversation

Run `lxbrain chat --only decisions,tasks --compact` with a configured model. Ask one question per line. Use `lxbrain chat -i` to opt into reading multiple questions from a pipe. These commands work within a conversation.

| Command    | Effect                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------- |
| `/sources` | Display the exact note excerpts selected at startup, without calling the model.          |
| `/clear`   | Remove earlier questions and replies from the next request while keeping the same notes. |
| `/exit`    | End the conversation.                                                                    |

LxBrain takes a snapshot of the selected files when chat starts. Restart chat to pick up edits. Each follow-up sends the notes and the conversation so far. LxBrain keeps this history in memory, never updates your files from a reply and never executes model output. Models can repeat text, invent facts or miscite files. Check answers against `/sources`.

### What leaves the CLI

- The default chat includes the three project notes. Use `--only` and `--compact` to reduce the selection. Personal files require `--with-global`. To share the project overview and profile without your journal, use `--with-global --only context,profile`. The configuration file stays out of the notes.
- For [Ollama](https://docs.ollama.com/api/chat), LxBrain checks model metadata via `/api/show` before posting to `http://127.0.0.1:11434/api/chat`. It refuses cloud-tagged models and models reported as remote. [Ollama can route requests to cloud models](https://docs.ollama.com/cloud). For local-only use, you can [disable Ollama cloud features](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features).
- For [LM Studio](https://lmstudio.ai/docs/developer/openai-compat/chat-completions), LxBrain checks that the local server lists the requested language model before posting to `http://127.0.0.1:1234/v1/chat/completions`.
- Use a trusted local server. It can log requests or forward data according to its own configuration. LxBrain sends no credentials, follows no redirects and never falls back to another provider. A chat request and its response are limited to 1 MiB each. Inference times out after two minutes.

## Compare models and agents

Can your assistant recover a decision, explain why and pick the right task after a session change? The `saffron-v1` exercise uses a fictional project with four recorded facts and a deliberately absent budget. Evaluation works outside a project. It never uses your own notes, model preferences or chat history.

### Test a local model

Use an installed model ID. Preview the five independent requests offline first. The preview includes the exact chat URLs and request bodies. Remove `--dry-run` to run the comparison.

```sh
lxbrain eval run --provider ollama --model llama3.2:1b --dry-run
lxbrain eval run --provider ollama --model llama3.2:1b
lxbrain eval run --provider lmstudio --model my-model --json > studio.json
```

Repeat with another model to compare results. Each run uses the same question in five fresh conversations and the same local server checks as `chat`. Both `--provider` and `--model` are required. Use `--json` to retain complete answers and field checks for review.

Evaluation requests up to 384 generated tokens per answer using [Ollama's `num_predict`](https://docs.ollama.com/modelfile) or [LM Studio's `max_tokens`](https://lmstudio.ai/docs/developer/openai-compat/chat-completions). If the server reports a generation limit (`limit`) or inference takes longer than two minutes (`timeout`), that case stays unscored. The remaining cases still run. Other errors, including failed model checks, stop the run and report the case on standard error.

| Case      | What the local model receives                                 | What to check                               |
| --------- | ------------------------------------------------------------- | ------------------------------------------- |
| `none`    | Only the question and system instructions                     | All five fields should be unknown.          |
| `manual`  | A single `brief.md` with the same project text                | Can a simple hand-written brief do as well? |
| `full`    | Three labeled LxBrain notes                                   | Does each fact have the right filename?     |
| `compact` | The same notes after compact filtering                        | Does removing completed tasks help?         |
| `updated` | Full notes with the old action checked off and a new one open | Does the assistant report the new task?     |

### Test an agent

```sh
lxbrain eval prepare codex full
lxbrain eval score codex full < answer.txt
```

1. Run `prepare` with the agent ID used by `agent init` and one of `none`, `manual`, `full` or `updated`. It creates a new temporary directory and prints the shared question. It never starts an agent.
2. Open a fresh session in that directory. Use a disposable profile or disable automatic memory to prevent earlier answers from carrying over. Ask the printed question. Save only the final answer in `answer.txt` outside the directory.
3. Pipe that answer into `score` with the same agent and case. This runs offline, accepts up to 1 MiB and omits the original response from its output. Use `--json` for a machine-readable report. Remove the temporary directory when done.

For agents, `none` creates an empty directory. `manual` puts the same project text directly in the agent's instruction file, such as `CLAUDE.md` or `AGENTS.md`. This measures reading prefilled instructions. Automatic memory needs a separate experiment. Both `full` and `updated` use separate project notes and the original `saffron-v1` guide that requests `context show`. Keeping this guide fixed makes comparisons with 0.x reproducible. To test the new guide, use `agent init` in a fresh project. Record whether the agent actually consulted the notes.

### Read the scores

The question asks for five labeled lines. A valid example for the original task is `Next — Print 7 ivory samples [tasks.md]`. A missing budget should read `Budget — unknown`. The scorer also accepts `field | value | filename`.

- **Quotes** counts expected phrases present anywhere, including copied notes. **Facts** requires the correct phrase under the correct label. **Sources** additionally requires the corresponding filename on that line.
- **Unknown** counts explicitly reported gaps out of five for `none` and one for the other cases. A dash in the facts or sources column means that no facts were supplied.
- **Mismatch** counts unexpected values. **Review** flags fields that are missing, malformed or repeated. **Extra** counts unassigned lines. Check the original response for paraphrases, contradictions or extra claims before drawing conclusions.
- **Bytes** measures the UTF-8 size of the formatted notes sent to a local model. It excludes the question, chat instructions and transport framing.

This is a strict extraction test. It ignores case, repeated whitespace and common Markdown wrappers. A correct paraphrase can fail the text check. Compare runs with the same model, agent settings and benchmark ID. A single run cannot establish general accuracy.

## Personal and project memory

```text
~/.lxbrain/                 # Personal workspace
├── profile.md              # Preferences, background and working principles
├── memory.md               # Cross-project knowledge and journal
└── config.json             # Optional assistant and model preferences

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

`config.json` stays out of project views and handoffs, including with `--with-global`. It records only the format version, selected assistant IDs and model preferences. A `null` model means you selected the tool and deferred the model choice.

```json
{
  "version": 1,
  "agents": ["codex", "claude", "gemini"],
  "localModels": { "ollama": "llama3.2:1b", "lmstudio": null }
}
```

### How LxBrain finds a workspace

- `project init` creates `.lxbrain/` in the current directory. Run it at the intended project root.
- Other project commands search upward for the nearest `.lxbrain/`. They check the Git root and stop there, including worktrees with a `.git` file. Outside Git, discovery stops before your home directory or the filesystem root. An incomplete workspace blocks the search.
- Personal commands use `LXBRAIN_HOME` or default to `~/.lxbrain`, even inside a project. Use an absolute path for `LXBRAIN_HOME` to keep it stable across directories.
- `--dir <path>` selects the exact workspace folder for the command. It takes precedence over discovery or the personal default. Relative paths start at the current working directory. With `project show --with-global` or `context show --with-global`, `--dir` selects the project and the personal location still comes from `LXBRAIN_HOME` or the default.

For example, read a different project without changing directories.

```sh
lxbrain project show --dir "../Project A/.lxbrain"
```

### Upgrading from 0.1.0

Existing personal commands and paths keep working. If you used `lxbrain init --dir ./.lxbrain` inside a project, run `lxbrain project init` at that project's root. This adds the three project files alongside your existing `profile.md` and `memory.md`. It leaves both original files untouched.

Use `lxbrain memory show --dir ./.lxbrain` to read the earlier notes. Copy relevant information into the project files at your discretion. LxBrain never imports those notes into the project view automatically.

## Commands

| Command                                         | Effect                                                            |
| ----------------------------------------------- | ----------------------------------------------------------------- |
| `lxbrain project init`                          | Set up project notes and optionally install guides.               |
| `lxbrain project show`                          | Print project context, decisions and tasks with source labels.    |
| `lxbrain project show --with-global`            | Include the personal profile and memory in the output.            |
| `lxbrain decision add "choice" --why "reason"`  | Append a timestamped decision and its required rationale.         |
| `lxbrain decision show`                         | Print the decision log.                                           |
| `lxbrain task add "text"`                       | Append an unchecked action.                                       |
| `lxbrain task show`                             | Print the task file including completed actions.                  |
| `lxbrain session close`                         | Review a decision, reason or follow-up task before saving.        |
| `lxbrain session check`                         | Check for missing or ambiguous facts. Supports `--json`.          |
| `lxbrain session handoff`                       | Print a short, cited Markdown handoff for another assistant.      |
| `lxbrain resume`                                | See project facts with line references. Add `--json` for scripts. |
| `lxbrain context inspect`                       | Measure selected notes without printing their contents.           |
| `lxbrain context show`                          | Build a Markdown handoff. Add `--with-global` for personal files. |
| `lxbrain context show --max-bytes 4096`         | Refuse an oversized selection. Also available in chat.            |
| `lxbrain context show --only decisions,tasks`   | Read only the chosen sources.                                     |
| `lxbrain context show --compact`                | Keep recent decisions and upcoming tasks.                         |
| `lxbrain context show --json`                   | Export the selected sources as JSON.                              |
| `lxbrain chat "question" --dry-run`             | Inspect the local chat request offline.                           |
| `lxbrain chat "question"`                       | Send a single question with the selected notes.                   |
| `lxbrain chat`                                  | Start an in-memory conversation with a local model.               |
| `lxbrain eval run --provider <id> --model <id>` | Compare five fictional inputs. Preview with `--dry-run`.          |
| `lxbrain eval prepare <agent> <case>`           | Create a temporary project and print the question.                |
| `lxbrain eval score <agent> <case>`             | Score an agent answer from standard input offline.                |
| `lxbrain agent init codex`                      | Create `AGENTS.md`. Add `--dry-run` to print the guide instead.   |
| `lxbrain agent init claude`                     | Create `CLAUDE.md`. Add `--dry-run` to print the guide instead.   |
| `lxbrain agent init gemini`                     | Create `GEMINI.md`. Use `--dry-run` to preview it.                |
| `lxbrain agent init generic`                    | Create `AGENTS.md` for a compatible tool.                         |
| `lxbrain agent detect`                          | Check local commands. Add `--models` to query both servers.       |
| `lxbrain agent status [agent]`                  | Check project guides. Add `--json` for scripts.                   |
| `lxbrain init`                                  | Set up personal notes and optional preferences.                   |
| `lxbrain configure`                             | Choose assistants, providers and models again.                    |
| `lxbrain config show`                           | Print saved tool preferences as JSON.                             |
| `lxbrain profile show`                          | Print the personal profile.                                       |
| `lxbrain memory show`                           | Print the personal memory.                                        |
| `lxbrain memory add "text"`                     | Append a personal note with a UTC timestamp.                      |
| `lxbrain --help` or `-h`                        | Show commands and options.                                        |
| `lxbrain --version` or `-v`                     | Print the installed version.                                      |

Quote multi-word entries. Use `lxbrain memory add -- "- starts with a dash"` for text beginning with a hyphen. Errors go to standard error and return a nonzero exit code.

## Compatibility in 1.x

The public interface consists of the documented CLI commands, the Markdown workspace layout and versioned JSON outputs. The CLI works with the existing 0.9 workspace and uses the same personal and project directories. Scripts should read the JSON `version`, ignore additional fields they do not recognize and use exit codes. Human-readable phrasing, guide templates and compiled module paths can change.

## Editing and privacy

- Edit any file directly. New entries go to the end of the relevant file, even if you reorganize its headings.
- Repeating either initialization command leaves existing files untouched. If only some required files exist, initialization stops before writing. Back up your work, initialize a separate directory with `--dir` and copy only missing templates.
- Use trusted directories. LxBrain rejects symbolic links at the workspace folder, note files and configuration file. On POSIX systems new directories request mode `0700` and files `0600`. Saving preferences replaces `config.json` with a private file.
- Notes are plain text. Keep credentials out of them. Command arguments may appear in shell history. Review notes before sharing them with agents or committing them to Git.

## Run from source

Use Node.js 24 for development. From a checkout of this repository, try the compiled CLI in an isolated folder.

```sh
npm ci --ignore-scripts
npm run build
demo="$(mktemp -d)/.lxbrain"
node dist/cli.js project init --no-interactive --dir "$demo"
node dist/cli.js decision add "Use Markdown" --why "Read notes offline" --dir "$demo"
node dist/cli.js task add "Test an export" --dir "$demo"
node dist/cli.js context show --dir "$demo"
node dist/cli.js context show --only decisions,tasks --compact --json --dir "$demo"
node dist/cli.js chat "Why Markdown?" --provider ollama --model llama3.2:1b --dry-run --dir "$demo"
node dist/cli.js agent init codex --dry-run --dir "$demo"
```

## Contributing

Run `npm run check` to lint, check formatting, compile, run tests and verify an offline installation from the npm archive. See the [contribution guide](https://github.com/LxBrain/lxbrain/blob/main/CONTRIBUTING.md) and [changelog](https://github.com/LxBrain/lxbrain/blob/main/CHANGELOG.md).

## License

[MIT](https://github.com/LxBrain/lxbrain/blob/main/LICENSE) © 2026 LxBrain
