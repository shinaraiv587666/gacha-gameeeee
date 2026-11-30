/**
 * Vendor-agnostic OpenAI-compatible Chat Completions client.
 * Configured solely via 3 server-side environment variables:
 *   - LLM_BASE_URL
 *   - LLM_API_KEY
 *   - LLM_MODEL
 *
 * Zero proprietary vendor SDK dependencies. Uses standard Web Fetch API so it
 * runs identically on Node.js, Express, Next.js App Router, and Vercel Serverless.
 */

export interface OpenAICompatConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  fallbackModel?: string;
}

export interface ChatCompletionJsonParams {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
}

const DEFAULT_GEMINI_OPENAI_BASE_URL =
  'https://generativelanguage.googleapis.com/v1beta/openai';
const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const DEFAULT_GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';

export function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('服务端未配置有效的 LLM_BASE_URL。');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('LLM_BASE_URL 格式无效，请填写完整的 http(s):// 地址。');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('LLM_BASE_URL 仅支持 http 或 https 协议。');
  }
  return trimmed.replace(/\/+$/, '');
}

/**
 * Resolves the 3 OpenAI-compatible parameters strictly from server-side process.env.
 * If LLM_API_KEY is not set explicitly but AI Studio injected GEMINI_API_KEY,
 * routes through Google's standard OpenAI-compatible endpoint with zero vendor SDKs.
 */
export function resolveLlmConfig(
  env: Record<string, string | undefined> = process.env
): OpenAICompatConfig {
  const explicitKey = env.LLM_API_KEY?.trim();
  const explicitBaseUrl = env.LLM_BASE_URL?.trim();
  const explicitModel = env.LLM_MODEL?.trim();
  const explicitFallback = env.LLM_FALLBACK_MODEL?.trim();

  if (explicitKey && explicitKey !== 'YOUR_OPENAI_COMPAT_API_KEY') {
    const baseUrl = normalizeBaseUrl(
      explicitBaseUrl || 'https://api.openai.com/v1'
    );
    const model = explicitModel || 'gpt-4o-mini';
    return {
      baseUrl,
      apiKey: explicitKey,
      model,
      fallbackModel: explicitFallback || undefined,
    };
  }

  // Automatic OpenAI-compatible bridge when running in AI Studio with GEMINI_API_KEY
  const geminiKey = env.GEMINI_API_KEY?.trim();
  if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY') {
    return {
      baseUrl: normalizeBaseUrl(
        explicitBaseUrl || DEFAULT_GEMINI_OPENAI_BASE_URL
      ),
      apiKey: geminiKey,
      model: explicitModel || DEFAULT_GEMINI_MODEL,
      fallbackModel: explicitFallback || DEFAULT_GEMINI_FALLBACK_MODEL,
    };
  }

  throw new Error(
    '服务端尚未配置 LLM_API_KEY（或 GEMINI_API_KEY），请在部署平台环境变量中配置 LLM_BASE_URL、LLM_API_KEY 与 LLM_MODEL。'
  );
}

/**
 * Extracts a valid JSON object string even if an OpenAI-compatible provider
 * wraps its output in markdown code fences or leading commentary.
 */
export function extractJsonObjectString(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '{}';

  // Strip ```json ... ``` fences if present
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  if (candidate.startsWith('{') && candidate.endsWith('}')) {
    return candidate;
  }

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }

  return candidate;
}

