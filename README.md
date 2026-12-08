# MiniMax Chat

一个用于观察和管理对话上下文的 MiniMax 聊天应用。支持流式回复、查看模型输入，以及手动清除或压缩会话记忆。使用 Next.js、React、TypeScript 和 Tailwind CSS 构建。

## 本地运行

需要 Node.js 20.9 或更高版本，以及 npm。

```bash
git clone https://github.com/laohan-repos/llm-context-minimax-chat.git
cd llm-context-minimax-chat
npm ci
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)，点击右上角的「模型配置」。填写 MiniMax API Key，点击「测试连接」，然后选择「保存并使用」。

| 配置项 | 说明 |
| --- | --- |
| API Key | 填写自己的 MiniMax API Key。 |
| 接口地址 | 默认 `https://api.minimax.cn/v1`。也可填写 OpenAI 兼容的服务地址，应用会自动追加 `/chat/completions`。 |
| 模型名称 | 默认 `MiniMax-M3.1-Flash`。也可选择预设 `MiniMax-M3`，或填写接口支持的模型 ID。 |

### 通过环境变量配置

也可以在项目根目录创建 `.env.local`，将占位值换成自己的 API Key，再启动或重启开发服务器。

```dotenv
MINIMAX_API_KEY=your_minimax_api_key
MINIMAX_BASE_URL=https://api.minimax.cn/v1
```

`MINIMAX_BASE_URL` 可省略。聊天和记忆压缩优先使用网页上保存的配置，未填写时用服务端环境变量。`.env.local` 已加入 Git 忽略规则。

## 使用上下文工具

- 在侧栏打开会话记忆，查看系统提示词、当前上下文和已有摘要。
- 在用户消息旁打开请求预览，查看该条提问对应的上下文和 JSON 表示。输入框旁的 token 数是上下文用量估算。
- 在输入框键入 `/` 可打开命令菜单。

| 命令 | 效果 |
| --- | --- |
| `/清除记忆` | 从下一次请求开始使用新的上下文，先前的聊天记录仍显示在会话中。 |
| `/压缩` | 让当前模型把已有上下文压缩为摘要，后续请求带上摘要，原消息仍可查看。 |

会话和在网页上填写的模型配置保存在当前浏览器。发送消息或压缩记忆时，相关上下文由应用转发给配置的模型服务。

## 生产构建

```bash
npm run build
npm start
```
