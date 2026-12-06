# OmniCLI

[English](README.md) · 简体中文

OmniCLI 将 Antigravity（`agy`）、Claude Code（CC）和 Codex（GPT）汇集到同一个网页工作区。你可以在网页聊天中开始实时对话，从本地历史记录中打开已有会话，也可以回到原生 CLI 继续同一段对话。认证由各自的官方 CLI 负责，OmniCLI 沿用已有的登录状态，不提取凭据。工作区也支持 Cursor 和 OpenCode。

**上游项目与许可证：** OmniCLI 是基于 CloudCLI UI (https://github.com/siteboon/claudecodeui) 修改的分支，依据 [GNU AGPL-3.0 或更高版本](LICENSE) 分发，并保留许可证第 7 节的附加条款。

[体验交互演示](https://cloud.lizehao.asia/) · 无需登录，所有会话均为虚构示例。

![筛选 AGY 会话、切换项目并按智能体分组的演示](docs/omnicli-session-demo.gif)

## 查找会话

- **按项目（文件夹）**查看每个工作区的会话；**按智能体**跨项目查看同一智能体的会话。每条记录都标有所属文件夹，点击即可打开对应项目和会话。**最近**按活动时间列出对话。
- 用 **全部 / AGY / CC / GPT** 筛选，也可以选择 Cursor 或 OpenCode。侧边栏会记住上次使用的视图和筛选条件。
- 选择一条会话即可在网页聊天中阅读历史记录。直接发出下一条消息，就能接着聊。

## 使用 Shell

直接打开 **Shell** 标签页会进入当前项目目录的普通终端，不会自动恢复刚才查看的对话。要在终端中接着聊，请在已保存的对话中点击 **在 Shell 中继续（Continue in Shell）**。该操作将原生会话 ID 传给对应的 CLI：

| 提供方 | 恢复命令 | 权限行为 |
| --- | --- | --- |
| Antigravity（AGY） | `agy --resume <id> --dangerously-skip-permissions` | 跳过工具调用的权限确认，仅在可信工作区使用。 |
| Claude Code（CC） | `claude --resume <id>` | 沿用 CLI 的权限配置。 |
| Codex（GPT） | `codex resume <id>` | 沿用 CLI 的审批和沙箱配置。 |

若要保留 AGY 的权限确认，可在终端手动输入 `agy --resume <id>`。终端中的 `agy --danger` 和 `claude --danger` 是另外两个快捷启动按钮：它们会跳过权限确认，但**不会指定历史会话**。

## 选择模型

OmniCLI 从 `~/.claude/settings.json` 读取 Claude Code 的模型名称。使用 Magpie、CC-Switch、LiteLLM 或自定义网关时，请填写网关实际接受的模型 ID。要在模型选择器中自定义显示名称，可在 `modelPicker.options` 中添加一项：

```json
{ "modelPicker": { "options": [{ "model": "gateway-model-id", "label": "我的网关模型" }] } }
```

未显式配置模型列表时，OmniCLI 也会从顶层 `model` 字段以及配置文件 `env` 下的 `ANTHROPIC_MODEL`、`ANTHROPIC_DEFAULT_OPUS_MODEL`、`ANTHROPIC_DEFAULT_SONNET_MODEL`、`ANTHROPIC_DEFAULT_HAIKU_MODEL` 和 `ANTHROPIC_SMALL_FAST_MODEL` 识别自定义模型。这些字段填写的是模型名称，不是凭据。Antigravity 用户可运行 `agy models` 查看当前 CLI 账号可用的模型。

## 从源码运行

需要 Node.js 22 或更高版本。请先安装并登录要使用的官方 CLI，确保可以从终端的 `PATH` 调用。在仓库根目录运行以下命令，构建并启动生产服务：

```sh
npm install && npm run build && npm run server
```

开发时，运行 `npm install` 后执行 `npm run dev`，打开 Vite 输出的本地地址。CC 和 GPT 是侧边栏标签，对应的可执行命令分别是 `claude` 和 `codex`。