export function isRetryableHttpStatus(status: number, bodyText: string): boolean {
  if (status === 429 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const lower = bodyText.toLowerCase();
  return (
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('high demand') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted')
  );
}

export function formatLlmError(err: unknown, fallbackMessage: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (
    raw.includes('401') ||
    raw.includes('403') ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('invalid_api_key') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('Please pass a valid API key')
  ) {
    return '服务端 LLM_API_KEY 无效或无权限，请检查服务端环境变量配置。';
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('rate_limit')) {
    return '当前模型请求额度或频率已达上限，请稍后再试或切换 LLM_MODEL。';
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('overloaded')) {
    return '当前模型服务瞬时负载较高，请稍等几秒后重试。';
  }
  const httpMatch = raw.match(/OpenAI-compatible API HTTP (\d+):\s*([\s\S]*)/);
  if (httpMatch) {
    const status = httpMatch[1];
    const body = httpMatch[2].trim();
    try {
      const parsed = JSON.parse(body);
      const errObj = Array.isArray(parsed) ? parsed[0]?.error : parsed?.error;
      const msg = typeof errObj?.message === 'string' ? errObj.message.slice(0, 120) : '';
      if (msg) {
        return `模型接口返回 HTTP ${status}：${msg}`;
      }
    } catch {
      // ignore non-JSON body
    }
    return `模型接口返回 HTTP ${status}（请检查 LLM_BASE_URL 与 LLM_MODEL 配置）。`;
  }
  if (raw.length > 0 && raw.length < 180 && !raw.startsWith('{')) {
    return raw;
  }
  return fallbackMessage;
}

async function callOpenAICompatEndpoint(
  config: OpenAICompatConfig,
  model: string,
  params: ChatCompletionJsonParams,
  fetchImpl: typeof fetch
): Promise<{ ok: boolean; status: number; text: string }> {
  const endpoint = `${config.baseUrl}/chat/completions`;
  const payload = {
    model,
    temperature: params.temperature ?? 0.85,
    max_tokens: params.maxTokens ?? 1400,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: params.systemPrompt },
      { role: 'user', content: params.userPrompt },
    ],
  };

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
      'User-Agent': 'dice-quill-server/1.0',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    return { ok: false, status: response.status, text: errText };
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: { content?: string | Array<{ type?: string; text?: string }> };
    }>;
  };

  const content = data?.choices?.[0]?.message?.content;
  let text = '';
  if (typeof content === 'string') {
    text = content;
  } else if (Array.isArray(content)) {
    text = content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('');
  }

  return { ok: true, status: response.status, text };
}

/**
 * Sends a structured JSON chat completion request to any OpenAI-compatible
 * endpoint with automatic retry on transient overload and optional model fallback.
 */
export async function generateOpenAICompatJson<T = Record<string, unknown>>(
  params: ChatCompletionJsonParams,
  options?: {
    config?: OpenAICompatConfig;
    fetchImpl?: typeof fetch;
  }
): Promise<T> {
  const config = options?.config ?? resolveLlmConfig();
  const fetchImpl = options?.fetchImpl ?? fetch;

  const modelsToTry = [config.model];
  if (config.fallbackModel && config.fallbackModel !== config.model) {
    modelsToTry.push(config.fallbackModel);
  }

  let lastError: Error | null = null;

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx += 1) {
    const activeModel = modelsToTry[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const res = await callOpenAICompatEndpoint(
          config,
          activeModel,
          params,
          fetchImpl
        );

        if (res.ok) {
          const jsonStr = extractJsonObjectString(res.text);
          return JSON.parse(jsonStr) as T;
        }

        const retryable = isRetryableHttpStatus(res.status, res.text);
        lastError = new Error(
          `OpenAI-compatible API HTTP ${res.status}: ${res.text.slice(0, 240)}`
        );

        // On 429 rate limit or 404 model-not-found, jump straight to fallback model if available
        if ((res.status === 429 || res.status === 404) && mIdx < modelsToTry.length - 1) {
          break;
        }
        if (!retryable) {
          throw lastError;
        }
        if (attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 350));
        }
      } catch (err) {
        if (err instanceof SyntaxError) {
          lastError = new Error('模型返回的 JSON 格式解析失败，请重试。');
        } else if (err instanceof Error) {
          lastError = err;
          if (
            err.message.includes('HTTP 400') ||
            err.message.includes('HTTP 401') ||
            err.message.includes('HTTP 403')
          ) {
            throw err;
          }
        } else {
          lastError = new Error(String(err));
        }
      }
    }
  }

  throw lastError ?? new Error('AI 接口调用失败，请稍后重试。');
}
