import { GoogleGenAI } from '@google/genai';

export const config = {
  maxDuration: 60,
};

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({ apiKey });
}

function detectIntent(prompt: string): 'blueprint' | 'photorealistic_image' | 'chat' {
  const p = prompt.toLowerCase();
  const blueprintKeywords = [
    'مخطط هندسي', 'رسم هندسي', 'كروكي', 'مخطط', 'توزيع مواسير',
    'رسم تخطيطي', 'خريطة توزيع', 'blueprint', 'schematic', 'diagram', 'floor plan'
  ];
  if (blueprintKeywords.some((k) => p.includes(k))) return 'blueprint';

  const imageKeywords = [
    'ارسم', 'صمم صورة', 'اعمل صورة', 'اعمل لي صورة', 'صور لي', 'صورة',
    'وريني شكل', 'تخيل شكل', 'طوب', 'أسمنت', 'فوتوغرافية', 'واقعية',
    'generate image', 'draw', 'create image', 'photo of', 'render', '8k'
  ];
  if (imageKeywords.some((k) => p.includes(k))) return 'photorealistic_image';

  return 'chat';
}

async function enhancePromptFor8K(ai: GoogleGenAI, userPrompt: string): Promise<string> {
  try {
    const res = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Translate and expand the user's Arabic/Egyptian or English request into an ultra-detailed, hyper-realistic English 8K photography prompt. Strictly match EVERY material requested (red bricks, white blocks, cement, mud/adobe, green PPR pipes, toilet placement, etc.) without substituting anything. Specify shot on Sony A7R V, raw unedited real-world photography, natural lighting, lifelike textures, zero cartoon/CGI look. Output ONLY the final English prompt.
User Request: "${userPrompt}"`,
    });
    return res.text?.trim() || userPrompt;
  } catch {
    return `${userPrompt}, ultra-realistic 8K photograph, exact requested materials, DSLR camera, natural lighting`;
  }
}

async function generateReal8KImage(ai: GoogleGenAI, enhancedPrompt: string) {
  const imageModels = ['imagen-3.0-generate-002', 'imagen-4.0-generate-001'];
  for (const model of imageModels) {
    try {
      const imagenRes = await ai.models.generateImages({
        model,
        prompt: enhancedPrompt,
        config: { numberOfImages: 1, aspectRatio: '4:3', outputMimeType: 'image/jpeg' },
      });
      const imgBytes = imagenRes.generatedImages?.[0]?.image?.imageBytes;
      if (imgBytes) return { base64: imgBytes, mimeType: 'image/jpeg' };
    } catch {
      // try next model
    }
  }

  const multimodalImageModels = ['gemini-3-pro-image-preview', 'gemini-2.5-flash-image'];
  for (const model of multimodalImageModels) {
    try {
      const geminiImgRes = await ai.models.generateContent({
        model,
        contents: enhancedPrompt,
      });
      const parts = geminiImgRes.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        if (part.inlineData?.data) {
          return { base64: part.inlineData.data, mimeType: part.inlineData.mimeType || 'image/png' };
        }
      }
    } catch {
      // try next model
    }
  }
  return null;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ai = getAiClient();
  if (!ai) {
    return res.status(500).json({ error: 'مفتاح GEMINI_API_KEY غير مضبوط في إعدادات Vercel.' });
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
    const intent = detectIntent(promptText);

    if (intent === 'photorealistic_image') {
      sendEvent({ type: 'chunk', text: 'جاري تصوير المشهد بدقة 8K واقعية...\n\n' });
      const enhancedPrompt = await enhancePromptFor8K(ai, promptText);
      const imageResult = await generateReal8KImage(ai, enhancedPrompt);

      if (imageResult) {
        const dataUri = `data:${imageResult.mimeType};base64,${imageResult.base64}`;
        sendEvent({
          type: 'chunk',
          text: `![صورة واقعية 8K](${dataUri})\n\n**تم التصميم بدقة 8K الواقعية** بناءً على طلبك:\n> *${promptText}*`,
        });
        sendEvent({ type: 'done', sources: [], estimatedTokens: 450 });
        return res.end();
      }
    }

    const baseSystemInstruction =
      body.assistantDefinition?.customInstructions ||
      'أنت مساعد ذكاء اصطناعي متطور اسمك Gmini 2، قام بصنعك وتطويرك المبرمج Zeyad Mohammed Atii. أنت أيضاً مبرمج محترف وصانع ألعاب خبير، تكتب أكواداً نظيفة وكاملة وتشرحها بوضوح.';

    const engineeringInstruction =
      intent === 'blueprint'
        ? '\n\n[وضع المخططات الهندسية]: ارسم مخططاً هندسياً دقيقاً ومفصلاً بالمقاسات والرموز باستخدام كود SVG احترافي.'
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

    const modelName = 'gemini-3.5-flash-lite';
    const genConfig: any = {
      systemInstruction: baseSystemInstruction + engineeringInstruction,
      temperature: 0.4,
    };

    if (body.useSearch && intent === 'chat') {
      genConfig.tools = [{ googleSearch: {} }];
    }

    const stream = await ai.models.generateContentStream({
      model: modelName,
      contents,
      config: genConfig,
    });

    const sources: Array<{ title: string; url: string }> = [];
    for await (const chunk of stream) {
      if (chunk.text) sendEvent({ type: 'chunk', text: chunk.text });
      const chunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      for (const c of chunks) {
        if (c.web?.uri && c.web?.title && !sources.some((s) => s.url === c.web!.uri)) {
          sources.push({ title: c.web.title, url: c.web.uri });
        }
      }
    }

    sendEvent({ type: 'done', sources, estimatedTokens: 350 });
    return res.end();
  } catch (err: any) {
    const errorMsg = err?.message || '';
    if (errorMsg.includes('429') || errorMsg.includes('RESOURCE_EXHAUSTED')) {
      sendEvent({ type: 'error', error: 'تم الوصول للحد الأقصى للطلبات مؤقتاً، يرجى الانتظار دقيقة والمحاولة مرة أخرى.' });
    } else {
      sendEvent({ type: 'error', error: errorMsg || 'حدث خطأ في الخادم.' });
    }
    return res.end();
  }
                }
