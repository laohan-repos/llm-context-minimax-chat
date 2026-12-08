"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Settings2, Sparkles } from "lucide-react";
import { MODELS } from "@/lib/models";

interface ModelMenuProps {
  value: string;
  onChange: (model: string) => void;
  onOpenSettings: () => void;
}

export function ModelMenu({ value, onChange, onOpenSettings }: ModelMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const preset = MODELS.find((m) => m.id === value);
  const label = preset?.name ?? value;
  const isCustom = !preset;

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[14px] font-medium text-ink transition hover:bg-hover"
      >
        <span className="max-w-[46vw] truncate">{label}</span>
        {preset?.tag && (
          <span className="rounded-full bg-accent/12 px-1.5 py-0.5 text-[10px] font-medium text-accent">
            {preset.tag}
          </span>
        )}
        {isCustom && (
          <span className="rounded-full bg-surface2 px-1.5 py-0.5 text-[10px] font-medium text-faint">
            自定义
          </span>
        )}
        <ChevronDown size={14} className="text-faint" />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-[288px] overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-[0_10px_40px_rgba(0,0,0,0.14)]">
          <p className="px-2.5 pb-1.5 pt-1 text-[11px] font-medium tracking-wide text-faint">
            选择模型
          </p>
          {MODELS.map((model) => (
            <button
              key={model.id}
              type="button"
              onClick={() => {
                onChange(model.id);
                setOpen(false);
              }}
              className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition hover:bg-hover"
            >
              <Sparkles size={14} className="mt-0.5 shrink-0 text-accent" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                  {model.name}
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-4 text-faint">
                  {model.description}
                </span>
              </span>
              {model.id === value && (
                <Check size={14} className="mt-0.5 shrink-0 text-accent" />
              )}
            </button>
          ))}

          {isCustom && (
            <div className="flex items-start gap-2.5 rounded-lg bg-surface2/60 px-2.5 py-2.5">
              <Sparkles size={14} className="mt-0.5 shrink-0 text-faint" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-ink">
                  {value}
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-4 text-faint">
                  来自模型配置的自定义模型
                </span>
              </span>
              <Check size={14} className="mt-0.5 shrink-0 text-accent" />
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenSettings();
            }}
            className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-line px-2.5 py-2.5 text-[12.5px] text-muted transition hover:bg-hover hover:text-ink"
          >
            <Settings2 size={14} />
            模型配置（API Key / 接口地址）
          </button>
        </div>
      )}
    </div>
  );
}
