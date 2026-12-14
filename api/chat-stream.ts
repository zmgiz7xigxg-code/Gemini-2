import { GoogleGenAI } from '@google/genai';

export const config = {
  maxDuration: 60,
};

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({ apiKey });
}

function wantsVisualOrImage(prompt: string): boolean {
  const p = prompt.toLowerCase();
  const keywords = [
    'صورة', 'صور', 'ارسم', 'رسم', 'رسمة', 'مخطط', 'كروكي', 'تصميم',
    'حمام', 'شقة', 'غرفة', 'طوب', 'مواسير', 'ديكور', 'رتب', 'شاشة', 'ثلاجة',
    'image', 'draw', 'photo', 'blueprint', 'design', 'render'
  ];
  return keywords.some((k) => p.includes(k));
}

async function tryGenerateRealImage(ai: GoogleGenAI, userPrompt: string): Promise<{ base64: string; mimeType: string } | null> {
  try {
    const promptRes = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Translate this Arabic request into a detailed, realistic English architectural/interior photograph prompt. Match exact materials (red clay bricks, green PPR pipes, toilet placement, painted walls, appliances, etc.). Shot on DSLR 24mm lens, realistic lighting, 8K. Output ONLY the English prompt: "${userPrompt}"`,
    });
    const engPrompt = promptRes.text?.trim() || userPrompt;

    const imagenRes = await ai.models.generateImages({
      model: 'imagen-3.0-generate-002',
      prompt: engPrompt,
      config: { numberOfImages: 1, aspectRatio: '4:3', outputMimeType: 'image/jpeg' },
    });
    const imgBytes = imagenRes.generatedImages?.[0]?.image?.imageBytes;
    if (imgBytes) return { base64: imgBytes, mimeType: 'image/jpeg' };
  } catch {
    // Fallback to SVG visual if Imagen is restricted on free tier
  }
  return null;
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
  const lastUserMsg = [...messages].reverse().find((m: any) => m.role === 'user');
  const promptText = lastUserMsg?.content ?? '';

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const isVisual = wantsVisualOrImage(promptText);

    if (isVisual) {
      const realImage = await tryGenerateRealImage(ai, promptText);
      if (realImage) {
        const dataUri = `data:${realImage.mimeType};base64,${realImage.base64}`;
        sendEvent({
          type: 'chunk',
          text: `![التصميم المطلوب](${dataUri})\n\n**تم تنفيذ التصميم بناءً على طلبك:**\n> *${promptText}*`,
        });
        sendEvent({ type: 'done', sources: [], estimatedTokens: 400 });
        return res.end();
      }
    }

    const baseInstruction =
      body.assistantDefinition?.customInstructions ||
      'أنت مساعد ذكاء اصطناعي متطور اسمك Gmini 2، قام بصنعك وتطويرك المبرمج زياد محمد عطية. أنت مبرمج محترف، وصانع ألعاب خبير، ومهندس معماري ومصمم ديكور محترف.';

    const visualRule = isVisual
      ? '\n\n[تعليمات مهمة جداً]: لا تقل أبداً "أنا مساعد نصي لا أستطيع الرسم". بدلاً من ذلك، ارسم للمستخدم فوراً تصميماً توضيحياً هندسياً ملوناً وعالي الدقة باستخدام كود SVG متكامل ومفصل (يظهر فيه الطوب الأحمر، المواسير، القعدة، الغرف، أو الأجهزة بوضوح وتفاصيل دقيقة) مع شرح هندسي مبسط تحته.'
      : '';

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
      config: {
        systemInstruction: baseInstruction + visualRule,
        temperature: 0.5,
      },
    });

    for await (const chunk of stream) {
      if (chunk.text) {
        sendEvent({ type: 'chunk', text: chunk.text });
      }
    }

    sendEvent({ type: 'done', sources: [], estimatedTokens: 300 });
    return res.end();
  } catch (err: any) {
    const msg = err?.message || '';
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      sendEvent({ type: 'error', error: 'انتظر دقيقة واحدة ثم أعد المحاولة.' });
    } else {
      sendEvent({ type: 'error', error: msg || 'حدث خطأ في الاتصال.' });
    }
    return res.end();
  }
}
