"use client";

import { useState } from "react";

interface ContextMeterProps {
  tokens: number;
  limit: number;
}

function formatK(value: number) {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return `${Math.max(0, Math.round(value))}`;
}

export function ContextMeter({ tokens, limit }: ContextMeterProps) {
  const [pinned, setPinned] = useState(false);
  const safeLimit = limit > 0 ? limit : 1;
  const percent = Math.min(100, (tokens / safeLimit) * 100);
  const radius = 8.5;
  const circumference = 2 * Math.PI * radius;
  const dash = (Math.min(100, percent) / 100) * circumference;

  const color =
    percent >= 90 ? "#ef4444" : percent >= 70 ? "#f59e0b" : "var(--accent)";

  return (
    <div className="relative flex items-center">
      <button
        type="button"
        onClick={() => setPinned((v) => !v)}
        onBlur={() => setPinned(false)}
        className="group/meter relative flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-hover"
        aria-label={`上下文已使用 ${percent.toFixed(1)}%，${formatK(tokens)} / ${formatK(safeLimit)} tokens`}
      >
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
          <circle
            cx="11"
            cy="11"
            r={radius}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="2.4"
            opacity="0.55"
          />
          <circle
            cx="11"
            cy="11"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference}`}
            transform="rotate(-90 11 11)"
            style={{ transition: "stroke-dasharray 0.35s ease" }}
          />
        </svg>

        <span
          className={`pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#2b2b2b] px-2 py-1 text-[11px] leading-4 text-white shadow-md transition ${
            pinned ? "opacity-100" : "opacity-0 group-hover/meter:opacity-100"
          }`}
        >
          {percent.toFixed(1)}% · {formatK(tokens)} / {formatK(safeLimit)} 上下文已使用
        </span>
      </button>
    </div>
  );
}
