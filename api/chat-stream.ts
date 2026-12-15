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
    const editKeywords =
      /(عدل|تعديل|خلي|غير|حول|لون|امسح|ضيف|فلتر|جودة|اعمل|ديكور|edit|change|make|color|remove|add)/i;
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

async function buildCleanPhotoPrompt(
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
        text: `Look closely at the attached photo. Describe the main subject, people, clothing, and setting in English, then apply this exact edit requested by the user: "${userPrompt}". Combine everything into a concise, realistic 8K DSLR photography prompt (max 30 words, English letters and spaces ONLY, no punctuation).`,
      });
    } else {
      parts.push({
        text: `Translate and expand this request into a concise English DSLR photography prompt (max 25 words, English letters and spaces ONLY, no punctuation, 8K realistic photo): "${userPrompt}"`,
      });
    }

    const res = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: parts,
    });

    const cleaned = (res.text || userPrompt)
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    return cleaned || 'ultra realistic 8k professional photograph';
  } catch {
    return 'ultra realistic 8k professional photograph';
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
      const cleanPrompt = await buildCleanPhotoPrompt(ai, promptText, attachments);
      const urlSafePrompt = cleanPrompt.split(' ').join('%20');
      const seed = Math.floor(Math.random() * 1000000);

      const host = ['https:/', 'image.pollinations.ai', 'prompt'].join('/');
      const finalImageUrl = `${host}/${urlSafePrompt}?model=flux&width=1024&height=1024&seed=${seed}&nologo=true`;

      // إرسال الصورة فقط بدون أي نصوص أو وصف تحتها
      sendEvent({
        type: 'chunk',
        text: `!(${finalImageUrl})`,
      });
      sendEvent({ type: 'done', sources: [], estimatedTokens: 400 });
      return res.end();
    }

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
      text: `تعذر إتمام الطلب حالياً (${err?.message || 'خطأ اتصال'}). جرب مرة أخرى.`,
    });
    sendEvent({ type: 'done', sources: [], estimatedTokens: 100 });
    return res.end();
  }
}
