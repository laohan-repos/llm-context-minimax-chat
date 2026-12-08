export type Role = "user" | "assistant" | "system";

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  reasoning?: string;
  createdAt: number;
  model?: string;
  error?: boolean;
}

export interface ModelOption {
  id: string;
  name: string;
  description: string;
  tag?: string;
  /** 上下文窗口（tokens） */
  contextWindow: number;
}

export interface MemoryMarker {
  id: string;
  /** 渲染在第几条消息之前，等于消息总数表示末尾 */
  after: number;
  kind: "cleared" | "compressed";
  text: string;
  at: number;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  /** 记忆起点：之前的消息仍显示，但不再进上下文 */
  memoryStart?: number;
  /** 压缩后的早前对话摘要，替代 memoryStart 之前的消息 */
  summary?: string;
  /** 记忆操作的可视标记（清除/压缩的分割线） */
  markers?: MemoryMarker[];
}

export const MODELS: ModelOption[] = [
  {
    id: "MiniMax-M3.1-Flash",
    name: "MiniMax M3.1 Flash",
    description: "响应快、质量均衡，日常对话首选",
    tag: "推荐",
    contextWindow: 30_000,
  },
  {
    id: "MiniMax-M3",
    name: "MiniMax M3",
    description: "更强的推理与长上下文能力",
    contextWindow: 30_000,
  },
];

export const DEFAULT_MODEL = MODELS[0].id;
export const DEFAULT_CONTEXT_WINDOW = 30_000;

export function contextWindowFor(model: string) {
  return MODELS.find((m) => m.id === model)?.contextWindow ?? DEFAULT_CONTEXT_WINDOW;
}
