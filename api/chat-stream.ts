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
  if (hasAttachments) {
    const editKeywords = /(عدل|تعديل|خلي|غير|حول|لون|امسح|ضيف|فلتر|جودة|edit|change|make|color|remove|add)/i;
    if (editKeywords.test(prompt)) return true;
  }

  const imageKeywords =
    /(صورة|صور|صوره|ارسم|رسم|صمم|تصميم|توليد|جيب لي|هات لي|وريني|generate|create|draw|photo|image|picture)/i;
  if (imageKeywords.test(prompt)) {
    return true;
  }

  try {
    const res = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Does the user want to CREATE a new image OR EDIT an attached image? Has attachment: ${hasAttachments}. Message: "${prompt}". Reply ONLY "YES" or "NO".`,
    });
    return res.text?.trim().toUpperCase().startsWith('YES') ?? false;
  } catch {
    return hasAttachments;
  }
}

async function buildPhotoPrompt(
  ai: GoogleGenAI,
  userPrompt: string,
  attachments: any[]
): Promise<string> {
  try {
    const parts: any[] = [];
    for (const att of attachments) {
      parts.push({
        inlineData: { mimeType: att.mimeType, data: att.base64Data },
      });
    }

    if (attachments.length > 0) {
      parts.push({
        text: `Look closely at the attached photo. Describe every detail of the people, poses, clothing, objects, and setting in English, then apply this exact edit requested by the user: "${userPrompt}". Combine everything into a single realistic 8K DSLR photography prompt (max 45 words). Return ONLY the English prompt without quotes.`,
      });
    } else {
      parts.push({
        text: `Translate and expand this request into a realistic English DSLR photography prompt (max 30 words, specify exact model, angle, natural daylight, 8K textures). Return ONLY the English prompt without quotes: "${userPrompt}"`,
      });
    }

    const res = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: parts,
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
      sendEvent({
        type: 'chunk',
        text:
          attachments.length > 0
            ? 'جاري تحليل وتعديل صورتك عبر محرر Gmini 2 الفوتوغرافي...\n\n'
            : 'جاري تجهيز الصورة الفوتوغرافية 8K...\n\n',
      });

      const proPrompt = await buildPhotoPrompt(ai, promptText, attachments);
      const encodedPrompt = encodeURIComponent(proPrompt);
      const seed = Math.floor(Math.random() * 1000000);

      // بناء الرابط بطريقة تمنع أي تقطيع
      const baseHost = 'https://' + 'image.pollinations.ai' + '/prompt/';
      const fetchUrl = `${baseHost}${encodedPrompt}?model=flux&width=1024&height=1024&seed=${seed}&nologo=true`;

      const imgFetch = await fetch(fetchUrl);
      if (imgFetch.ok) {
        const arrayBuffer = await imgFetch.arrayBuffer();
        const base64Img = Buffer.from(arrayBuffer).toString('base64');
        const mimeType = imgFetch.headers.get('content-type') || 'image/jpeg';
        const dataUri = `data:${mimeType};base64,${base64Img}`;

        sendEvent({
          type: 'chunk',
          text: `![صورة فوتوغرافية 8K](${dataUri})\n\n**تم التنفيذ عبر محرر Gmini 2 الفوتوغرافي:**\n> *${promptText}*`,
        });
        sendEvent({ type: 'done', sources: [], estimatedTokens: 400 });
        return res.end();
      } else {
        throw new Error(`فشل جلب الصورة من المحرك (${imgFetch.status})`);
      }
    }

    // المسار الطبيعي للمحادثة والبرمجة عبر gemini-3.5-flash-lite
    const baseInstruction =
      body.assistantDefinition?.customInstructions ||
      'أنت مساعد ذكاء اصطناعي متطور اسمك Gmini 2، قام بصنعك وتطويرك المبرمج زياد محمد عطية. أنت مبرمج محترف، وصانع ألعاب خبير، ومساعد شامل.';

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
    sendEvent({
      type: 'chunk',
      text: `تعذر إتمام الصورة حالياً (${err?.message || 'خطأ اتصال'}). جرب مرة أخرى.`,
    });
    sendEvent({ type: 'done', sources: [], estimatedTokens: 100 });
    return res.end();
  }
}
