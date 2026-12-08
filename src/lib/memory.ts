import { MAX_MEMORY_CHARS, MAX_MEMORY_MESSAGES, SYSTEM_PROMPT } from "./prompt";
import type { ChatMessage } from "./models";

export type MemoryRole = "system" | "user" | "assistant";

export interface MemoryMessage {
  role: MemoryRole;
  content: string;
}

export interface MemoryOptions {
  /** 记忆起点：index 之前的消息不进上下文 */
  from?: number;
  /** 早前对话的压缩摘要，放在记忆最前面 */
  summary?: string;
}

export interface RequestPreview {
  model: string;
  messages: { role: MemoryRole; content: string }[];
  chars: number;
  tokens: number;
  historyCount: number;
}

function clip(text: string) {
  return text.length > MAX_MEMORY_CHARS
    ? `${text.slice(0, MAX_MEMORY_CHARS)}\n\n…（内容过长，已截断）`
    : text;
}

/**
 * 粗略估算 token：中日韩字符约 1 字 1 token，其余按 4 字符 1 token。
 * 仅用于上下文用量指示，实际以模型返回的 usage 为准。
 */
export function estimateTokens(text: string) {
  if (!text) return 0;
  const cjk = (
    text.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/g) || []
  ).length;
  const rest = text.length - cjk;
  return Math.ceil(cjk + rest / 4);
}

export function summaryMessage(summary: string): MemoryMessage {
  return {
    role: "system",
    content: `以下是本次会话更早部分的摘要，请把它当作已经发生过的对话：\n${summary}`,
  };
}

/**
 * 把会话里的消息整理成真正发给模型的记忆。
 * from 之前的内容被 summary 取代；没有正文的消息（空内容 / 出错）不进上下文。
 */
export function buildMemory(
  messages: ChatMessage[],
  options: MemoryOptions = {},
): MemoryMessage[] {
  const start = Math.max(0, Math.min(options.from ?? 0, messages.length));
  const list: MemoryMessage[] = [];

  for (const message of messages.slice(start)) {
    if (message.role !== "user" && message.role !== "assistant") continue;
    const content = message.content.trim();
    if (!content) continue;
    list.push({ role: message.role, content: clip(content) });
  }

  const trimmed = list.slice(-MAX_MEMORY_MESSAGES);
  return options.summary?.trim()
    ? [summaryMessage(options.summary.trim()), ...trimmed]
    : trimmed;
}

export function memoryChars(messages: MemoryMessage[]) {
  return messages.reduce((sum, m) => sum + m.content.length, 0);
}

export function memoryTokens(messages: MemoryMessage[]) {
  return messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
}

/** 当前上下文总占用（系统提示词 + 记忆），用于用量指示器 */
export function contextTokens(messages: MemoryMessage[]) {
  return estimateTokens(SYSTEM_PROMPT) + memoryTokens(messages);
}

/**
 * 还原某条用户提问真正发给模型的内容：
 * 系统提示词 + 这条提问之前的记忆 + 这条提问本身。
 */
export function buildRequestPreview(
  messages: ChatMessage[],
  userMessageId: string,
  fallbackModel: string,
  options: MemoryOptions = {},
): RequestPreview | null {
  const index = messages.findIndex((m) => m.id === userMessageId);
  if (index < 0) return null;

  const question = messages[index];
  if (question.role !== "user" || !question.content.trim()) return null;

  const history = buildMemory(messages.slice(0, index), options);
  const conversation: MemoryMessage[] = [
    ...history,
    { role: "user", content: question.content.trim() },
  ];

  const answer = messages
    .slice(index + 1)
    .find((m) => m.role === "assistant" && m.model);

  const payload = [
    { role: "system" as const, content: SYSTEM_PROMPT },
    ...conversation,
  ];

  return {
    model: answer?.model || fallbackModel,
    messages: payload,
    chars: payload.reduce((sum, m) => sum + m.content.length, 0),
    tokens:
      estimateTokens(SYSTEM_PROMPT) +
      conversation.reduce((sum, m) => sum + estimateTokens(m.content), 0),
    historyCount: history.length,
  };
}
