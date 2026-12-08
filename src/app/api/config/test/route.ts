import { DEFAULT_MODEL } from "@/lib/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

function upstreamMessage(status: number, raw: string) {
  let detail = "";
  let code = 0;
  try {
    const parsed = JSON.parse(raw);
    detail =
      parsed?.error?.message ||
      parsed?.base_resp?.status_msg ||
      parsed?.message ||
      "";
    code = Number(parsed?.base_resp?.status_code || 0);
  } catch {
    detail = "";
  }

  if (status === 401 || status === 403) {
    return "API Key 无效或没有访问权限，请确认 Key 复制完整。";
  }
  if (status === 402 || code === 1008) {
    return "账户余额或套餐额度不足。";
  }
  if (status === 404) {
    return "接口地址或模型名称不存在，请检查 Base URL 与模型名。";
  }
  if (status === 429) {
    return "请求过于频繁或已达并发上限，请稍后再试。";
  }
  if (code) {
    return `上游返回错误（${code}）：${detail || "未知错误"}`;
  }
  return detail || `上游返回错误（HTTP ${status}）。`;
}

export async function POST(request: Request) {
  let body: { apiKey?: string; baseUrl?: string; model?: string };

  try {
    body = await request.json();
  } catch {
    return fail("请求体格式不正确。");
  }

  const apiKey = (body.apiKey || "").trim();
  if (!apiKey) return fail("请先填写 API Key。");

  const baseUrl = (body.baseUrl || "https://api.minimax.cn/v1")
    .trim()
    .replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(baseUrl)) {
    return fail("接口地址需要以 http:// 或 https:// 开头。");
  }

  const model = (body.model || "").trim() || DEFAULT_MODEL;

  const started = Date.now();
  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        stream: false,
        max_tokens: 24,
        messages: [{ role: "user", content: "只回复两个字：可用" }],
      }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "TimeoutError";
    return fail(
      isTimeout
        ? "连接超时（30 秒），请检查接口地址或网络。"
        : "无法连接该接口地址，请检查 Base URL 是否正确、网络是否可访问。",
      502,
    );
  }

  const latency = Date.now() - started;
  const raw = await upstream.text().catch(() => "");

  if (!upstream.ok) {
    return fail(upstreamMessage(upstream.status, raw), upstream.status || 502);
  }

  let data: {
    choices?: {
      message?: { content?: string | null; reasoning_content?: string | null };
      finish_reason?: string | null;
    }[];
    base_resp?: { status_code?: number; status_msg?: string };
    usage?: { total_tokens?: number } | null;
  };

  try {
    data = JSON.parse(raw);
  } catch {
    return fail("接口返回的内容不是合法 JSON，请确认 Base URL 是 OpenAI 兼容接口。");
  }

  const code = Number(data.base_resp?.status_code || 0);
  if (code) {
    return fail(
      `接口返回错误（${code}）：${data.base_resp?.status_msg || "未知错误"}`,
    );
  }

  const reply =
    data.choices?.[0]?.message?.content?.trim() ||
    data.choices?.[0]?.message?.reasoning_content?.trim() ||
    "";

  if (!reply && !data.choices?.length) {
    return fail("接口没有返回任何内容，该模型或接口可能不可用。");
  }

  return Response.json({
    ok: true,
    model,
    latency,
    sample: reply.slice(0, 80),
    tokens: data.usage?.total_tokens ?? null,
  });
}
