export interface LLMConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export const CONFIG_KEY = "minimax-chat:llm-config:v1";
export const DEFAULT_BASE_URL = "https://api.minimax.cn/v1";

export function loadConfig(): LLMConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LLMConfig>;
    if (!parsed || typeof parsed.apiKey !== "string" || !parsed.apiKey.trim()) {
      return null;
    }
    return {
      apiKey: parsed.apiKey.trim(),
      baseUrl: (parsed.baseUrl || DEFAULT_BASE_URL).trim(),
      model: (parsed.model || "").trim(),
    };
  } catch {
    return null;
  }
}

export function saveConfig(config: LLMConfig) {
  try {
    localStorage.setItem(
      CONFIG_KEY,
      JSON.stringify({
        apiKey: config.apiKey.trim(),
        baseUrl: config.baseUrl.trim() || DEFAULT_BASE_URL,
        model: config.model.trim(),
      }),
    );
  } catch {
    /* ignore */
  }
}

export function clearConfig() {
  try {
    localStorage.removeItem(CONFIG_KEY);
  } catch {
    /* ignore */
  }
}

export function normalizeBaseUrl(raw: string) {
  const url = (raw || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(url) ? url : null;
}
