"use client";

import { useEffect, useState } from "react";
import { Check, Copy, X } from "lucide-react";
import { estimateTokens, type RequestPreview } from "@/lib/memory";

interface PayloadPanelProps {
  open: boolean;
  preview: RequestPreview | null;
  onClose: () => void;
}

const ROLE_LABEL: Record<string, string> = {
  system: "system · 系统提示词",
  user: "user · 用户输入",
  assistant: "assistant · 模型输出",
};

export function PayloadPanel({ open, preview, onClose }: PayloadPanelProps) {
  const [view, setView] = useState<"readable" | "json">("readable");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setView("readable");
    setCopied(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const json = preview
    ? JSON.stringify(
        { model: preview.model, stream: true, messages: preview.messages },
        null,
        2,
      )
    : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  };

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
        aria-label="发给模型的输入"
        className="relative flex max-h-[88dvh] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_70px_rgba(0,0,0,0.28)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-ink">发给模型的输入</h2>
            <p className="mt-0.5 truncate text-[12px] text-faint">
              {preview
                ? `${preview.model} · ${preview.messages.length} 条消息 · ${preview.chars.toLocaleString()} 字 · 约 ${preview.tokens.toLocaleString()} tokens · 历史 ${preview.historyCount} 条`
                : "没有可展示的内容"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={copy}
              disabled={!preview}
              className="flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] text-faint transition hover:bg-hover hover:text-ink disabled:opacity-40"
              aria-label="复制请求 JSON"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? "已复制" : "复制 JSON"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-faint transition hover:bg-hover hover:text-ink"
              aria-label="关闭"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 border-b border-line px-4 py-2">
          {[
            { id: "readable" as const, label: "逐条查看" },
            { id: "json" as const, label: "原始 JSON" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`rounded-md px-2.5 py-1 text-[12px] transition ${
                view === tab.id
                  ? "bg-surface2 font-medium text-ink"
                  : "text-faint hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!preview ? (
            <p className="text-[13px] text-faint">这条消息没有可展示的请求内容。</p>
          ) : view === "readable" ? (
            <ul className="space-y-2">
              {preview.messages.map((item, index) => (
                <li
                  key={`${item.role}-${index}`}
                  className="rounded-xl border border-line bg-app px-3 py-2.5"
                >
                  <p
                    className={`mb-1.5 text-[10.5px] font-medium tracking-wide ${
                      item.role === "system"
                        ? "text-accent"
                        : item.role === "user"
                          ? "text-muted"
                          : "text-faint"
                    }`}
                  >
                    {ROLE_LABEL[item.role] || item.role}
                    <span className="ml-1.5 font-normal text-faint">
                      {item.content.length} 字 · 约{" "}
                      {estimateTokens(item.content).toLocaleString()} tokens
                    </span>
                  </p>
                  <p className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words text-[12.5px] leading-6 text-muted">
                    {item.content}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <pre className="whitespace-pre-wrap break-words rounded-xl border border-white/10 bg-[#0f1115] px-3.5 py-3 font-mono text-[11.5px] leading-[1.7] text-[#e6edf3]">
              {json}
            </pre>
          )}
        </div>

        <p className="border-t border-line px-5 py-2.5 text-[11px] leading-4 text-faint">
          这是该条提问实际发送的请求：系统提示词 + 此前记忆 + 这条问题。API Key 与接口地址在请求头，不在此处。
        </p>
      </div>
    </div>
  );
}
