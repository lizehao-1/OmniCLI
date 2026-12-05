# OmniCLI

English · [简体中文](README.zh-CN.md)

OmniCLI brings Antigravity (`agy`), Claude Code (CC), and Codex (GPT) sessions into one web workspace, alongside Cursor and OpenCode. Use Chat to read a conversation, or open Shell to work in its project folder.

[Explore the interactive demo](https://cloud.lizehao.asia/) · Fictional sessions, no login required.

![Demo filtering Antigravity sessions, switching project folders and grouping by agent](docs/omnicli-session-demo.gif)

## Find a session

- **By Project (Folder)** keeps sessions under their workspace. **By Agent** brings an agent’s sessions together across folders; the folder badge shows which workspace will open. **Recent** lists conversations by activity.
- Filter with **All / AGY / CC / GPT**, or choose Cursor or OpenCode. The sidebar remembers your view and filter.
- **AGY history is read-only in Web Chat.** Browse user messages, thinking, replies, and tool activity from `~/.gemini/antigravity-cli` alongside Claude Code and Codex sessions. The AGY history integration is 100% local-first: it does not extract credentials or write back to the AGY history files.

## Work in Shell

The Shell tab opens an interactive terminal in the selected project. Type `agy` or `claude` at the prompt for a normal launch. Two optional shortcuts, **`agy --danger`** and **`claude --danger`**, run the corresponding CLI with `--dangerously-skip-permissions`. They skip permission prompts: use them only at an idle prompt in a workspace you trust. Opening an AGY transcript does not run a command or automatically resume that conversation.

## Run from source

Use Node.js 22 or later. Install the CLI tools you intend to run and make sure they are available on your shell’s `PATH`. From this checkout:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). `CC` and `GPT` are sidebar labels, not required executable aliases.

## Attribution and license

OmniCLI is a modified fork of **siteboon/claudecodeui**, not the original upstream release.

CloudCLI UI (https://github.com/siteboon/claudecodeui)

OmniCLI is distributed under the **GNU Affero General Public License v3.0 or later (GNU AGPL-3.0)**. See [LICENSE](LICENSE) for the full license and additional Section 7 terms.
