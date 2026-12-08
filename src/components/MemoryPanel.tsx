"use client";

import { useEffect, useMemo } from "react";
import { Brain, Sparkles, User, X } from "lucide-react";
import { SYSTEM_PROMPT } from "@/lib/prompt";
import { buildMemory, estimateTokens, memoryChars, memoryTokens } from "@/lib/memory";
import type { Conversation } from "@/lib/models";

interface MemoryPanelProps {
  open: boolean;
  conversation: Conversation | null;
  onClose: () => void;
}

export function MemoryPanel({ open, conversation, onClose }: MemoryPanelProps) {
  const memory = useMemo(
    () =>
      buildMemory(conversation?.messages ?? [], {
        from: conversation?.memoryStart ?? 0,
        summary: conversation?.summary,
      }),
    [conversation?.messages, conversation?.memoryStart, conversation?.summary],
  );
  const messages = useMemo(
    () => memory.filter((item) => item.role !== "system"),
    [memory],
  );
  const summary = conversation?.summary?.trim() || "";
  const hiddenCount = conversation?.memoryStart ?? 0;
  const chars = useMemo(() => memoryChars(memory), [memory]);
  const tokens = useMemo(() => memoryTokens(memory), [memory]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="会话记忆"
        className="relative flex max-h-[88dvh] w-full max-w-[620px] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_70px_rgba(0,0,0,0.28)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-ink">
              <Brain size={15} className="text-accent" />
              会话记忆
            </h2>
            <p className="mt-0.5 truncate text-[12px] text-faint">
              {conversation?.title || "未命名会话"} · {messages.length} 条消息
              {summary ? " · 含摘要" : ""} · {chars.toLocaleString()} 字 · 约{" "}
              {tokens.toLocaleString()} tokens
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-faint transition hover:bg-hover hover:text-ink"
            aria-label="关闭"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <section>
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="text-[12.5px] font-medium text-muted">系统提示词</h3>
              <span className="rounded-full bg-surface2 px-2 py-0.5 text-[10.5px] text-faint">
                每次请求固定发送
              </span>
            </div>
            <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-app px-3.5 py-3 font-mono text-[12px] leading-[1.7] text-muted">
              {SYSTEM_PROMPT}
            </pre>
          </section>

          {summary && (
            <section>
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="text-[12.5px] font-medium text-muted">压缩摘要</h3>
                <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10.5px] text-accent">
                  替代早前 {hiddenCount} 条消息
                </span>
              </div>
              <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-app px-3.5 py-3 text-[12.5px] leading-6 text-muted">
                {summary}
              </pre>
            </section>
          )}

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[12.5px] font-medium text-muted">
                用户输入与模型输出
              </h3>
              <span className="text-[10.5px] text-faint">
                {hiddenCount > 0 && !summary
                  ? `已清除前 ${hiddenCount} 条 · 最多 30 条`
                  : "按发送顺序，最多 30 条"}
              </span>
            </div>

            {messages.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-3.5 py-6 text-center text-[12.5px] text-faint">
                {summary
                  ? "当前记忆只有上面的摘要，新消息会继续追加到这里。"
                  : "当前没有记忆（已清除，或还没有发过消息）。"}
              </p>
            ) : (
              <ul className="space-y-2">
                {messages.map((item, index) => {
                  const isUser = item.role === "user";
                  return (
                    <li
                      key={`${item.role}-${index}`}
                      className="rounded-xl border border-line bg-app px-3 py-2.5"
                    >
                      <div className="mb-1.5 flex items-center gap-1.5">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full ${
                            isUser
                              ? "bg-surface2 text-muted"
                              : "bg-[linear-gradient(135deg,#10a37f,#0b6b8f)] text-white"
                          }`}
                        >
                          {isUser ? <User size={11} /> : <Sparkles size={11} />}
                        </span>
                        <span className="text-[12px] font-medium text-ink">
                          {isUser ? "用户" : "模型"}
                        </span>
                        <span className="text-[10.5px] text-faint">
                          #{index + 1} · {item.content.length} 字 · 约{" "}
                          {estimateTokens(item.content).toLocaleString()} tokens
                        </span>
                      </div>

                      <p className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-[12.5px] leading-6 text-muted">
                        {item.content}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <p className="border-t border-line px-5 py-2.5 text-[11px] leading-4 text-faint">
          发送消息时会带上系统提示词与以上记忆；超出 30 条只保留最近的记录。
        </p>
      </div>
    </div>
  );
}
