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
  try {
    const res = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Analyze the user's message and determine if they want to GENERATE a new image/drawing/design OR EDIT/MODIFY an attached image.
Has attached image: ${hasAttachments}
User message: "${prompt}"
Reply with ONLY "YES" if they want to create or edit a visual image, or "NO" if it is a normal text question, coding request, or conversation.`,
    });
    return res.text?.trim().toUpperCase().startsWith('YES') ?? false;
  } catch {
    return hasAttachments;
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
  const lastUserMsg = [...messages].reverse().find((m: any) => m.role === 'user');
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

    // التوجيه التلقائي لـ Nano Banana Pro لأي طلب صورة أو تعديل
    if (wantsImage) {
      sendEvent({ type: 'chunk', text: 'جاري التنفيذ عبر Nano Banana Pro...\n\n' });

      const requestParts: any[] = [];
      for (const att of attachments) {
        requestParts.push({
          inlineData: { mimeType: att.mimeType, data: att.base64Data },
        });
      }

      requestParts.push({
        text:
          attachments.length > 0
            ? `Edit and modify the provided image accurately according to this request in ultra-realistic high quality: ${promptText}`
            : `Generate an ultra-realistic, professional high-resolution image accurately depicting this request: ${promptText}`,
      });

      const imgRes = await ai.models.generateContent({
        model: 'gemini-3-pro-image-preview',
        contents: requestParts,
      });

      const parts = imgRes.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType || 'image/png';
          const imageDataUri = `data:${mime};base64,${part.inlineData.data}`;
          sendEvent({
            type: 'chunk',
            text: `![تصميم Nano Banana Pro](${imageDataUri})\n\n**تم التصميم بواسطة Nano Banana Pro:**\n> *${promptText}*`,
          });
          sendEvent({ type: 'done', sources: [], estimatedTokens: 450 });
          return res.end();
        }
      }

      sendEvent({ type: 'chunk', text: 'لم يتم إرجاع صورة من Nano Banana Pro، جاري الرد نصياً...\n\n' });
    }

    // المحادثة العادية والبرمجة عبر Gemini 3.5 Flash Lite
    const baseInstruction =
      body.assistantDefinition?.customInstructions ||
      'أنت مساعد ذكاء اصطناعي متطور اسمك Gmini 2، قام بصنعك وتطويرك المبرمج زياد محمد عطية. أنت مبرمج محترف، وصانع ألعاب خبير، ومساعد شامل في كل المجالات.';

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
        systemInstruction: baseInstruction,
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
    sendEvent({ type: 'error', error: err?.message || 'حدث خطأ أثناء الاتصال بـ Nano Banana Pro.' });
    return res.end();
  }
}
