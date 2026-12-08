"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Moon, PanelLeft, Settings2, Sun } from "lucide-react";
import { ChatMessages } from "./ChatMessages";
import { Composer } from "./Composer";
import { ModelMenu } from "./ModelMenu";
import { SettingsDialog } from "./SettingsDialog";
import { Sidebar } from "./Sidebar";
import { MemoryPanel } from "./MemoryPanel";
import { PayloadPanel } from "./PayloadPanel";
import { newId } from "@/lib/utils";
import { buildMemory, buildRequestPreview, contextTokens, type MemoryMessage, type MemoryOptions } from "@/lib/memory";
import type { ChatCommandId } from "@/lib/commands";
import {
  clearConfig,
  loadConfig,
  saveConfig,
  type LLMConfig,
} from "@/lib/config";
import { loadConversations, saveConversations } from "@/lib/storage";
import {
  contextWindowFor,
  DEFAULT_MODEL,
  type ChatMessage,
  type Conversation,
  type MemoryMarker,
} from "@/lib/models";

const MODEL_KEY = "minimax-chat:model";
const THEME_KEY = "minimax-chat:theme";
const TITLE_MAX = 26;

type StreamEvent =
  | { type: "content"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "error"; message: string }
  | { type: "done" }
  | { type: "usage"; usage: unknown };

function makeTitle(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > TITLE_MAX ? `${clean.slice(0, TITLE_MAX)}…` : clean;
}

