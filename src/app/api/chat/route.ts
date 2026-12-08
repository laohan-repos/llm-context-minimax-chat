import { DEFAULT_MODEL } from "@/lib/models";
import { MAX_MEMORY_CHARS, MAX_MEMORY_MESSAGES, SYSTEM_PROMPT } from "@/lib/prompt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

function friendlyError(status: number, raw: string) {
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
    return "API Key 无效或无权限，请点击右上角「模型配置」检查后重试。";
  }
  if (status === 402) {
    return "MiniMax 账户余额或套餐额度不足，请充值后再试。";
  }
  if (status === 429) {
    return "请求过于频繁或已达并发上限，请稍后重试。";
  }
  if (status === 422) {
    return "内容未通过安全检查，请调整措辞后重试。";
  }
  return detail || `上游服务返回错误（HTTP ${status}），请稍后重试。`;
}

/**
 * M3 会把思考过程以 <think>...</think> 的形式放进 content 里，
 * 这里做一个流式的状态机，把思考内容与正式回答分开推给前端。
 */
function createThinkSplitter() {
  let buffer = "";
  let inThink = false;
  let detecting = true;

  return {
    push(chunk: string): { reasoning: string; content: string } {
      buffer += chunk;
      let reasoning = "";
      let content = "";

      while (buffer.length > 0) {
        if (inThink) {
          const end = buffer.indexOf("</think>");
          if (end === -1) {
            // 可能是被截断的结束标签，保留尾部
            const keep = 8;
            if (buffer.length > keep) {
              reasoning += buffer.slice(0, buffer.length - keep);
              buffer = buffer.slice(buffer.length - keep);
            }
            break;
          }
          reasoning += buffer.slice(0, end);
          buffer = buffer.slice(end + "</think>".length);
          inThink = false;
          detecting = false;
          continue;
        }

        if (detecting) {
          const open = "<think>";
          // 排除 markdown 里正常的“<think”开头文本
          if (!open.startsWith(buffer) && !buffer.startsWith(open)) {
            detecting = false;
            content += buffer;
            buffer = "";
            break;
          }
          if (buffer.startsWith(open)) {
            buffer = buffer.slice(open.length);
            inThink = true;
            continue;
          }
          break; // 还在等待判断
        }

        content += buffer;
        buffer = "";
      }

      return { reasoning, content };
    },
    flush(): { reasoning: string; content: string } {
      const rest = buffer;
      buffer = "";
      if (!rest) return { reasoning: "", content: "" };
      return inThink ? { reasoning: rest, content: "" } : { reasoning: "", content: rest };
    },
  };
}

function normalizeContent(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text) return null;
  return text.length > MAX_MEMORY_CHARS ? text.slice(0, MAX_MEMORY_CHARS) : text;
}

export async function POST(request: Request) {
  let body: {
    message?: string;
    messages?: { role?: string; content?: string }[];
    model?: string;
    apiKey?: string;
    baseUrl?: string;
  };

  try {
    body = await request.json();
  } catch {
    return jsonError("请求体格式不正确。", 400);
  }

  const apiKey = (body.apiKey || "").trim() || process.env.MINIMAX_API_KEY || "";
  const baseUrl = (
    (body.baseUrl || "").trim() ||
    process.env.MINIMAX_BASE_URL ||
    "https://api.minimax.cn/v1"
  ).replace(/\/+$/, "");

  if (!apiKey) {
    return jsonError(
      "还没有可用的 API Key，请点击右上角「模型配置」填写后保存。",
      400,
    );
  }

  // 组装记忆：优先使用 messages 历史，其次退回单条 message
  const history: { role: "system" | "user" | "assistant"; content: string }[] = [];

  if (Array.isArray(body.messages)) {
    for (const item of body.messages) {
      if (!item) continue;
      if (item.role !== "user" && item.role !== "assistant" && item.role !== "system") {
        continue;
      }
      const content = normalizeContent(item.content);
      if (!content) continue;
      history.push({ role: item.role, content });
    }
  }

  const fallbackMessage =
    typeof body.message === "string" ? body.message.trim() : "";

  const memory: { role: "system" | "user" | "assistant"; content: string }[] =
    history.length > 0
      ? history.slice(-MAX_MEMORY_MESSAGES)
      : fallbackMessage
        ? [{ role: "user", content: fallbackMessage }]
        : [];

  if (memory.length === 0) {
    return jsonError("消息内容不能为空。", 400);
  }

  // 上游要求最后一条是用户消息，否则补一条空提问容易被拒
  if (memory[memory.length - 1].role !== "user" && !fallbackMessage) {
    memory.push({ role: "user", content: "请基于以上内容继续。" });
  }

  const requestedModel = (body.model || "").trim();
  const model = requestedModel && requestedModel.length <= 100 ? requestedModel : DEFAULT_MODEL;

  const upstreamPayload = {
    model,
    stream: true,
    messages: [{ role: "system", content: SYSTEM_PROMPT }, ...memory],
  };

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(upstreamPayload),
      signal: request.signal,
    });
  } catch {
    return jsonError("无法连接 MiniMax 服务，请检查网络或接口地址。", 502);
  }

  if (!upstream.ok || !upstream.body) {
    const raw = await upstream.text().catch(() => "");
    return jsonError(friendlyError(upstream.status, raw), upstream.status || 502);
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      };

      const reader = upstream.body!.getReader();
      const splitter = createThinkSplitter();
      let buffer = "";

      const emitReasoning = (text: string) => {
        if (text) send({ type: "reasoning", text });
      };
      const emitContent = (text: string) => {
        if (text) send({ type: "content", text });
      };

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          let lineEnd = buffer.indexOf("\n");

          while (lineEnd !== -1) {
            const line = buffer.slice(0, lineEnd).trim();
            buffer = buffer.slice(lineEnd + 1);
            lineEnd = buffer.indexOf("\n");

            if (!line || line.startsWith(":")) continue;
            if (!line.startsWith("data:")) continue;

            const data = line.slice(5).trim();
            if (!data || data === "[DONE]") continue;

            let chunk: {
              choices?: {
                delta?: {
                  content?: string | null;
                  reasoning_content?: string | null;
                };
                finish_reason?: string | null;
              }[];
              usage?: {
                total_tokens?: number;
                prompt_tokens?: number;
                completion_tokens?: number;
              } | null;
              base_resp?: { status_code?: number; status_msg?: string };
            };

            try {
              chunk = JSON.parse(data);
            } catch {
              continue;
            }

            if (chunk.base_resp && chunk.base_resp.status_code) {
              send({
                type: "error",
                message: chunk.base_resp.status_msg || "生成过程中出现错误。",
              });
              continue;
            }

            const delta = chunk.choices?.[0]?.delta;
            if (delta?.reasoning_content) {
              emitReasoning(delta.reasoning_content);
            }
            if (delta?.content) {
              const split = splitter.push(delta.content);
              emitReasoning(split.reasoning);
              emitContent(split.content);
            }
            if (chunk.usage) {
              send({ type: "usage", usage: chunk.usage });
            }
          }
        }

        const rest = splitter.flush();
        emitReasoning(rest.reasoning);
        emitContent(rest.content);

        send({ type: "done" });
      } catch (error) {
        if (!(error instanceof Error && error.name === "AbortError")) {
          send({ type: "error", message: "生成中断，请稍后重试。" });
        }
      } finally {
        try {
          reader.releaseLock();
        } catch {
          /* ignore */
        }
        try {
          controller.close();
        } catch {
          /* 已经关闭 */
        }
      }
    },
    cancel() {
      upstream.body?.cancel().catch(() => {});
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
