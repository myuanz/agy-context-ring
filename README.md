# agy-context-ring

适用于 Google Antigravity 2.0 桌面端的原生上下文监控插件：在主会话界面的模型选择器右侧常驻展示一个极简上下文占用环形指示器，并内置完整的右侧 Context 详细分析面板。

## 核心特性

* 主界面常驻圆环（`context_ring`）
  * 直接嵌入底部输入框工具栏的模型选择器右侧，切换会话自动实时刷新，无需每个会话手动打开侧边栏。
  * 按当前会话真实上下文上限（`maxTokenLimit`）动态变色：`< 60%` 绿色、`60% ~ 80%` 琥珀黄、`≥ 80%` 警示红。
* 悬停轻量摘要
  * 鼠标移入圆环弹出摘要浮层（自动适配亮/暗主题），展示已用 / 上限、剩余容量、当前模型、Prompt 缓存命中率及 Top 占用分类。
* 点击智能联动详细面板
  * 点击圆环一键展开右侧完整 `Context` 面板；再次点击时，若侧边栏同时开了其他标签页则仅关闭 `Context` 标签，若仅有 `Context` 标签则直接收起整个侧边栏。
* 完整右侧分析面板（`context_panel`）
  * 支持堆叠进度条与比例网格两种视图，细拆用户消息、模型回复与思考、工具调用、MCP Schema、Rules、Skills 与压缩缓冲，并对比单轮与累计缓存效率。
  * 若 Antigravity 未开启 CDP 调试端口，面板顶部会显示一条可关闭的轻量提示条，不影响详细面板正常使用。

## 安装

通过 `agy` CLI 从 GitHub 安装：

```bash
agy plugin install https://github.com/myuanz/agy-context-ring
```

> 注意：如果此前安装过原版 `context` 插件，请先执行 `agy plugin uninstall context`（或在 Customizations → Installed 中卸载），避免同时出现两个 `Context` 面板与 `/context` 斜杠命令。

## 管理与更新

```bash
# 查看已安装插件
agy plugin list

# 重新安装以更新到最新版本
agy plugin uninstall agy-context-ring
agy plugin install https://github.com/myuanz/agy-context-ring
```

## 前置要求

* Antigravity 2.0 桌面端 + Node.js ≥ 22.5（使用内置 `WebSocket` 与 `node:sqlite`）。
* 主界面圆环注入依赖 Antigravity 启动时开启了本地 CDP 调试端口（`--remote-debugging-port=<port>`，例如使用 `antigravity-hans --app` 启动时会自动开启）。未开启 CDP 端口时圆环会自动静默等待，右侧 `Context` 详细面板仍可独立使用（可通过右侧面板 `+ → Context` 或输入 `/context` 打开）。

## 致谢与许可

本项目基于 [ahmetdotsh/agy-context](https://github.com/ahmetdotsh/agy-context) 派生扩展，采用 [MIT License](./LICENSE) 开源。
