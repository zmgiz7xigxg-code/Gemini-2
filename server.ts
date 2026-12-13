import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname);
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.json({ limit: '25mb' }));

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
function detectIntent(prompt: string): 'blueprint' | 'photorealistic_image' | 'chat' {
  const p = prompt.toLowerCase();
  const blueprintKeywords = [
    'مخطط هندسي',
    'رسم هندسي',
    'كروكي',
    'مخطط',
    'توزيع مواسير',
    'رسم تخطيطي',
    'خريطة توزيع',
    'blueprint',
    'schematic',
    'diagram',
    'floor plan',
  ];
  if (blueprintKeywords.some((k) => p.includes(k))) {
    return 'blueprint';
  }

  const imageKeywords = [
    'ارسم',
    'صمم صورة',
    'اعمل صورة',
    'اعمل لي صورة',
    'صور لي',
    'صورة',
    'وريني شكل',
    'تخيل شكل',
    'طوب',
    'أسمنت',
    'فوتوغرافية',
    'واقعية',
    'generate image',
    'draw',
    'create image',
    'photo of',
    'render',
    '8k',
  ];
  if (imageKeywords.some((k) => p.includes(k))) {
    return 'photorealistic_image';
  }

  return 'chat';
}

async function enhancePromptFor8K(ai: GoogleGenAI, userPrompt: string): Promise<string> {
  try {
    const res = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `You are an elite 8K photorealistic prompt engineer and architectural/real-world visualizer.
Translate and expand the user's Arabic/Egyptian or English request into an ultra-detailed, hyper-realistic English photography prompt that strictly obeys EVERY single material, texture, and detail requested by the user.
Rules:
- Strictly match the exact materials mentioned by the user: whether red clay bricks ("طوب أحمر"), white limestone/AAC blocks ("طوب أبيض"), gray cement blocks ("طوب أسمنتي"), mud/adobe bricks ("طوب لبن / تراب ومية"), bare concrete, plaster, ceramic tiles, wood, metal, or anything else—never substitute or ignore the requested material.
- If plumbing, electrical, or layout details are mentioned (such as green PPR pipes, toilet placement, sink, shower, wires), render them accurately and realistically according to the user's description.
- For any scene (construction, interiors, portraits, products, street scenes, nature), specify professional DSLR camera settings (shot on Sony A7R V, 24mm f/2.8, raw unedited photography), natural real-world lighting, lifelike shadows, authentic surface imperfections, zero CGI/cartoon look, 8K resolution.
- Output ONLY the final English prompt without quotes or explanations.

User Request: "${userPrompt}"`,
    });
    const enhanced = res.text?.trim();
    return enhanced && enhanced.length > 10 ? enhanced : userPrompt;
  } catch {
    return `${userPrompt}, ultra-realistic 8K photograph, exact requested materials, shot on DSLR, natural lighting, lifelike textures, sharp focus`;
  }
}
async function generateReal8KImage(
  ai: GoogleGenAI,
  enhancedPrompt: string,
): Promise<{ base64: string; mimeType: string } | null> {
  try {
    const imagenRes = await ai.models.generateImages({
      model: 'imagen-3.0-generate-002',
      prompt: enhancedPrompt,
      config: {
        numberOfImages: 1,
        aspectRatio: '4:3',
        outputMimeType: 'image/jpeg',
      },
    });
    const imgBytes = imagenRes.generatedImages?.[0]?.image?.imageBytes;
    if (imgBytes) {
      return { base64: imgBytes, mimeType: 'image/jpeg' };
    }
  } catch {
    // fallback to gemini-2.5-flash-image
  }

  try {
    const geminiImgRes = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: enhancedPrompt,
    });
    const parts = geminiImgRes.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        return {
          base64: part.inlineData.data,
          mimeType: part.inlineData.mimeType || 'image/png',
        };
      }
    }
  } catch {
    return null;
  }

  return null;
}

