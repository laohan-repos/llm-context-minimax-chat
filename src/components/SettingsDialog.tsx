"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  X,
} from "lucide-react";
import {
  DEFAULT_BASE_URL,
  normalizeBaseUrl,
  type LLMConfig,
} from "@/lib/config";
import { DEFAULT_MODEL, MODELS } from "@/lib/models";

interface SettingsDialogProps {
  open: boolean;
  config: LLMConfig | null;
  onClose: () => void;
  onSave: (config: LLMConfig) => void;
  onClear: () => void;
}

type TestResult =
  | { kind: "success"; message: string }
  | { kind: "error"; message: string }
  | null;

const PRESET_MODELS = MODELS.map((m) => m.id);

export function SettingsDialog({
  open,
  config,
  onClose,
  onSave,
  onClear,
}: SettingsDialogProps) {
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(DEFAULT_BASE_URL);
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<TestResult>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setApiKey(config?.apiKey ?? "");
    setBaseUrl(config?.baseUrl || DEFAULT_BASE_URL);
    setModel(config?.model || DEFAULT_MODEL);
    setShowKey(false);
    setTesting(false);
    setResult(null);
    setError(null);
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const validate = () => {
    if (!apiKey.trim()) return "请填写 API Key。";
    if (!normalizeBaseUrl(baseUrl)) return "接口地址需要以 http:// 或 https:// 开头。";
    return null;
  };

  const handleTest = async () => {
    const problem = validate();
    if (problem) {
      setError(problem);
      setResult(null);
      return;
    }

    setError(null);
    setResult(null);
    setTesting(true);

    try {
      const res = await fetch("/api/config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: apiKey.trim(), baseUrl, model }),
      });
      const data = (await res.json().catch(() => null)) as
        | {
            ok?: boolean;
            error?: string;
            latency?: number;
            sample?: string;
            model?: string;
          }
        | null;

      if (!res.ok || !data?.ok) {
        setResult({
          kind: "error",
          message: data?.error || `测试失败（HTTP ${res.status}）`,
        });
      } else {
        setResult({
          kind: "success",
          message: `连接成功 · ${data.model} · ${data.latency} ms${
            data.sample ? ` · 返回「${data.sample}」` : ""
          }`,
        });
      }
    } catch {
      setResult({ kind: "error", message: "请求测试接口失败，请检查本地服务是否运行。" });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    onSave({
      apiKey: apiKey.trim(),
      baseUrl: normalizeBaseUrl(baseUrl) || DEFAULT_BASE_URL,
      model: model.trim() || DEFAULT_MODEL,
    });
  };

  const inputClass =
    "w-full rounded-lg border border-line bg-app px-3 py-2 text-[13.5px] text-ink outline-none transition placeholder:text-faint focus:border-accent/60";

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden
      />

      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="模型配置"
        className="relative flex max-h-[90dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_70px_rgba(0,0,0,0.28)]"
      >
        <div className="flex items-start justify-between px-5 pb-3 pt-4">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">模型配置</h2>
            <p className="mt-0.5 text-[12px] text-faint">
              填写自己的 API Key，配置只保存在当前浏览器
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1 -mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg text-faint transition hover:bg-hover hover:text-ink"
            aria-label="关闭"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 pb-1">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-muted">
              API Key
            </label>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  setResult(null);
                  setError(null);
                }}
                placeholder="sk-..."
                autoComplete="off"
                spellCheck={false}
                className={`${inputClass} pr-10 font-mono text-[12.5px]`}
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-faint transition hover:bg-hover hover:text-ink"
                aria-label={showKey ? "隐藏 Key" : "显示 Key"}
              >
                {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-muted">
              接口地址（OpenAI 兼容）
            </label>
            <input
              value={baseUrl}
              onChange={(e) => {
                setBaseUrl(e.target.value);
                setResult(null);
                setError(null);
              }}
              placeholder="https://api.minimax.cn/v1"
              spellCheck={false}
              className={`${inputClass} font-mono text-[12.5px]`}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-muted">
              模型名称
            </label>
            <input
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                setResult(null);
                setError(null);
              }}
              placeholder="MiniMax-M3.1-Flash"
              spellCheck={false}
              className={`${inputClass} font-mono text-[12.5px]`}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRESET_MODELS.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setModel(id);
                    setResult(null);
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11.5px] transition ${
                    model.trim() === id
                      ? "border-accent/40 bg-accent/10 text-accent"
                      : "border-line text-faint hover:border-line-strong hover:text-ink"
                  }`}
                >
                  {id}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="flex items-start gap-1.5 rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-[12.5px] leading-5 text-red-500">
              <AlertCircle size={14} className="mt-0.5 shrink-0" />
              {error}
            </p>
          )}

          {result && (
            <p
              className={`flex items-start gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] leading-5 ${
                result.kind === "success"
                  ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400"
                  : "border-red-500/30 bg-red-500/5 text-red-500"
              }`}
            >
              {result.kind === "success" ? (
                <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
              ) : (
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
              )}
              <span className="min-w-0 break-words">{result.message}</span>
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg px-2 py-1.5 text-[12.5px] text-faint transition hover:text-red-500"
          >
            清除配置
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-[12.5px] font-medium text-muted transition hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
            >
              {testing && <Loader2 size={13} className="animate-spin" />}
              {testing ? "测试中…" : "测试连接"}
            </button>
            <button
              type="submit"
              className="h-8 rounded-lg bg-ink px-3.5 text-[12.5px] font-medium text-app transition hover:opacity-85"
            >
              保存并使用
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
