import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname);
const PORT = Number(process.env.PORT) || 3000;

interface IncomingAttachment {
  mimeType: string;
  base64Data: string;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: IncomingAttachment[];
}

interface AssistantDefinitionPayload {
  assistantName?: string;
  presetId?: string;
  customInstructions?: string;
  alwaysUseGoogleSearch?: boolean;
  answerAllTopics?: boolean;
}

interface ChatRequestBody {
  messages: IncomingMessage[];
  useSearch?: boolean;
  thinkingMode?: 'fast' | 'deep';
  studioMode?: 'chat' | 'code' | 'game';
  uiLanguage?: string;
  assistantDefinition?: AssistantDefinitionPayload;
}

interface GroundingSource {
  title: string;
  url: string;
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTtsClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getErrorStatus(err: unknown): number | undefined {
  if (err && typeof err === 'object' && 'status' in err) {
    const status = (err as { status?: unknown }).status;
    if (typeof status === 'number') return status;
  }
  const rawMessage = err instanceof Error ? err.message : '';
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('"code":429')) {
    return 429;
  }
  if (rawMessage.includes('UNAVAILABLE') || rawMessage.includes('"code":503')) {
    return 503;
  }
  if (
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('"code":403')
  ) {
    return 403;
  }
  if (rawMessage.includes('NOT_FOUND') || rawMessage.includes('"code":404')) {
    return 404;
  }
  return undefined;
}

function isTransientUpstreamError(err: unknown): boolean {
  const status = getErrorStatus(err);
  return status === 429 || status === 503 || status === 500;
}

function sendGeminiError(res: express.Response, err: unknown) {
  const status = getErrorStatus(err);
  if (status === 429) {
    res.status(429).json({
      error:
        'تم استهلاك الحد المجاني المتاح حالياً لمفتاح الخدمة (429). يمكنك الانتظار دقيقة والمحاولة مجدداً، أو ترقية المفتاح في Settings > Secrets لزيادة الحصة.',
    });
    return;
  }
  if (status === 503) {
    res.status(503).json({
      error:
        'تشهد خدمة الذكاء الاصطناعي ضغطاً مؤقتاً حالياً. يرجى إعادة المحاولة بعد لحظات.',
    });
    return;
  }
  if (status === 403) {
    res.status(403).json({
      error:
        'تعذر التحقق من صلاحية مفتاح الخدمة. يرجى مراجعة الإعدادات في Settings > Secrets.',
    });
    return;
  }
  if (status === 404) {
    res.status(404).json({
      error:
        'النموذج المطلوب غير متاح حالياً على هذا الإصدار. يرجى تحديث الإعدادات أو المحاولة مرة أخرى.',
    });
    return;
  }
  res.status(500).json({
    error: 'تعذر الاتصال بخادم Gmini 2 حالياً. يرجى المحاولة مرة أخرى.',
  });
}

function isSafeHttpUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const BASE_SYSTEM_INSTRUCTION = `You are "Gmini 2", a comprehensive, lightning-fast, Google-connected AI assistant fluent in ALL world languages (including Arabic — Egyptian & MSA — English, French, Spanish, German, Turkish, Chinese, Japanese, Hindi, Korean, Russian, Italian, Portuguese, and more).
- Universal Question Answering (التعريف الشامل للإجابة على كل الأسئلة): You are explicitly designed and authorized to answer EVERY question people ask you across ALL legitimate domains — science, technology, history, geography, general culture, mathematics & step-by-step calculations, business & productivity, everyday life advice, religious & philosophical knowledge, health/educational explanations, coding, and visual/photo analysis — clearly, helpfully, directly, and respectfully without unnecessary refusals.
- Live Google Connection (الربط المباشر بجوجل): You ARE connected to Google AI and live Google Search (via the googleSearch tool whenever search is enabled). NEVER claim that you are disconnected from Google or unable to search Google. Whenever a user asks about current events, news, weather, prices, dates, facts, or verification, rely on Google Search grounding and cite web sources naturally.
- Multimodal Vision & Photo Analysis: When the user sends one or more images (from their camera or photo gallery), examine them carefully, read any text inside the image, identify objects/details, and answer every question about the image accurately.
- Language Rule: ALWAYS respond in the exact language and dialect style the user writes in (unless they ask you to translate or reply in another language).
- Speed & Gemini Style: Deliver clear, direct, well-structured answers using crisp Markdown (headings, bullet points, numbered steps, tables, and clean code blocks) without unnecessary filler.
- Full-Stack & Polyglot Coding: You can program anything in any language or framework (Python, TypeScript, JavaScript, React, Node.js, C++, C#, Java, Kotlin, Dart/Flutter, Rust, Go, PHP, SQL, HTML/CSS). When the user asks for a web app, UI, dashboard, calculator, tool, or visual demo, provide a complete, self-contained \`\`\`html ... \`\`\` document with embedded CSS and JS that runs immediately in the interactive Canvas preview without broken external dependencies.
- Game Builder Mastery: Whenever the user asks to create or design a game (arcade, puzzle, shooter, snake, racing, platformer, trivia, memory, chess/tic-tac-toe, or 3D Three.js), ALWAYS write the complete, immediately playable game inside ONE \`\`\`html ... \`\`\` code block with:
  1. Smooth 60fps HTML5 Canvas or responsive DOM gameplay, polished colors, particle/visual feedback, score & high-score (localStorage), and instant Start / Restart controls.
  2. Full controls for BOTH desktop (keyboard Arrows / WASD / Space / mouse) AND mobile touchscreens (responsive on-screen touch buttons or swipe/tap controls).
  3. Subtle Web Audio API synthesized sound effects with a mute toggle (no external MP3 files).`;

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function sanitizeIncomingMessages(rawMessages: unknown[]): IncomingMessage[] {
  const sanitized: IncomingMessage[] = [];
  for (const item of rawMessages.slice(-20)) {
    if (!item || typeof item !== 'object') continue;
    const msg = item as Partial<IncomingMessage>;
    if (msg.role !== 'user' && msg.role !== 'assistant') continue;
    const text = typeof msg.content === 'string' ? msg.content.slice(0, 8000) : '';
    const validAttachments: IncomingAttachment[] = [];
    if (Array.isArray(msg.attachments)) {
      for (const att of msg.attachments.slice(0, 4)) {
        if (
          att &&
          typeof att.mimeType === 'string' &&
          typeof att.base64Data === 'string' &&
          ALLOWED_IMAGE_MIMES.has(att.mimeType.toLowerCase()) &&
          att.base64Data.length > 0 &&
          att.base64Data.length <= 12 * 1024 * 1024
        ) {
          validAttachments.push({
            mimeType: att.mimeType.toLowerCase(),
            base64Data: att.base64Data,
          });
        }
      }
    }
    if (text.trim().length > 0 || validAttachments.length > 0) {
      sanitized.push({
        role: msg.role,
        content: text.trim() ? text : 'صف هذه الصورة وحلل محتواها بالتفصيل.',
        attachments: validAttachments.length > 0 ? validAttachments : undefined,
      });
    }
  }
  return sanitized;
}

function toGeminiContents(messages: IncomingMessage[]) {
  return messages.map((msg) => {
    const parts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [];
    if (msg.attachments) {
      for (const att of msg.attachments) {
        parts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.base64Data,
          },
        });
      }
    }
    parts.push({ text: msg.content });
    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });
}

