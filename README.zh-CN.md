# OmniCLI

[English](README.md) · 简体中文

OmniCLI 将 Antigravity（`agy`）、Claude Code（CC）和 Codex（GPT）的会话汇集到同一个网页工作区，也支持 Cursor 和 OpenCode。可以在 Chat 中查看对话，或切换到 Shell，在会话所属的项目目录中工作。

[体验交互演示](https://cloud.lizehao.asia/) · 无需登录，所有会话均为虚构示例。

![筛选 AGY 会话、切换项目并按智能体分组的演示](docs/omnicli-session-demo.gif)

## 查找会话

- **按项目（文件夹）**查看每个工作区的会话；**按智能体**跨项目查看同一智能体的会话。每条记录都标有所属文件夹，点击即可打开对应项目和会话。**最近**按活动时间列出对话。
- 用 **全部 / AGY / CC / GPT** 筛选，也可以选择 Cursor 或 OpenCode。侧边栏会记住上次使用的视图和筛选条件。
- **AGY 历史在网页聊天中只读。** 可以在 Claude Code 和 Codex 会话旁查看 `~/.gemini/antigravity-cli` 中的用户消息、思考过程、回复和工具调用。AGY 历史集成完全以本地数据为源，不提取凭据，也不回写 AGY 历史文件。

## 使用 Shell

Shell 标签页默认在当前项目目录打开交互式终端。在提示符下输入 `agy` 或 `claude` 即可正常启动。快捷按钮 **`agy --danger`** 和 **`claude --danger`** 会以 `--dangerously-skip-permissions` 参数启动对应的 CLI，跳过权限确认。请仅在可信的工作区、终端处于空闲提示符时使用。打开 AGY 历史记录不会执行命令，也不会自动恢复该对话。

## 从源码运行

需要 Node.js 22 或更高版本。请安装要使用的 CLI，并确保可以从终端的 `PATH` 调用。然后在本仓库目录中运行：

```sh
npm ci
npm run dev
```

打开 Vite 输出的本地地址（通常为 `http://localhost:5173`）。CC 和 GPT 是侧边栏标签，不需要额外配置同名命令别名。

## 上游项目与许可证

OmniCLI 是基于 **siteboon/claudecodeui** 修改的分支，并非上游项目的原始发行版。

CloudCLI UI (https://github.com/siteboon/claudecodeui)

OmniCLI 依据 **GNU Affero 通用公共许可证第 3 版或更高版本（GNU AGPL-3.0）** 分发。完整许可证及第 7 节附加条款见 [LICENSE](LICENSE)。
