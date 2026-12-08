"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Brain, Layers, Loader2, Slash, Square } from "lucide-react";
import { ContextMeter } from "./ContextMeter";
import { matchCommands, parseCommandInput, type ChatCommandId } from "@/lib/commands";

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  onCommand: (id: ChatCommandId) => void;
  streaming: boolean;
  /** 压缩记忆进行中：禁用发送与命令 */
  busy?: boolean;
  disabled?: boolean;
  contextTokens: number;
  contextLimit: number;
}

const COMMAND_ICON = {
  "clear-memory": Brain,
  compress: Layers,
};

export function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  onCommand,
  streaming,
  busy,
  disabled,
  contextTokens,
  contextLimit,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pinned, setPinned] = useState(false);
  const canSend = value.trim().length > 0 && !disabled && !busy;

  const query = parseCommandInput(value);
  const matches = useMemo(() => matchCommands(query ?? ""), [query]);
  const menuOpen =
    !streaming &&
    !busy &&
    matches.length > 0 &&
    (query !== null || (pinned && value.trim() === ""));

  useEffect(() => {
    setActiveIndex(0);
  }, [query, pinned]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 208)}px`;
  }, [value]);

  useEffect(() => {
    if (!streaming) textareaRef.current?.focus();
  }, [streaming]);

  const runCommand = (index: number) => {
    const command = matches[index];
    if (!command) return;
    setPinned(false);
    onChange("");
    onCommand(command.id);
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-4 sm:px-6">
      <div
        className="relative rounded-[26px] border border-line bg-surface shadow-[var(--shadow-composer)] transition-colors focus-within:border-line-strong"
        style={{ boxShadow: "var(--shadow-composer)" }}
      >
        {menuOpen && (
          <div className="absolute bottom-[calc(100%+8px)] left-0 right-0 z-40 overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-[0_16px_44px_rgba(0,0,0,0.18)]">
            <p className="px-2.5 pb-1 pt-1 text-[11px] font-medium text-faint">
              记忆命令
            </p>
            {matches.map((command, index) => {
              const Icon = COMMAND_ICON[command.id];
              return (
                <button
                  key={command.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => runCommand(index)}
                  className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                    index === activeIndex ? "bg-hover" : "hover:bg-hover/70"
                  }`}
                >
                  <Icon size={14} className="mt-0.5 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-ink">
                      /{command.label}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-4 text-faint">
                      {command.description}
                    </span>
                  </span>
                </button>
              );
            })}
            <p className="border-t border-line px-2.5 pb-1 pt-1.5 text-[10.5px] text-faint">
              ↑↓ 选择 · Enter 执行 · Esc 取消
            </p>
          </div>
        )}

        {busy && (
          <div className="flex items-center gap-2 border-b border-line px-5 py-2.5 text-[12px] text-muted">
            <Loader2 size={13} className="animate-spin text-accent" />
            正在压缩记忆，完成后自动替换上下文，请稍候…
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (menuOpen) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => (i + 1) % matches.length);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => (i - 1 + matches.length) % matches.length);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                runCommand(activeIndex);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setPinned(false);
                onChange("");
                return;
              }
            }

            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (canSend) onSubmit();
            }
          }}
          placeholder="给 MiniMax 发送消息，输入 / 唤起命令"
          className="max-h-52 w-full resize-none bg-transparent px-5 pb-1.5 pt-3.5 text-[15px] leading-6 text-ink outline-none placeholder:text-faint"
          aria-label="消息输入框"
        />

        <div className="flex items-end justify-between gap-2 px-3 pb-2.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setPinned((v) => !v);
                textareaRef.current?.focus();
              }}
              disabled={busy}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-40 ${
                pinned
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-line text-muted hover:border-line-strong hover:bg-hover hover:text-ink"
              }`}
              aria-label="记忆命令"
              title="记忆命令：清除记忆 / 压缩"
            >
              <Slash size={15} />
            </button>
            <span className="mb-0.5 hidden pl-1 text-[11px] text-faint sm:block">
              {busy
                ? "压缩进行中，暂不可发送"
                : "Enter 发送 · Shift + Enter 换行 · / 唤起命令"}
            </span>
          </div>

          <div className="flex items-center gap-0.5">
            <ContextMeter tokens={contextTokens} limit={contextLimit} />

            {busy ? (
              <button
                type="button"
                disabled
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface2 text-faint"
                aria-label="正在压缩记忆"
              >
                <Loader2 size={15} className="animate-spin" />
              </button>
            ) : streaming ? (
              <button
                type="button"
                onClick={onStop}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-app transition hover:opacity-80"
                aria-label="停止生成"
              >
                <Square size={13} fill="currentColor" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSubmit}
                disabled={!canSend}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-app transition enabled:hover:opacity-80 disabled:cursor-not-allowed disabled:bg-surface2 disabled:text-faint"
                aria-label="发送消息"
              >
                <ArrowUp size={17} strokeWidth={2.4} />
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="mt-2.5 text-center text-[11px] text-faint">
        MiniMax 也可能会犯错，请核查重要信息。
      </p>
    </div>
  );
}