function formatTokens(value: number) {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}K` : `${Math.round(value)}`;
}

export default function ChatApp() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [input, setInput] = useState("");
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const [config, setConfig] = useState<LLMConfig | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memoryConvId, setMemoryConvId] = useState<string | null>(null);
  const [payloadMessageId, setPayloadMessageId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const active = conversations.find((c) => c.id === activeId) ?? null;
  const messages = active?.messages ?? [];
  const memoryConversation =
    conversations.find((c) => c.id === memoryConvId) ?? null;

  const memoryOptions = useMemo<MemoryOptions>(
    () => ({
      from: active?.memoryStart ?? 0,
      summary: active?.summary,
    }),
    [active?.memoryStart, active?.summary],
  );

  const requestPreview = useMemo(
    () =>
      payloadMessageId
        ? buildRequestPreview(messages, payloadMessageId, model, memoryOptions)
        : null,
    [memoryOptions, payloadMessageId, messages, model],
  );

  const contextUsage = useMemo(
    () => contextTokens(buildMemory(messages, memoryOptions)),
    [memoryOptions, messages],
  );

  useEffect(() => {
    const saved = loadConfig();
    if (saved) {
      setConfig(saved);
      if (saved.model) setModel(saved.model);
    } else {
      try {
        const savedModel = localStorage.getItem(MODEL_KEY);
        if (savedModel) setModel(savedModel);
      } catch {
        /* ignore */
      }
    }

    const savedConversations = loadConversations();
    if (savedConversations.length > 0) {
      setConversations(savedConversations);
      setActiveId(savedConversations[0].id);
    }

    try {
      localStorage.removeItem("minimax-chat:conversations:v1");
    } catch {
      /* ignore */
    }

    setHydrated(true);
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => saveConversations(conversations), 400);
    return () => clearTimeout(timer);
  }, [conversations, hydrated]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {
      /* ignore */
    }
  };

  const patchMessage = useCallback(
    (messageId: string, patch: Partial<ChatMessage>) => {
      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.messages.some((m) => m.id === messageId)
            ? {
                ...conversation,
                messages: conversation.messages.map((m) =>
                  m.id === messageId ? { ...m, ...patch } : m,
                ),
              }
            : conversation,
        ),
      );
    },
    [],
  );

  const removeMessage = useCallback((messageId: string) => {
    setConversations((prev) =>
      prev.map((conversation) => ({
        ...conversation,
        messages: conversation.messages.filter((m) => m.id !== messageId),
      })),
    );
  }, []);

  const runStream = useCallback(
    async (messageId: string, memory: MemoryMessage[], modelId: string) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setStreamingId(messageId);

      let content = "";
      let reasoning = "";

      const consume = (line: string) => {
        if (!line.trim()) return;
        let event: StreamEvent;
        try {
          event = JSON.parse(line) as StreamEvent;
        } catch {
          return;
        }
        if (event.type === "content") {
          content += event.text;
          patchMessage(messageId, { content });
        } else if (event.type === "reasoning") {
          reasoning += event.text;
          patchMessage(messageId, { reasoning });
        } else if (event.type === "error") {
          throw new Error(event.message);
        }
      };

      try {
        // 带上会话记忆：system 提示词由服务端补，这里发用户与模型的完整往返
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: memory,
            model: modelId,
            apiKey: config?.apiKey,
            baseUrl: config?.baseUrl,
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => null);
          throw new Error(
            (data as { error?: string } | null)?.error ||
              `请求失败（HTTP ${res.status}）`,
          );
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let index = buffer.indexOf("\n");
          while (index !== -1) {
            const line = buffer.slice(0, index);
            buffer = buffer.slice(index + 1);
            index = buffer.indexOf("\n");
            consume(line);
          }
        }
        if (buffer.trim()) consume(buffer);

        if (!content && !reasoning) {
          throw new Error("模型没有返回内容，请重试。");
        }
      } catch (error) {
        const isAbort = error instanceof Error && error.name === "AbortError";

        if (isAbort) {
          if (!content && !reasoning) removeMessage(messageId);
        } else {
          const message =
            error instanceof Error ? error.message : "网络异常，请稍后重试。";
          setNotice(message);
          patchMessage(messageId, { error: true });
          if (!content && !reasoning) removeMessage(messageId);
        }
      } finally {
        abortRef.current = null;
        setStreamingId(null);
      }
    },
    [patchMessage, removeMessage, config],
  );

  const send = useCallback(
    (raw?: string) => {
      const text = (raw ?? input).trim();
      if (!text) return;
      if (compressing) {
        setToast("正在压缩记忆，请稍候");
        return;
      }
      if (streamingId) return;

      setNotice(null);
      setInput("");

      const now = Date.now();
      const userMessage: ChatMessage = {
        id: newId(),
        role: "user",
        content: text,
        createdAt: now,
      };
      const assistantMessage: ChatMessage = {
        id: newId(),
        role: "assistant",
        content: "",
        createdAt: now,
        model,
      };

      const titleSource = text;

      if (activeId) {
        setConversations((prev) =>
          prev.map((conversation) =>
            conversation.id === activeId
              ? {
                  ...conversation,
                  title:
                    conversation.messages.length === 0
                      ? makeTitle(titleSource)
                      : conversation.title,
                  messages: [...conversation.messages, userMessage, assistantMessage],
                  updatedAt: now,
                }
              : conversation,
          ),
        );
      } else {
        const conversation: Conversation = {
          id: newId(),
          title: makeTitle(titleSource),
          messages: [userMessage, assistantMessage],
          createdAt: now,
          updatedAt: now,
        };
        setConversations((prev) => [conversation, ...prev]);
        setActiveId(conversation.id);
      }

      const memory: MemoryMessage[] = [
        ...buildMemory(messages, memoryOptions),
        { role: "user", content: text },
      ];

      void runStream(assistantMessage.id, memory, model);
    },
    [activeId, compressing, input, memoryOptions, messages, model, runStream, streamingId],
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  // /清除记忆：只清上下文，消息继续留在界面上
  const clearMemory = useCallback(() => {
    if (!activeId) {
      setToast("当前没有会话，先发一条消息吧");
      return;
    }

    const count = messages.length;
    const before = contextTokens(buildMemory(messages, memoryOptions));
    const marker: MemoryMarker = {
      id: newId(),
      after: count,
      kind: "cleared",
      text: `记忆已清除 · 此前的 ${count} 条不再发送`,
      at: Date.now(),
    };

    setConversations((prev) =>
      prev.map((conversation) =>
        conversation.id === activeId
          ? {
              ...conversation,
              summary: undefined,
              memoryStart: conversation.messages.length,
              markers: [...(conversation.markers ?? []), marker],
              updatedAt: Date.now(),
            }
          : conversation,
      ),
    );
    setNotice(null);
    setToast(
      `已清除记忆：上下文 ${formatTokens(before)} → ${formatTokens(contextTokens([]))} tokens`,
    );
  }, [activeId, memoryOptions, messages]);

  // /压缩：让模型把关键内容总结成摘要，替代原记忆
  const compressMemory = useCallback(async () => {
    if (!activeId) {
      setToast("当前没有会话，先发一条消息吧");
      return;
    }
    if (compressing) return;
    if (streamingId) {
      setToast("等当前回答生成完再压缩");
      return;
    }

    const memory = buildMemory(messages, memoryOptions);
    if (memory.length === 0) {
      setToast("当前没有可压缩的记忆");
      return;
    }

    const beforeTokens = contextTokens(memory);
    const totalCount = messages.length;
    const hiddenBefore = memoryOptions.from ?? 0;

    setCompressing(true);
    setNotice(null);
    setToast("正在压缩记忆…");

    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: memory,
          model,
          apiKey: config?.apiKey,
          baseUrl: config?.baseUrl,
        }),
      });

      const data = (await res.json().catch(() => null)) as
        | { summary?: string; error?: string }
        | null;

      if (!res.ok || !data?.summary) {
        throw new Error(data?.error || `压缩失败（HTTP ${res.status}）`);
      }

      const summary = data.summary.trim();
      const afterTokens = contextTokens(buildMemory([], { summary }));
      const folded = Math.max(0, totalCount - hiddenBefore);
      const marker: MemoryMarker = {
        id: newId(),
        after: totalCount,
        kind: "compressed",
        text: `记忆已压缩 · 前 ${folded} 条折叠为摘要（${summary.length} 字）`,
        at: Date.now(),
      };

      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === activeId
            ? {
                ...conversation,
                summary,
                memoryStart: conversation.messages.length,
                markers: [...(conversation.markers ?? []), marker],
                updatedAt: Date.now(),
              }
            : conversation,
        ),
      );

      const saved =
        beforeTokens > 0
          ? Math.round(((beforeTokens - afterTokens) / beforeTokens) * 100)
          : 0;
      setToast(
        `已压缩：上下文 ${formatTokens(beforeTokens)} → ${formatTokens(afterTokens)} tokens${
          saved > 0 ? `（省 ${saved}%）` : ""
        }`,
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "压缩失败，请重试";
      setNotice(message);
      setToast(message);
    } finally {
      setCompressing(false);
    }
  }, [
    activeId,
    compressing,
    config,
    memoryOptions,
    messages,
    model,
    streamingId,
  ]);

  const handleCommand = (id: ChatCommandId) => {
    if (id === "clear-memory") clearMemory();
    else if (id === "compress") void compressMemory();
  };

  const newChat = useCallback(() => {
    stop();
    setActiveId(null);
    setNotice(null);
    setInput("");
    setPayloadMessageId(null);
  }, [stop]);

  const selectConversation = (id: string) => {
    if (id === activeId) return;
    setActiveId(id);
    setNotice(null);
    setPayloadMessageId(null);
  };

  const deleteConversation = (id: string) => {
    const target = conversations.find((c) => c.id === id);
    if (target && streamingId && target.messages.some((m) => m.id === streamingId)) {
      stop();
    }

    const remaining = conversations.filter((c) => c.id !== id);
    setConversations(remaining);
    if (activeId === id) setActiveId(remaining[0]?.id ?? null);
    if (memoryConvId === id) setMemoryOpen(false);
    setPayloadMessageId(null);
  };

  const regenerate = (assistantId: string) => {
    if (compressing || streamingId || !activeId) return;
    const index = messages.findIndex((m) => m.id === assistantId);
    if (index < 0) return;

    const memory = buildMemory(messages.slice(0, index), memoryOptions);
    if (memory.length === 0 || memory[memory.length - 1].role !== "user") return;

    const assistantMessage: ChatMessage = {
      id: newId(),
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      model,
    };

    setNotice(null);
    setConversations((prev) =>
      prev.map((conversation) =>
        conversation.id === activeId
          ? {
              ...conversation,
              messages: [...messages.slice(0, index), assistantMessage],
              updatedAt: Date.now(),
            }
          : conversation,
      ),
    );
    void runStream(assistantMessage.id, memory, model);
  };

  const changeModel = (next: string) => {
    setModel(next);
    try {
      localStorage.setItem(MODEL_KEY, next);
    } catch {
      /* ignore */
    }

    if (config) {
      const nextConfig = { ...config, model: next };
      setConfig(nextConfig);
      saveConfig(nextConfig);
    }
  };

  const handleSaveConfig = (next: LLMConfig) => {
    setConfig(next);
    saveConfig(next);
    const nextModel = next.model || DEFAULT_MODEL;
    setModel(nextModel);
    try {
      localStorage.setItem(MODEL_KEY, nextModel);
    } catch {
      /* ignore */
    }
    setSettingsOpen(false);
  };

  const handleClearConfig = () => {
    clearConfig();
    setConfig(null);
    try {
      localStorage.removeItem(MODEL_KEY);
    } catch {
      /* ignore */
    }
    setModel(DEFAULT_MODEL);
    setSettingsOpen(false);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        newChat();
      }
      if (event.key === "Escape" && streamingId) {
        stop();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newChat, stop, streamingId]);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-app text-ink">
      {sidebarOpen && (
        <>
          <div
            className="fixed inset-0 z-30 bg-black/40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-hidden
          />
          <aside className="fixed inset-y-0 left-0 z-40 lg:static lg:z-auto">
            <Sidebar
              conversations={conversations}
              activeId={activeId}
              onSelect={(id) => {
                selectConversation(id);
                if (window.innerWidth < 1024) setSidebarOpen(false);
              }}
              onNew={() => {
                newChat();
                if (window.innerWidth < 1024) setSidebarOpen(false);
              }}
              onDelete={deleteConversation}
              onShowMemory={(id) => {
                setMemoryConvId(id);
                setMemoryOpen(true);
              }}
              onClose={() => setSidebarOpen(false)}
            />
          </aside>
        </>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 px-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-hover hover:text-ink"
              aria-label={sidebarOpen ? "收起会话列表" : "展开会话列表"}
            >
              <PanelLeft size={17} />
            </button>
            <ModelMenu
              value={model}
              onChange={changeModel}
              onOpenSettings={() => setSettingsOpen(true)}
            />
            {active && (active.summary || (active.memoryStart ?? 0) > 0) && (
              <button
                type="button"
                onClick={() => {
                  setMemoryConvId(active.id);
                  setMemoryOpen(true);
                }}
                className="hidden items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px] text-faint transition hover:border-line-strong hover:text-ink sm:flex"
                title="查看当前会话记忆"
              >
                {active.summary
                  ? `摘要 ${active.summary.length} 字`
                  : `记忆起点 #${active.memoryStart}`}
              </button>
            )}
            {compressing && (
              <span className="flex items-center gap-1.5 text-[11.5px] text-faint">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                压缩中
              </span>
            )}
            {streamingId && (
              <span className="hidden items-center gap-1.5 text-[11.5px] text-faint sm:flex">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                生成中
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-hover hover:text-ink"
              aria-label="模型配置"
              title={config ? "模型配置" : "模型配置（未填写自己的 API Key，当前使用服务端默认）"}
            >
              <Settings2 size={17} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-hover hover:text-ink"
              aria-label={dark ? "切换到浅色模式" : "切换到深色模式"}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </header>

        <ChatMessages
          messages={messages}
          markers={active?.markers}
          streamingId={streamingId}
          onRegenerate={regenerate}
          onShowPayload={setPayloadMessageId}
          notice={notice}
        />

        <Composer
          value={input}
          onChange={setInput}
          onSubmit={() => send()}
          onStop={stop}
          onCommand={handleCommand}
          streaming={!!streamingId}
          busy={compressing}
          contextTokens={contextUsage}
          contextLimit={contextWindowFor(model)}
        />
      </div>

      <SettingsDialog
        open={settingsOpen}
        config={config}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveConfig}
        onClear={handleClearConfig}
      />

      <MemoryPanel
        open={memoryOpen}
        conversation={memoryConversation}
        onClose={() => setMemoryOpen(false)}
      />
      <PayloadPanel
        open={payloadMessageId !== null}
        preview={requestPreview}
        onClose={() => setPayloadMessageId(null)}
      />

      {toast && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-[80] max-w-[86vw] -translate-x-1/2 truncate rounded-full bg-[#2b2b2b] px-4 py-1.5 text-[12.5px] text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
