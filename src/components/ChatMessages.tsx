"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  Brain,
  Check,
  ChevronRight,
  Code2,
  Copy,
  RefreshCw,
  Scissors,
} from "lucide-react";
import { Markdown } from "./Markdown";
import type { ChatMessage, MemoryMarker } from "@/lib/models";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          /* ignore */
        }
      }}
      className="flex h-7 w-7 items-center justify-center rounded-md text-faint transition hover:bg-hover hover:text-ink"
      aria-label="复制回答"
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}

function Reasoning({ text, streaming }: { text: string; streaming: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mb-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 text-[12.5px] text-muted transition hover:text-ink"
      >
        <Brain size={13} />
        <span>{streaming ? "正在深度思考…" : "已深度思考"}</span>
        <ChevronRight
          size={13}
          className={`transition-transform ${open ? "rotate-90" : ""}`}
        />
      </button>
      {open && (
        <div className="mt-2 whitespace-pre-wrap border-l-2 border-line pl-3 text-[13px] leading-6 text-muted">
          {text}
        </div>
      )}
    </div>
  );
}

function AssistantAvatar() {
  return (
    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#10a37f,#0b6b8f)] text-[11px] font-semibold text-white">
      M
    </span>
  );
}

interface ChatMessagesProps {
  messages: ChatMessage[];
  markers?: MemoryMarker[];
  streamingId: string | null;
  onRegenerate: (id: string) => void;
  onShowPayload: (id: string) => void;
  notice?: string | null;
}

export function ChatMessages({
  messages,
  markers = [],
  streamingId,
  onRegenerate,
  onShowPayload,
  notice,
}: ChatMessagesProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const [showJump, setShowJump] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || messages.length === 0 || !stickRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, notice]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
    stickRef.current = nearBottom;
    setShowJump(!nearBottom);
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    stickRef.current = true;
    setShowJump(false);
  };

  const lastAssistantId = [...messages].reverse().find((m) => m.role === "assistant")?.id;

  const markerGroups = new Map<number, MemoryMarker[]>();
  for (const marker of markers) {
    const index = Math.min(Math.max(marker.after, 0), messages.length);
    markerGroups.set(index, [...(markerGroups.get(index) ?? []), marker]);
  }

  const renderMarkers = (index: number) => {
    const list = markerGroups.get(index);
    if (!list || list.length === 0) return null;
    return list.map((marker) => (
      <div key={marker.id} className="my-5 flex items-center gap-2.5">
        <span className="h-px flex-1 bg-line" />
        <span className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] text-faint">
          {marker.kind === "compressed" ? (
            <Scissors size={11} />
          ) : (
            <Brain size={11} />
          )}
          {marker.text}
        </span>
        <span className="h-px flex-1 bg-line" />
      </div>
    ));
  };

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto overscroll-contain"
      >
        {messages.length === 0 ? (
          <div className="min-h-full w-full" />
        ) : (
          <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
            {messages.map((message, index) => (
              <Fragment key={message.id}>
                {renderMarkers(index)}
                {message.role === "user" ? (
                <div
                  key={message.id}
                  className="group/user mb-6 flex items-center justify-end gap-1.5 animate-fade-up"
                >
                  <div className="max-w-[82%] whitespace-pre-wrap rounded-[20px] rounded-br-md bg-surface2 px-4 py-2.5 text-[15px] leading-7 text-ink sm:max-w-[72%]">
                    {message.content}
                  </div>
                  <button
                    type="button"
                    onClick={() => onShowPayload(message.id)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-faint opacity-100 transition hover:bg-hover hover:text-ink focus-visible:opacity-100 sm:opacity-0 sm:group-hover/user:opacity-100"
                    aria-label="查看发给模型的输入"
                    title="查看发给模型的输入"
                  >
                    <Code2 size={13.5} />
                  </button>
                </div>
              ) : (
                <div key={message.id} className="group mb-7 flex gap-3 animate-fade-up">
                  <AssistantAvatar />
                  <div className="min-w-0 flex-1 pt-0.5">
                    {message.reasoning ? (
                      <Reasoning
                        text={message.reasoning}
                        streaming={streamingId === message.id && !message.content}
                      />
                    ) : null}

                    {message.content ? (
                      <div className="relative">
                        <Markdown content={message.content} />
                        {streamingId === message.id && <span className="caret" />}
                      </div>
                    ) : streamingId === message.id ? (
                      <div className="flex h-7 items-center gap-1">
                        {[0, 1, 2].map((i) => (
                          <span
                            key={i}
                            className="dot h-1.5 w-1.5 rounded-full bg-faint"
                            style={{ animationDelay: `${i * 0.15}s` }}
                          />
                        ))}
                      </div>
                    ) : message.error ? (
                      <p className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-[13.5px] text-red-500">
                        {message.content || "生成失败，请重试。"}
                      </p>
                    ) : null}

                    {streamingId !== message.id && (
                      <div className="mt-1.5 flex items-center gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                        <CopyButton text={message.content} />
                        {message.id === lastAssistantId && (
                          <button
                            type="button"
                            onClick={() => onRegenerate(message.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-faint transition hover:bg-hover hover:text-ink"
                            aria-label="重新生成"
                          >
                            <RefreshCw size={13.5} />
                          </button>
                        )}
                        {message.model && (
                          <span className="ml-1 text-[11px] text-faint">{message.model}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                )}
              </Fragment>
            ))}

            {renderMarkers(messages.length)}

            {notice && (
              <div className="mb-6 ml-10 rounded-lg border border-red-500/30 bg-red-500/5 px-3.5 py-2.5 text-[13px] leading-6 text-red-500">
                {notice}
              </div>
            )}
            <div className="h-2" />
          </div>
        )}
      </div>

      {showJump && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute bottom-4 left-1/2 flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-md transition hover:text-ink"
          aria-label="回到最新消息"
        >
          <ArrowDown size={15} />
        </button>
      )}
    </div>
  );
}
