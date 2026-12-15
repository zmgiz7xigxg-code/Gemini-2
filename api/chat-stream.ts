import { GoogleGenAI } from '@google/genai';

export const config = {
  maxDuration: 60,
};

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({ apiKey });
}

async function detectImageIntent(
  ai: GoogleGenAI,
  prompt: string,
  hasAttachments: boolean
): Promise<boolean> {
  const imageKeywords =
    /(صورة|صور|صوره|ارسم|رسم|صمم|تصميم|عدل|تعديل|توليد|جيب لي|هات لي|وريني|generate|create|draw|edit|photo|image|picture)/i;
  if (imageKeywords.test(prompt)) {
    return true;
  }

  try {
    const res = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Does the user want to see, find, create a new image/photo OR edit an attached image? Has attachment: ${hasAttachments}. Message: "${prompt}". Reply ONLY "YES" or "NO".`,
    });
    return res.text?.trim().toUpperCase().startsWith('YES') ?? false;
  } catch {
    return hasAttachments;
  }
}

async function enhancePhotoPrompt(ai: GoogleGenAI, userPrompt: string): Promise<string> {
  try {
    const res = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Translate and expand this request into a concise, realistic English DSLR photography prompt (max 25 words, specify exact model, angle, natural daylight, realistic textures). Return ONLY the English text without quotes: "${userPrompt}"`,
    });
    return res.text?.trim() || userPrompt;
  } catch {
    return userPrompt;
  }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ai = getAiClient();
  if (!ai) {
    return res.status(500).json({ error: 'مفتاح GEMINI_API_KEY غير مضبوط في Vercel.' });
  }

  const body = req.body || {};
  const messages = body.messages ?? [];
  const lastUserMsg = messages.length > 0 ? messages[messages.length - 1] : null;
  const promptText = lastUserMsg?.content ?? '';
  const attachments = lastUserMsg?.attachments ?? [];

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const wantsImage = await detectImageIntent(ai, promptText, attachments.length > 0);

    if (wantsImage) {
      sendEvent({ type: 'chunk', text: 'جاري تجهيز الصورة الفوتوغرافية 8K...\n\n' });

      // 1. المحاولة الأولى: موديل جوجل المجاني لتعديل وتوليد الصور (gemini-2.0-flash-exp)
      try {
        const requestParts: any[] = [];
        for (const att of attachments) {
          requestParts.push({
            inlineData: { mimeType: att.mimeType, data: att.base64Data },
          });
        }

        requestParts.push({
          text:
            attachments.length > 0
              ? `Edit and retouch this photograph professionally in ultra-realistic 8K DSLR quality according to this instruction: ${promptText}`
              : `Generate an ultra-realistic, professional 8K DSLR photograph showing: ${promptText}`,
        });

        const imgRes = await ai.models.generateContent({
          model: 'gemini-2.0-flash-exp',
          contents: requestParts,
          config: {
            responseModalities: ['TEXT', 'IMAGE'],
          },
        });

        const candidates = imgRes.candidates;
        if (candidates && candidates.length > 0 && candidates[0].content?.parts) {
          for (const part of candidates[0].content.parts) {
            if (part.inlineData?.data) {
              const mime = part.inlineData.mimeType || 'image/png';
              const dataUri = `data:${mime};base64,${part.inlineData.data}`;
              sendEvent({
                type: 'chunk',
                text: `![صورة فوتوغرافية](${dataUri})\n\n**تم التنفيذ عبر محرر Gmini 2 الفوتوغرافي:**\n> *${promptText}*`,
              });
              sendEvent({ type: 'done', sources: [], estimatedTokens: 450 });
              return res.end();
            }
          }
        }
      } catch (freeModelErr) {
        console.warn('Fallback to Flux engine:', freeModelErr);
      }

      // 2. المحاولة الثانية: جلب الصورة من محرك Flux وتحويلها إلى Base64 داخل السيرفر لتظهر فوراً في الشات
      if (attachments.length === 0) {
        try {
          const proPrompt = await enhancePhotoPrompt(ai, promptText);
          const encodedPrompt = encodeURIComponent(proPrompt);
          const seed = Math.floor(Math.random() * 1000000);
          const fetchUrl = `https://pollinations.ai{encodedPrompt}?model=flux&width=1024&height=1024&seed=${seed}&nologo=true`;

          const imgFetch = await fetch(fetchUrl);
          if (imgFetch.ok) {
            const arrayBuffer = await imgFetch.arrayBuffer();
            const base64Img = Buffer.from(arrayBuffer).toString('base64');
            const mimeType = imgFetch.headers.get('content-type') || 'image/jpeg';
            const dataUri = `data:${mimeType};base64,${base64Img}`;

            sendEvent({
              type: 'chunk',
              text: `![صورة فوتوغرافية 8K](${dataUri})\n\n**تم الإنشاء بجودة فوتوغرافية (Flux 8K):**\n> *${promptText}*`,
            });
            sendEvent({ type: 'done', sources: [], estimatedTokens: 350 });
            return res.end();
          }
        } catch (fluxErr) {
          console.error('Flux fetch error:', fluxErr);
        }
      }

      sendEvent({
        type: 'chunk',
        text: 'حدث ضغط مؤقت على محرر الصور المجاني، حاول إرسال طلبك مرة أخرى بعد ثوانٍ.\n\n',
      });
      sendEvent({ type: 'done', sources: [], estimatedTokens: 100 });
      return res.end();
    }

    // المسار الطبيعي للمحادثة والبرمجة عبر gemini-3.5-flash-lite
    const baseInstruction =
      body.assistantDefinition?.customInstructions ||
      'أنت مساعد ذكاء اصطناعي متطور اسمك Gmini 2، قام بصنعك وتطويرك المبرمج Zeyad Mhammed Atii. أنت مبرمج محترف، وصانع ألعاب خبير، ومساعد شامل.';

    const contents = messages.map((m: any) => {
      const parts: any[] = [];
      if (m.attachments?.length) {
        for (const att of m.attachments) {
          parts.push({ inlineData: { mimeType: att.mimeType, data: att.base64Data } });
        }
      }
      if (m.content) parts.push({ text: m.content });
      return { role: m.role === 'assistant' ? 'model' : 'user', parts };
    });

    const stream = await ai.models.generateContentStream({
      model: 'gemini-3.5-flash-lite',
      contents,
      config: { systemInstruction: baseInstruction, temperature: 0.5 },
    });

    for await (const chunk of stream) {
      if (chunk.text) sendEvent({ type: 'chunk', text: chunk.text });
    }

    sendEvent({ type: 'done', sources: [], estimatedTokens: 300 });
    return res.end();
  } catch (err: any) {
    sendEvent({ type: 'error', error: err?.message || 'حدث خطأ في الخادم.' });
    return res.end();
  }
}
