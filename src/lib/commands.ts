export type ChatCommandId = "clear-memory" | "compress";

export interface ChatCommand {
  id: ChatCommandId;
  label: string;
  description: string;
  keywords: string[];
}

export const CHAT_COMMANDS: ChatCommand[] = [
  {
    id: "clear-memory",
    label: "清除记忆",
    description: "清空上下文，聊天记录仍保留在界面上",
    keywords: ["clear", "memory", "qingchu", "jiyi", "上下文"],
  },
  {
    id: "compress",
    label: "压缩",
    description: "把此前对话的关键内容总结成摘要，替代原记忆",
    keywords: ["compress", "summary", "yasuo", "zhaiyao", "总结", "摘要"],
  },
];

/**
 * 解析输入框内容是否是一条命令。
 * 兼容：全角斜杠「／」、首尾空格、"/压缩 记忆" 这种带参数写法。
 */
export function parseCommandInput(value: string): string | null {
  const trimmed = value.trim();
  if (!/^[／/]/.test(trimmed)) return null;
  if (trimmed.includes("\n")) return null;
  const rest = trimmed.slice(1).trim();
  const [head] = rest.split(/\s+/);
  return head ?? "";
}

export function matchCommands(query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return CHAT_COMMANDS;
  return CHAT_COMMANDS.filter(
    (command) =>
      command.label.toLowerCase().includes(q) ||
      command.description.toLowerCase().includes(q) ||
      command.keywords.some((keyword) => keyword.includes(q)),
  );
}
