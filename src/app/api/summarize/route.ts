import { DEFAULT_MODEL } from "@/lib/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_TRANSCRIPT_CHARS = 40_000;

const SUMMARY_PROMPT = `你是一个对话压缩器。请把给定的对话压缩成一份供模型继续对话使用的摘要。

要求：
- 用中文，控制在 800 字以内，直接输出摘要正文，不要加标题或客套话。
- 保留：用户的目标与需求、已确认的事实与结论、关键数据与专有名词、用户的偏好与约束、尚未完成的事项。
- 删掉：寒暄、重复表述、过程性推理、已经作废的方案。
- 如果对话里包含代码或命令，只保留其用途与关键结论。`;

function fail(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

function upstreamMessage(status: number, raw: string) {
  let detail = "";
  try {
    const parsed = JSON.parse(raw);
    detail =
      parsed?.error?.message ||
      parsed?.base_resp?.status_msg ||
      parsed?.message ||
      "";
  } catch {
    detail = "";
  }

  if (status === 401 || status === 403) {
    return "API Key 无效或无权限，请在模型配置里检查。";
  }
  if (status === 402) return "账户余额或套餐额度不足。";
  if (status === 429) return "请求过于频繁或已达并发上限，请稍后再试。";
  return detail || `上游返回错误（HTTP ${status}）。`;
}

export async function POST(request: Request) {
  let body: {
    messages?: { role?: string; content?: string }[];
    model?: string;
    apiKey?: string;
    baseUrl?: string;
  };

  try {
    body = await request.json();
  } catch {
    return fail("请求体格式不正确。");
  }

  const apiKey = (body.apiKey || "").trim() || process.env.MINIMAX_API_KEY || "";
  if (!apiKey) {
    return fail("还没有可用的 API Key，请先在「模型配置」里填写。");
  }

  const baseUrl = (
    (body.baseUrl || "").trim() ||
    process.env.MINIMAX_BASE_URL ||
    "https://api.minimax.cn/v1"
  ).replace(/\/+$/, "");

  const model = (body.model || "").trim() || DEFAULT_MODEL;

  const lines: string[] = [];
  for (const item of body.messages ?? []) {
    if (!item || typeof item.content !== "string") continue;
    const content = item.content.trim();
    if (!content) continue;
    if (item.role === "system") lines.push(`【此前摘要】\n${content}`);
    else if (item.role === "user") lines.push(`用户：${content}`);
    else if (item.role === "assistant") lines.push(`助手：${content}`);
  }

  if (lines.length === 0) {
    return fail("没有可压缩的内容。");
  }

  let transcript = lines.join("\n\n");
  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    transcript = `（更早内容已省略）\n${transcript.slice(-MAX_TRANSCRIPT_CHARS)}`;
  }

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
        max_tokens: 1600,
        temperature: 0.3,
        messages: [
          { role: "system", content: SUMMARY_PROMPT },
          { role: "user", content: `以下是需要压缩的对话：\n\n${transcript}` },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "TimeoutError";
    return fail(
      isTimeout ? "压缩超时（60 秒），请稍后重试。" : "无法连接模型服务，请检查网络或接口地址。",
      502,
    );
  }

  const raw = await upstream.text().catch(() => "");

  if (!upstream.ok) {
    return fail(upstreamMessage(upstream.status, raw), upstream.status || 502);
  }

  let data: {
    choices?: { message?: { content?: string | null; reasoning_content?: string | null } }[];
    base_resp?: { status_code?: number; status_msg?: string };
  };

  try {
    data = JSON.parse(raw);
  } catch {
    return fail("压缩接口返回的内容不是合法 JSON。");
  }

  const code = Number(data.base_resp?.status_code || 0);
  if (code) {
    return fail(`模型返回错误（${code}）：${data.base_resp?.status_msg || "未知错误"}`);
  }

  const message = data.choices?.[0]?.message;
  let summary = (message?.content || "").trim();

  // 部分模型会把总结写进 think 里，正文为空时兜底
  if (!summary && message?.reasoning_content) {
    summary = message.reasoning_content.trim();
  }

  if (!summary) {
    return fail("模型没有返回摘要内容，请重试。");
  }

  return Response.json({ ok: true, summary });
}
