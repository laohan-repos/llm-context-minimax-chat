import type { ChatMessage, Conversation } from "./models";

export const CONVERSATIONS_KEY = "minimax-chat:conversations:v2";

function isValidMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const m = value as Partial<ChatMessage>;
  return (
    typeof m.id === "string" &&
    (m.role === "user" || m.role === "assistant") &&
    typeof m.content === "string" &&
    typeof m.createdAt === "number"
  );
}

function isValidConversation(value: unknown): value is Conversation {
  if (!value || typeof value !== "object") return false;
  const c = value as Partial<Conversation>;
  const optionalOk =
    (c.summary === undefined || typeof c.summary === "string") &&
    (c.memoryStart === undefined || typeof c.memoryStart === "number") &&
    (c.markers === undefined || Array.isArray(c.markers));
  return (
    typeof c.id === "string" &&
    typeof c.title === "string" &&
    Array.isArray(c.messages) &&
    c.messages.every(isValidMessage) &&
    typeof c.createdAt === "number" &&
    typeof c.updatedAt === "number" &&
    optionalOk
  );
}

export function loadConversations(): Conversation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidConversation);
  } catch {
    return [];
  }
}

export function saveConversations(list: Conversation[]) {
  try {
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export function groupConversations(list: Conversation[]) {
  const sorted = [...list].sort((a, b) => b.updatedAt - a.updatedAt);
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;

  const groups: { label: string; items: Conversation[] }[] = [
    { label: "今天", items: [] },
    { label: "昨天", items: [] },
    { label: "最近 7 天", items: [] },
    { label: "更早", items: [] },
  ];

  for (const item of sorted) {
    if (item.updatedAt >= startOfToday) groups[0].items.push(item);
    else if (item.updatedAt >= startOfYesterday) groups[1].items.push(item);
    else if (item.updatedAt >= startOfWeek) groups[2].items.push(item);
    else groups[3].items.push(item);
  }

  return groups.filter((group) => group.items.length > 0);
}
