# OmniCLI

English · [简体中文](README.zh-CN.md)

OmniCLI brings Antigravity (`agy`), Claude Code (CC), and Codex (GPT) into one web workspace. Start a live Web Chat, reopen a conversation from local history, or continue the same session in its native CLI. Sign in with each provider’s official CLI; OmniCLI uses that setup without extracting credentials. Cursor and OpenCode are also available in the workspace.

**Upstream attribution:** OmniCLI is a modified fork of CloudCLI UI (https://github.com/siteboon/claudecodeui), distributed under the [GNU AGPL-3.0 or later](LICENSE), including its additional Section 7 terms.

[Explore the interactive demo](https://cloud.lizehao.asia/) · Fictional sessions, no login required.

![Demo filtering Antigravity sessions, switching project folders and grouping by agent](docs/omnicli-session-demo.gif)

## Find a session

- **By Project (Folder)** keeps sessions under their workspace. **By Agent** brings an agent’s sessions together across folders; the folder badge shows which workspace will open. **Recent** lists conversations by activity.
- Filter with **All / AGY / CC / GPT**, or choose Cursor or OpenCode. The sidebar remembers your view and filter.
- Select a session to read its history in Chat. Send a follow-up there to continue the conversation without switching tools.

## Work in Shell

Opening the **Shell** tab gives you a plain terminal in the project directory. It does not resume whichever chat you were reading. To resume a saved conversation in one click, use **Continue in Shell** from that conversation in Chat. The action passes the native session ID to the corresponding CLI:

| Provider | Command | Permissions |
| --- | --- | --- |
| Antigravity (AGY) | `agy --resume <id> --dangerously-skip-permissions` | Skips tool approval prompts. Use only in a trusted workspace. |
| Claude Code (CC) | `claude --resume <id>` | Uses the CLI’s configured permissions. |
| Codex (GPT) | `codex resume <id>` | Uses the CLI’s configured approvals and sandbox. |

For AGY with normal permissions, type `agy --resume <id>` yourself. The separate `agy --danger` and `claude --danger` launch shortcuts skip permissions but do **not** select a saved session.

## Select a model

OmniCLI reads Claude Code model names from `~/.claude/settings.json`. If you use Magpie, CC-Switch, LiteLLM, or a custom gateway, use the model IDs your gateway accepts. To name an option in the picker, add it to `modelPicker.options`:

```json
{ "modelPicker": { "options": [{ "model": "gateway-model-id", "label": "My gateway model" }] } }
```

Without an explicit picker list, OmniCLI also looks for custom IDs in the top-level `model` field and in the settings file’s `env` fields: `ANTHROPIC_MODEL`, `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL`, `ANTHROPIC_DEFAULT_HAIKU_MODEL`, and `ANTHROPIC_SMALL_FAST_MODEL`. These are model names, not credentials. For Antigravity, `agy models` lists the models available to your signed-in CLI.

## Run from source

Use Node.js 22 or later. Install and sign in to the official CLIs you plan to use, and make sure they are on your shell’s `PATH`. From the repository root, build and start the production server:

```sh
npm install && npm run build && npm run server
```

For development, run `npm install` followed by `npm run dev` and open the local URL printed by Vite. `CC` and `GPT` are sidebar labels; the executable names are `claude` and `codex`.