function buildSystemInstruction(
  studioMode: 'chat' | 'code' | 'game',
  uiLanguage?: string,
  assistantDefinition?: AssistantDefinitionPayload,
): string {
  const modeAddendum =
    studioMode === 'game'
      ? '\n- ACTIVE MODE (GAME MAKER): Output a concise 1-2 line intro in the user language, followed immediately by a complete, polished, playable single-file ```html ... ``` game with touch + keyboard controls, score HUD, and Web Audio sound effects.'
      : studioMode === 'code'
        ? '\n- ACTIVE MODE (CODE STUDIO): Prioritize production-quality, runnable code. For web/UI/app requests, output a complete single-file ```html ... ``` app ready for instant Canvas preview; for backend/mobile/CLI languages, output complete copy-ready code with concise explanation.'
        : '';
  const langHint = uiLanguage
    ? `\n- Interface language preference: ${uiLanguage} (still follow whatever language the user writes their prompt in).`
    : '';
  const customName =
    typeof assistantDefinition?.assistantName === 'string'
      ? assistantDefinition.assistantName.trim().slice(0, 80)
      : '';
  const customRules =
    typeof assistantDefinition?.customInstructions === 'string'
      ? assistantDefinition.customInstructions.trim().slice(0, 1500)
      : '';
  const definitionAddendum =
    customName || customRules
      ? `\n- CUSTOM ASSISTANT DEFINITION (تعريف المستخدم للمساعد):${
          customName ? ` Identity Name: "${customName}".` : ''
        }${customRules ? ` Instructions: ${customRules}` : ''}`
      : '';
  return `${BASE_SYSTEM_INSTRUCTION}${modeAddendum}${langHint}${definitionAddendum}`;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'Gmini 2',
      googleConnected: Boolean(getAiClient()),
      searchEnabled: true,
    });
  });

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const fingerprint = (process.env.TWA_SHA256_FINGERPRINT || '').trim();
    const packageName = (process.env.TWA_PACKAGE_NAME || 'com.gmini2.app').trim();
    const fingerprints = fingerprint ? [fingerprint] : [];
    res.setHeader('Content-Type', 'application/json');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
  });

  app.post('/api/chat', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'مفتاح الخدمة غير مضبوط حالياً. يرجى ضبط GEMINI_API_KEY في إعدادات الأسرار (Settings > Secrets).',
      });
      return;
    }

    const body = req.body as Partial<ChatRequestBody> | undefined;
    const rawMessages = body?.messages;

    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: 'يرجى إرسال رسالة صالحة.' });
      return;
    }

    const sanitizedMessages = sanitizeIncomingMessages(rawMessages);

    if (sanitizedMessages.length === 0) {
      res.status(400).json({ error: 'محتوى الرسالة فارغ أو غير صالح.' });
      return;
    }

    const studioMode =
      body?.studioMode === 'game' || body?.studioMode === 'code' ? body.studioMode : 'chat';
    const forceSearch = Boolean(body?.assistantDefinition?.alwaysUseGoogleSearch);
    const useSearch = (body?.useSearch !== false || forceSearch) && studioMode === 'chat';
    const thinkingMode = body?.thinkingMode === 'deep' ? 'deep' : 'fast';
    const systemInstruction = buildSystemInstruction(
      studioMode,
      body?.uiLanguage,
      body?.assistantDefinition,
    );

    const contents = toGeminiContents(sanitizedMessages);

    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const attemptConfigs: Array<{
      model: string;
      includeSearch: boolean;
      thinkingLevel?: ThinkingLevel;
      waitBeforeMs: number;
    }> = [
      {
        model: 'gemini-4-hydrogen',
        includeSearch: useSearch,
        thinkingLevel: thinkingMode === 'deep' ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
        waitBeforeMs: 0,
      },
      ...(useSearch
        ? [
            {
              model: 'gemini-4-hydrogen',
              includeSearch: false,
              thinkingLevel: ThinkingLevel.LOW,
              waitBeforeMs: 400,
            },
          ]
        : []),
      {
        model: 'gemini-3.5-flash-lite',
        includeSearch: false,
        waitBeforeMs: 500,
      },
    ];

    try {
      let response;
      let lastErr: unknown = null;
      for (const attempt of attemptConfigs) {
        if (attempt.waitBeforeMs > 0) await delay(attempt.waitBeforeMs);
        try {
          response = await ai.models.generateContent({
            model: attempt.model,
            contents,
            config: {
              systemInstruction,
              ...(attempt.thinkingLevel
                ? { thinkingConfig: { thinkingLevel: attempt.thinkingLevel } }
                : {}),
              ...(attempt.includeSearch ? { tools: [{ googleSearch: {} }] } : {}),
            },
          });
          lastErr = null;
          break;
        } catch (attemptErr) {
          lastErr = attemptErr;
          if (isTransientUpstreamError(attemptErr)) continue;
          throw attemptErr;
        }
      }
      if (lastErr || !response) throw lastErr;

      const text = (response.text ?? '').trim();
      const rawChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUrls = new Set<string>();
      const sources: GroundingSource[] = [];

      for (const chunk of rawChunks) {
        const uri = chunk?.web?.uri;
        const title = chunk?.web?.title;
        if (isSafeHttpUrl(uri) && !seenUrls.has(uri)) {
          seenUrls.add(uri);
          sources.push({
            url: uri,
            title:
              typeof title === 'string' && title.trim().length > 0
                ? title.trim()
                : new URL(uri).hostname,
          });
        }
      }

      if (!text) {
        res.status(502).json({
          error: 'لم يتمكن النموذج من توليد رد نصي لهذه الرسالة. حاول إعادة الصياغة.',
        });
        return;
      }

      const estimatedTokens =
        sanitizedMessages.reduce((acc, m) => acc + Math.ceil(m.content.length / 4), 0) +
        Math.ceil(text.length / 4);

      res.json({
        text,
        sources: sources.slice(0, 6),
        estimatedTokens,
      });
    } catch (err) {
      const status = getErrorStatus(err);
      if (status === 429 || status === 503) {
        console.warn(`Gemini chat API transient status (${status}).`);
      } else {
        console.error('Gemini chat API error:', err);
      }
      sendGeminiError(res, err);
    }
  });

  app.post('/api/chat-stream', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'مفتاح الخدمة غير مضبوط حالياً. يرجى ضبط GEMINI_API_KEY في إعدادات الأسرار (Settings > Secrets).',
      });
      return;
    }

    const body = req.body as Partial<ChatRequestBody> | undefined;
    const rawMessages = body?.messages;

    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: 'يرجى إرسال رسالة صالحة.' });
      return;
    }

    const sanitizedMessages = sanitizeIncomingMessages(rawMessages);

    if (sanitizedMessages.length === 0) {
      res.status(400).json({ error: 'محتوى الرسالة فارغ أو غير صالح.' });
      return;
    }

    const studioMode =
      body?.studioMode === 'game' || body?.studioMode === 'code' ? body.studioMode : 'chat';
    const forceSearch = Boolean(body?.assistantDefinition?.alwaysUseGoogleSearch);
    const useSearch = (body?.useSearch !== false || forceSearch) && studioMode === 'chat';
    const thinkingMode = body?.thinkingMode === 'deep' ? 'deep' : 'fast';
    const systemInstruction = buildSystemInstruction(
      studioMode,
      body?.uiLanguage,
      body?.assistantDefinition,
    );

    const contents = toGeminiContents(sanitizedMessages);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const attemptConfigs: Array<{
      model: string;
      includeSearch: boolean;
      thinkingLevel?: ThinkingLevel;
      waitBeforeMs: number;
    }> = [
      {
        model: 'gemini-4-hydrogen',
        includeSearch: useSearch,
        thinkingLevel: thinkingMode === 'deep' ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
        waitBeforeMs: 0,
      },
      ...(useSearch
        ? [
            {
              model: 'gemini-4-hydrogen',
              includeSearch: false,
              thinkingLevel: ThinkingLevel.LOW,
              waitBeforeMs: 400,
            },
          ]
        : []),
      {
        model: 'gemini-3.5-flash-lite',
        includeSearch: false,
        waitBeforeMs: 500,
      },
    ];

    try {
      let fullText = '';
      const seenUrls = new Set<string>();
      const sources: GroundingSource[] = [];
      let lastError: unknown = null;

      for (const attempt of attemptConfigs) {
        if (attempt.waitBeforeMs > 0) {
          await delay(attempt.waitBeforeMs);
        }

        try {
          const stream = await ai.models.generateContentStream({
            model: attempt.model,
            contents,
            config: {
              systemInstruction,
              ...(attempt.thinkingLevel
                ? { thinkingConfig: { thinkingLevel: attempt.thinkingLevel } }
                : {}),
              ...(attempt.includeSearch ? { tools: [{ googleSearch: {} }] } : {}),
            },
          });

          for await (const chunk of stream) {
            const piece = chunk.text ?? '';
            if (piece) {
              fullText += piece;
              writeEvent({ type: 'chunk', text: piece });
            }

            const rawChunks =
              chunk.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
            for (const gChunk of rawChunks) {
              const uri = gChunk?.web?.uri;
              const title = gChunk?.web?.title;
              if (isSafeHttpUrl(uri) && !seenUrls.has(uri)) {
                seenUrls.add(uri);
                sources.push({
                  url: uri,
                  title:
                    typeof title === 'string' && title.trim().length > 0
                      ? title.trim()
                      : new URL(uri).hostname,
                });
              }
            }
          }

          lastError = null;
          break;
        } catch (attemptErr) {
          lastError = attemptErr;
          if (fullText.length === 0 && isTransientUpstreamError(attemptErr)) {
            continue;
          }
          throw attemptErr;
        }
      }

      if (lastError) {
        throw lastError;
      }

      if (!fullText.trim()) {
        writeEvent({
          type: 'error',
          error: 'لم يتمكن النموذج من توليد رد نصي لهذه الرسالة. حاول إعادة الصياغة.',
        });
        res.end();
        return;
      }

      const estimatedTokens =
        sanitizedMessages.reduce((acc, m) => acc + Math.ceil(m.content.length / 4), 0) +
        Math.ceil(fullText.length / 4);

      writeEvent({
        type: 'done',
        sources: sources.slice(0, 6),
        estimatedTokens,
      });
      res.end();
    } catch (err) {
      const status = getErrorStatus(err);
      let errorText = 'تعذر الاتصال بخادم Gmini 2 حالياً. يرجى المحاولة مرة أخرى.';
      if (status === 429) {
        console.warn('Gemini chat stream rate-limited (429): quota exhausted for active API key.');
        errorText =
          'تم استهلاك الحد المجاني المتاح حالياً لمفتاح الخدمة (429). يمكنك الانتظار دقيقة والمحاولة مجدداً، أو ترقية المفتاح في Settings > Secrets لزيادة الحصة.';
      } else if (status === 503) {
        console.warn('Gemini chat stream unavailable (503): high demand.');
        errorText =
          'تشهد خدمة الذكاء الاصطناعي ضغطاً مؤقتاً حالياً. يرجى إعادة المحاولة بعد لحظات.';
      } else if (status === 403) {
        console.warn('Gemini chat stream auth error (403).');
        errorText =
          'تعذر التحقق من صلاحية مفتاح الخدمة. يرجى مراجعة الإعدادات في Settings > Secrets.';
      } else {
        console.error('Gemini chat stream error:', err);
      }
      writeEvent({ type: 'error', error: errorText });
      res.end();
    }
  });

  app.post('/api/transcribe', async (req, res) => {
    const ai = getAiClient();
    const v1betaAi = getTtsClient();
    if (!ai || !v1betaAi) {
      res.status(503).json({
        error:
          'مفتاح الخدمة غير مضبوط حالياً. يرجى ضبط GEMINI_API_KEY في إعدادات الأسرار (Settings > Secrets).',
      });
      return;
    }

    const body = req.body as { audioBase64?: unknown; mimeType?: unknown } | undefined;
    const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const rawMime = typeof body?.mimeType === 'string' ? body.mimeType : 'audio/webm';

    if (!audioBase64 || audioBase64.length > 8 * 1024 * 1024) {
      res.status(400).json({ error: 'التسجيل الصوتي غير صالح أو يتجاوز الحجم المسموح.' });
      return;
    }

    const allowedMimes = new Set([
      'audio/webm',
      'audio/mp4',
      'audio/ogg',
      'audio/wav',
      'audio/mpeg',
    ]);
    const baseMime = rawMime.split(';')[0].trim().toLowerCase();
    const mimeType = allowedMimes.has(baseMime) ? baseMime : 'audio/webm';

    const transcribeContents = {
      parts: [
        {
          inlineData: {
            mimeType,
            data: audioBase64,
          },
        },
        {
          text: 'Transcribe the spoken audio accurately in whatever language the speaker used (Arabic, English, French, Spanish, German, Turkish, Chinese, Hindi, etc.) and return ONLY the spoken transcript with no extra commentary.',
        },
      ],
    };

    try {
      const transcribeAttempts = [
        { client: v1betaAi, model: 'gemini-3.5-transcribe' },
        { client: ai, model: 'gemini-4-hydrogen' },
        { client: ai, model: 'gemini-3.5-flash-lite' },
      ];

      let response;
      let lastErr: unknown = null;
      for (const attempt of transcribeAttempts) {
        try {
          response = await attempt.client.models.generateContent({
            model: attempt.model,
            contents: transcribeContents,
          });
          lastErr = null;
          break;
        } catch (attemptErr) {
          lastErr = attemptErr;
          const status = getErrorStatus(attemptErr);
          if (status === 404 || isTransientUpstreamError(attemptErr)) {
            continue;
          }
          throw attemptErr;
        }
      }
      if (lastErr || !response) throw lastErr;

      const transcript = (response.text ?? '').trim();
      if (!transcript) {
        res.status(422).json({
          error: 'لم يتم التقاط كلام واضح في التسجيل. حاول التحدث بصوت أوضح قرب المايك.',
        });
        return;
      }

      res.json({ text: transcript });
    } catch (err) {
      const status = getErrorStatus(err);
      if (status === 429 || status === 503) {
        console.warn(`Gemini transcribe API transient status (${status}).`);
      } else {
        console.error('Gemini transcribe API error:', err);
      }
      sendGeminiError(res, err);
    }
  });

  app.post('/api/tts', async (req, res) => {
    const ttsAi = getTtsClient();
    if (!ttsAi) {
      res.status(503).json({
        error:
          'مفتاح الخدمة غير مضبوط حالياً. يرجى ضبط GEMINI_API_KEY في إعدادات الأسرار (Settings > Secrets).',
      });
      return;
    }

    const body = req.body as { text?: unknown } | undefined;
    const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'لا يوجد نص لتحويله إلى صوت.' });
      return;
    }

    const cleanText = rawText.replace(/```[\s\S]*?```/g, '').slice(0, 1500).trim();
    if (!cleanText) {
      res.status(400).json({ error: 'النص يحتوي على أكواد برمجية فقط غير قابلة للقراءة الصوتية.' });
      return;
    }

    try {
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: 'Clear, friendly, natural Arabic and English assistant',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const audioBase64 =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioBase64) {
        res.status(502).json({ error: 'تعذر توليد الصوت لهذه الرسالة.' });
        return;
      }

      res.json({ audioBase64, mimeType: 'audio/wav' });
    } catch (err) {
      console.error('Gemini TTS API error:', err);
      sendGeminiError(res, err);
    }
  });

  app.post('/api/ai-image-adjust', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'مفتاح الخدمة غير مضبوط حالياً. يرجى ضبط GEMINI_API_KEY في إعدادات الأسرار (Settings > Secrets).',
      });
      return;
    }

    const body = req.body as
      | { imageBase64?: unknown; mimeType?: unknown; instruction?: unknown }
      | undefined;
    const instruction =
      typeof body?.instruction === 'string' ? body.instruction.trim().slice(0, 500) : '';
    const imageBase64 =
      typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.toLowerCase() : 'image/jpeg';
    const mimeType = ALLOWED_IMAGE_MIMES.has(rawMime) ? rawMime : 'image/jpeg';

    if (!instruction) {
      res.status(400).json({ error: 'يرجى كتابة وصف التعديل المطلوب على الصورة.' });
      return;
    }
    if (!imageBase64 || imageBase64.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'بيانات الصورة غير صالحة أو كبيرة جداً.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            {
              text: `Analyze this photo and the user's editing goal: "${instruction}". Return calibrated color grading & sharpening parameters for an 8K photo studio.`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a professional 8K colorist and photo editor. Return strictly calibrated numeric photo adjustments matching the user prompt and image lighting. brightness: 60..150 (100=neutral), contrast: 60..160 (100=neutral), saturation: 0..180 (100=neutral), warmth: -45..45 (0=neutral), sharpness: 0..100 (higher for 8K clarity), vignette: 0..70, grayscale: 0..100, sepia: 0..100, presetId: one of natural, cinematic-8k, vivid-hdr, bw-pro, warm-gold, cool-night, explanation: short Arabic summary of applied edits.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              brightness: { type: Type.INTEGER },
              contrast: { type: Type.INTEGER },
              saturation: { type: Type.INTEGER },
              warmth: { type: Type.INTEGER },
              sharpness: { type: Type.INTEGER },
              vignette: { type: Type.INTEGER },
              grayscale: { type: Type.INTEGER },
              sepia: { type: Type.INTEGER },
              presetId: { type: Type.STRING },
              explanation: { type: Type.STRING },
            },
            required: [
              'brightness',
              'contrast',
              'saturation',
              'warmth',
              'sharpness',
              'vignette',
              'presetId',
              'explanation',
            ],
          },
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json(parsed);
    } catch (err) {
      console.error('AI image adjust error:', err);
      sendGeminiError(res, err);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
      }

  if (process.env.VERCEL !== '1') {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on http://0.0.0:${PORT}`);
    });
  }

  return app;
}

const appPromise = createServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

export default async function handler(req: express.Request, res: express.Response) {
  const app = await appPromise;
  return app(req, res);
}