app.post('/api/chat-stream', async (req, res) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(500).json({ error: 'مفتاح GEMINI_API_KEY غير مضبوط في إعدادات السيرفر.' });
    return;
  }

  const body = req.body as ChatRequestBody;
  const messages = body.messages ?? [];
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
  const promptText = lastUserMsg?.content ?? '';

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };
  try {
    const intent = detectIntent(promptText);

    if (intent === 'photorealistic_image') {
      sendEvent({
        type: 'chunk',
        text: 'جاري تجهيز المشهد الفوتوغرافي وتصويره بدقة 8K واقعية...\n\n',
      });

      const enhancedPrompt = await enhancePromptFor8K(ai, promptText);
      const imageResult = await generateReal8KImage(ai, enhancedPrompt);

      if (imageResult) {
        const dataUri = `data:${imageResult.mimeType};base64,${imageResult.base64}`;
        const markdownOutput = `![صورة واقعية 8K](${dataUri})\n\n**تم التصميم بدقة 8K الواقعية** بناءً على طلبك:\n> *${promptText}*`;
        sendEvent({ type: 'chunk', text: markdownOutput });
        sendEvent({ type: 'done', sources: [], estimatedTokens: 450 });
        res.end();
        return;
      } else {
        sendEvent({
          type: 'chunk',
          text: '⚠️ تعذر توليد الصورة الفوتوغرافية حالياً من محرك الصور، سأقوم بشرح التفاصيل لك بدلاً من ذلك:\n\n',
        });
      }
    }

    const creatorName = 'زياد محمد عطية';
    const baseSystemInstruction =
      body.assistantDefinition?.customInstructions ||
      `أنت مساعد ذكاء اصطناعي متطور اسمك Gmini 2، قام بصنعك وتطويرك المبرمج ${creatorName}.`;

    const engineeringInstruction =
      intent === 'blueprint'
        ? `\n\n[وضع المخططات الهندسية الاحترافية]:
المستخدم يطلب مخططاً هندسياً أو توزيعاً دقيقاً.
1. قدم شرحاً هندسياً دقيقاً بالمقاسات والرموز القياسية (مثل مواسير البارد والساخن PPR، أقطار المواسير بالبوصة، أماكن المحابس، أبعاد القعدة والحوض والدش).
2. ارسم مخططاً هندسياً واضحاً ومنظماً باستخدام كود SVG احترافي عالي الدقة يوضح أماكن العناصر بوضوح تام.`
        : '';

    const contents = messages.map((m) => {
      const parts: Array<Record<string, unknown>> = [];
      if (m.attachments && m.attachments.length > 0) {
        for (const att of m.attachments) {
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.base64Data,
            },
          });
        }
      }
      if (m.content) {
        parts.push({ text: m.content });
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });
        const modelName =
      body.thinkingMode === 'deep' ? 'gemini-2.5-pro' : 'gemini-2.5-flash';

    const config: Record<string, unknown> = {
      systemInstruction: baseSystemInstruction + engineeringInstruction,
    };

    if (body.thinkingMode === 'deep') {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
    }

    if (body.useSearch && intent === 'chat') {
      config.tools = [{ googleSearch: {} }];
    }

    const stream = await ai.models.generateContentStream({
      model: modelName,
      contents,
      config,
    });

    const sources: GroundingSource[] = [];
    for await (const chunk of stream) {
      if (chunk.text) {
        sendEvent({ type: 'chunk', text: chunk.text });
      }
      const chunks =
        chunk.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      for (const c of chunks) {
        if (c.web?.uri && c.web?.title) {
          if (!sources.some((s) => s.url === c.web!.uri)) {
            sources.push({ title: c.web.title, url: c.web.uri });
          }
        }
      }
    }

    sendEvent({ type: 'done', sources, estimatedTokens: 350 });
    res.end();
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'حدث خطأ غير متوقع في الخادم.';
    sendEvent({ type: 'error', error: message });
    res.end();
  }
});

app.post('/api/edit-image-8k', async (req, res) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(500).json({ error: 'مفتاح GEMINI_API_KEY غير مضبوط.' });
    return;
  }

  try {
    const { base64Data, mimeType, prompt } = req.body as {
      base64Data: string;
      mimeType: string;
      prompt: string;
    };

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: [
        {
          inlineData: {
            data: base64Data,
            mimeType: mimeType || 'image/jpeg',
          },
        },
        {
          text: `Edit and enhance this photo to 8K ultra-realistic DSLR quality: ${prompt}`,
        },
      ],
    });

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        res.json({
          dataUrl: `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`,
        });
        return;
      }
    }

    res.status(500).json({ error: 'لم يتمكن المحرك من تعديل الصورة.' });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'فشل تعديل الصورة.',
    });
  }
});

if (process.env.NODE_ENV === 'production' && !process.env.VERCEL) {
  const distPath = path.join(ROOT_DIR, 'dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Gmini 2 server running on http://localhost:${PORT}`);
  });
}

export default app;
      
