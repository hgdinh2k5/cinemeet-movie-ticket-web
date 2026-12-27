import { GoogleGenAI } from '@google/genai';

const buildCandidateModels = () => {
  const configured = process.env.LLM_MODEL ? process.env.LLM_MODEL.trim() : '';
  const defaults = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
  const list = [];
  if (configured) {
    list.push(configured);
  }
  for (const d of defaults) {
    if (!list.includes(d)) list.push(d);
  }
  return list;
};

const buildClientBackends = (apiKey) => {
  if (!apiKey) return [];
  const preferVertex =
    apiKey.startsWith('AQ.') ||
    String(process.env.GOOGLE_GENAI_USE_VERTEXAI || '').toLowerCase() === 'true';

  const makeClient = (vertexai) => {
    try {
      return new GoogleGenAI({ vertexai, apiKey });
    } catch {
      return null;
    }
  };

  const vertex = makeClient(true);
  const geminiApi = makeClient(false);

  const ordered = preferVertex
    ? [
        vertex ? { label: 'vertex-express', client: vertex } : null,
        geminiApi ? { label: 'gemini-api', client: geminiApi } : null,
      ]
    : [
        geminiApi ? { label: 'gemini-api', client: geminiApi } : null,
        vertex ? { label: 'vertex-express', client: vertex } : null,
      ];

  return ordered.filter(Boolean);
};

const withTimeout = (promise, ms) => {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`LLM timeout after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

export class GeminiLlmClient {
  constructor() {
    this.apiKey = (process.env.LLM_API_KEY || '').trim();
    this.backends = buildClientBackends(this.apiKey);
    this.candidateModels = buildCandidateModels();
    this.workingRoute = null;
    this.disabledDueToAuthError = false;
    this.maxToolRounds = 3;
    this.timeoutMs = 12000;
  }

  isEnabled() {
    if (process.env.CHATBOT_AI_ENABLED === 'false') return false;
    if (this.disabledDueToAuthError) return false;
    return this.backends.length > 0;
  }

  async generateWithTools({
    systemInstruction,
    history = [],
    userMessage,
    functionDeclarations = [],
    toolExecutor = null,
    ctx = null,
    catalog = null,
  }) {
    if (!this.isEnabled()) return null;

    const contents = [];
    for (const turn of (history || []).slice(-8)) {
      if (!turn || !['user', 'model'].includes(turn.role)) continue;
      const text = typeof turn.text === 'string' ? turn.text.trim().slice(0, 500) : '';
      if (!text) continue;
      contents.push({ role: turn.role, parts: [{ text }] });
    }
    contents.push({ role: 'user', parts: [{ text: userMessage }] });

    const toolsEnabled =
      process.env.CHATBOT_TOOLS_ENABLED !== 'false' &&
      functionDeclarations.length > 0 &&
      Boolean(toolExecutor);

    const config = {
      systemInstruction,
      temperature: 0.4,
      maxOutputTokens: 1600,
    };
    if (toolsEnabled) {
      config.tools = [{ functionDeclarations }];
    }

    const routesToTry = this.workingRoute
      ? [this.workingRoute]
      : this.backends.flatMap((backend) =>
          this.candidateModels.map((model) => ({ ...backend, model }))
        );

    let authFailureCount = 0;

    for (const route of routesToTry) {
      try {
        const result = await this.#runToolLoop(
          route.client,
          route.model,
          [...contents],
          config,
          toolExecutor,
          ctx,
          catalog
        );
        if (!this.workingRoute) {
          this.workingRoute = route;
          console.log(`[Chatbot LLM] Connected via ${route.label} (model=${route.model})`);
        }
        return result;
      } catch (err) {
        const status = err?.status || err?.code || '';
        const msg = String(err?.message || '');
        const isNotFound =
          status === 404 ||
          /NOT_FOUND|not found|does not exist|is not supported/i.test(msg);
        const isAuth =
          status === 401 ||
          status === 403 ||
          /API_KEY_INVALID|invalid api key|PERMISSION_DENIED|UNAUTHENTICATED|credentials/i.test(msg);

        if (isAuth) {
          authFailureCount += 1;
          console.warn(
            `[Chatbot LLM] Xác thực thất bại trên ${route.label} (model=${route.model}, status=${status || 'ERR'}).`
          );
          continue;
        }
        if (isNotFound) {
          console.warn(
            `[Chatbot LLM] Model "${route.model}" không khả dụng trên ${route.label}, thử lựa chọn tiếp theo...`
          );
          continue;
        }
        console.warn(
          `[Chatbot LLM] Lỗi gọi ${route.label} / "${route.model}" (${status || 'ERR'}): thử fallback.`
        );
        continue;
      }
    }

    if (routesToTry.length > 0 && authFailureCount === routesToTry.length) {
      this.disabledDueToAuthError = true;
      console.warn('[Chatbot LLM] Tất cả endpoint xác thực thất bại; chuyển sang chế độ Deterministic + FAQ.');
    }

    return null;
  }

  async #runToolLoop(client, model, contents, config, toolExecutor, ctx, catalog) {
    let accumulatedToolText = '';
    const allowedTimes = [];
    const allowedAmounts = [];

    for (let round = 0; round < this.maxToolRounds; round += 1) {
      const response = await withTimeout(
        client.models.generateContent({ model, contents, config }),
        this.timeoutMs
      );

      const candidate = response?.candidates?.[0];
      const finishReason = candidate?.finishReason;
      if (finishReason === 'MAX_TOKENS') {
        return { text: null, finishReason, toolOutputsText: accumulatedToolText, allowedTimes, allowedAmounts };
      }

      const functionCalls = response?.functionCalls || [];
      if (functionCalls.length === 0 || !toolExecutor) {
        return {
          text: response?.text || '',
          finishReason,
          toolOutputsText: accumulatedToolText,
          allowedTimes,
          allowedAmounts,
        };
      }

      if (candidate?.content) {
        contents.push(candidate.content);
      }

      const responseParts = [];
      for (const call of functionCalls) {
        const result = await toolExecutor.execute(call.name, call.args || {}, ctx, catalog);
        const serialized = JSON.stringify(result).slice(0, 4000);
        accumulatedToolText += `\n${serialized}`;

        if (Array.isArray(result.rows)) {
          for (const r of result.rows) {
            if (r.time) allowedTimes.push(r.time);
            if (r.basePrice) allowedAmounts.push(r.basePrice);
          }
        }
        if (result.draftSummary) {
          if (result.draftSummary.time) allowedTimes.push(result.draftSummary.time);
          if (result.draftSummary.estimatedTotal) allowedAmounts.push(result.draftSummary.estimatedTotal);
        }

        responseParts.push({
          functionResponse: {
            name: call.name,
            response: { result },
          },
        });
      }

      contents.push({ role: 'user', parts: responseParts });
    }

    return { text: null, finishReason: 'MAX_TOOL_ROUNDS', toolOutputsText: accumulatedToolText, allowedTimes, allowedAmounts };
  }
}
