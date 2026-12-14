import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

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
    'رسمة هندسية',
    'رسم هندسية',
    'رسمة شقة',
    'كروكي',
    'مخطط',
    'توزيع مواسير',
    'رسم تخطيطي',
    'خريطة توزيع',
    'تخطيط شقة',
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
    'صور',
    'وريني شكل',
    'تخيل شكل',
    'اعمل لي حمام',
    'اعمل لي شقة',
    'اعمل لي غرفة',
    'اعمل لي أوضة',
    'طوب أحمر',
    'طوب أبيض',
    'طوب',
    'أسمنت',
    'مدهونة',
    'دهان',
    'رتب لي',
    'ترتيب',
    'ديكور',
    'تشطيب',
    'شاشة',
    'ثلاجة',
    'فوتوغرافية',
    'واقعية',
    'بروفيشنال',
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
      model: 'gemini-3.5-flash-lite',
      contents: `You are an elite 8K photorealistic architectural, interior design, and real-world photography prompt engineer.
Translate and expand the user's Arabic/Egyptian or English request into an ultra-detailed, hyper-realistic English photography prompt that strictly obeys EVERY single material, furniture item, appliance, color, and layout detail requested by the user.

Strict Rules:
1. Exact Materials: Strictly match every material requested—such as exposed red clay bricks ("طوب أحمر"), white AAC blocks ("طوب أبيض"), cement plaster ("أسمنت / محارة"), painted apartment walls ("شقة مدهونة"), ceramic tiles, marble, wood, or green PPR plumbing pipes. Never substitute unfinished materials with finished ones unless requested.
2. Exact Appliances & Furniture Placement: If the user asks to arrange or place specific items (e.g., TV screen "شاشة", refrigerator "ثلاجة", sofa, bed, kitchen cabinets, toilet, sink, shower), describe a clean, logical, well-organized architectural layout featuring every single requested item clearly visible in its proper place.
3. Camera & Realism: Specify professional architectural/interior DSLR photography (shot on Sony A7R V, 24mm tilt-shift wide-angle lens, f/4, raw unedited real-world photo), balanced natural daylight and warm interior lighting, realistic shadows, authentic surface textures, zero CGI/3D cartoon look, ultra-sharp 8K resolution.
4. Output ONLY the final English prompt without quotes, titles, or explanations.

User Request: "${userPrompt}"`,
    });
    const enhanced = res.text?.trim();
    return enhanced && enhanced.length > 10 ? enhanced : userPrompt;
  } catch {
    return `${userPrompt}, ultra-realistic 8K architectural interior photograph, exact requested materials and appliances, shot on Sony A7R V 24mm lens, natural lighting, lifelike textures, sharp focus`;
  }
}

async function generateReal8KImage(
  ai: GoogleGenAI,
  enhancedPrompt: string,
): Promise<{ base64: string; mimeType: string } | null> {
  const imagenModels = ['imagen-3.0-generate-002', 'imagen-4.0-generate-001'];
  for (const model of imagenModels) {
    try {
      const imagenRes = await ai.models.generateImages({
        model,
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
      // try next imagen model
    }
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
        text: 'جاري تجهيز التصميم وتصوير المشهد الفوتوغرافي الاحترافي بدقة 8K...\n\n',
      });

      const enhancedPrompt = await enhancePromptFor8K(ai, promptText);
      const imageResult = await generateReal8KImage(ai, enhancedPrompt);

      if (imageResult) {
        const dataUri = `data:${imageResult.mimeType};base64,${imageResult.base64}`;
        const markdownOutput = `![صورة واقعية احترافية 8K](${dataUri})\n\n**تم التصميم بدقة 8K الاحترافية** بناءً على طلبك:\n> *${promptText}*`;
        sendEvent({ type: 'chunk', text: markdownOutput });
        sendEvent({ type: 'done', sources: [], estimatedTokens: 450 });
        res.end();
        return;
      } else {
        sendEvent({
          type: 'chunk',
          text: '⚠️ تعذر توليد الصورة حالياً من محرك الصور (قد يكون بسبب ضغط الطلبات)، سأقوم بشرح التفاصيل الهندسية والترتيب لك بدلاً من ذلك:\n\n',
        });
      }
    }

    const creatorName = 'زياد محمد عطية';
    const baseSystemInstruction =
      body.assistantDefinition?.customInstructions ||
      `أنت مساعد ذكاء اصطناعي متطور اسمك Gmini 2، قام بصنعك وتطويرك المبرمج ${creatorName}. أنت مبرمج محترف، وصانع ألعاب خبير، ومهندس معماري ومصمم ديكور محترف، تقدم إجابات دقيقة وأكواداً كاملة ومنظمة.`;

    const engineeringInstruction =
      intent === 'blueprint'
        ? `\n\n[وضع المخططات الهندسية الاحترافية]:
المستخدم يطلب رسماً هندسياً أو مخطط شقة أو توزيعاً دقيقاً.
1. قدم شرحاً هندسياً دقيقاً بالمقاسات والأبعاد القياسية وتوزيع الغرف والأثاث أو المواسير.
2. ارسم مخططاً هندسياً واضحاً ومنظماً جداً (2D Architectural Floor Plan / Schematic) باستخدام كود SVG احترافي متكامل الأبعاد والبيانات باللغة العربية بوضوح تام.`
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

    const modelName = 'gemini-3.5-flash-lite';

    const config: Record<string, unknown> = {
      systemInstruction: baseSystemInstruction + engineeringInstruction,
      temperature: 0.4,
    };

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
    const rawMessage =
         
