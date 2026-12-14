import { GoogleGenAI } from '@google/genai';

export const config = {
  maxDuration: 60,
};

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({ apiKey });
}

function isBlueprintRequest(prompt: string): boolean {
  const p = prompt.toLowerCase();
  const blueprintKeywords = [
    'مخطط هندسي', 'رسم هندسي', 'رسمة هندسية', 'رسم هندسية', 'رسمة شقة',
    'كروكي', 'مخطط', 'تخطيط شقة', 'blueprint', 'schematic', 'floor plan'
  ];
  return blueprintKeywords.some((k) => p.includes(k));
}

function isPhotoRequest(prompt: string): boolean {
  const p = prompt.toLowerCase();
  const photoKeywords = [
    'صورة', 'صور', 'ارسم', 'تصميم', 'وريني شكل', 'تخيل شكل',
    'حمام', 'شقة', 'غرفة', 'أوضة', 'طوب', 'مواسير', 'ديكور',
    'رتب', 'ترتيب', 'شاشة', 'ثلاجة', 'فوتوغرافية', 'واقعية',
    'image', 'photo', 'draw', 'render', '8k'
  ];
  return photoKeywords.some((k) => p.includes(k));
}

async function generatePhotorealisticImage(ai: GoogleGenAI, userPrompt: string): Promise<string | null> {
  try {
    // 1. Expand user prompt into ultra-detailed photorealistic English prompt
    const promptRes = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Translate and expand this Arabic request into a hyper-realistic, real-world DSLR photograph prompt in English.
Strictly include EVERY requested detail and material:
- If red bricks ("طوب أحمر"), describe raw exposed red clay brick walls with mortar.
- If pipes ("مواسير") or toilet ("قعدة"), describe realistic plumbing pipes connected properly to a ceramic toilet.
- If painted apartment ("شقة مدهونة") or appliances ("شاشة وثلاجة"), describe a realistic modern living room/kitchen with painted walls, a mounted flat-screen TV, and a modern refrigerator arranged neatly.
- Style: Raw unedited real-world photograph, shot on Sony A7R V 24mm wide-angle lens, natural daylight, realistic textures and shadows, 8K resolution, no cartoon or 3D render look.
Output ONLY the English prompt without quotes: "${userPrompt}"`,
    });

    const engPrompt = promptRes.text?.trim() || userPrompt;

    // 2. First try Google Imagen if enabled on the key
    try {
      const imagenRes = await ai.models.generateImages({
        model: 'imagen-3.0-generate-002',
        prompt: engPrompt,
        config: { numberOfImages: 1, aspectRatio: '4:3', outputMimeType: 'image/jpeg' },
      });
      const imgBytes = imagenRes.generatedImages?.[0]?.image?.imageBytes;
      if (imgBytes) {
        return `data:image/jpeg;base64,${imgBytes}`;
      }
    } catch {
      // Fallback to free photorealistic image engine
    }

    // 3. Free high-resolution photorealistic image generation (Flux/Realism)
    const encodedPrompt = encodeURIComponent(engPrompt);
    const seed = Math.floor(Math.random() * 1000000);
    const imageUrl = `https://pollinations.ai{encodedPrompt}?width=1024&height=768&seed=${seed}&nologo=true&model=flux`;

    const imgResponse = await fetch(imageUrl);
    if (imgResponse.ok) {
      const arrayBuffer = await imgResponse.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString('base64');
      const contentType = imgResponse.headers.get('content-type') || 'image/jpeg';
      return `data:${contentType};base64,${base64}`;
    }

    return imageUrl;
  } catch {
    return null;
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

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    // Handle 2D Engineering Floor Plans (SVG)
    if (isBlueprintRequest(promptText)) {
      sendEvent({ type: 'chunk', text: 'جاري رسم المخطط الهندسي الدقيق...\n\n' });
      const svgRes = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `ارسم مخططاً هندسياً معمارياً 2D ملوناً واحترافياً (800x600) بصيغة SVG يوضح بدقة: "${promptText}".
أخرج كود <svg xmlns="http://w3.org" viewBox="0 0 800 600" width="800" height="600">...</svg> فقط بدون أي علامات markdown وبدون أي نص قبله أو بعده، واكتب المقاسات والبيانات بالعربية بخط واضح.`,
      });

      const svgMatch = (svgRes.text || '').match(/<svg[\s\S]*?<\/svg>/i);
      if (svgMatch) {
        const svgBase64 = Buffer.from(svgMatch[0], 'utf-8').toString('base64');
        const svgDataUri = `data:image/svg+xml;base64,${svgBase64}`;
        sendEvent({
          type: 'chunk',
          text: `![المخطط الهندسي](${svgDataUri})\n\n**تم رسم المخطط الهندسي بناءً على طلبك:**\n> *${promptText}*`,
        });
        sendEvent({ type: 'done', sources: [], estimatedTokens: 400 });
        return res.end();
      }
    }

    // Handle Real Photorealistic Images
    if (isPhotoRequest(promptText)) {
      sendEvent({ type: 'chunk', text: 'جاري تصوير المشهد الفوتوغرافي بدقة عالية...\n\n' });
      const photoDataUri = await generatePhotorealisticImage(ai, promptText);
      if (photoDataUri) {
        sendEvent({
          type: 'chunk',
          text: `![صورة فوتوغرافية واقعية](${photoDataUri})\n\n**تم تصميم الصورة الفوتوغرافية بناءً على طلبك:**\n> *${promptText}*`,
        });
        sendEvent({ type: 'done', sources: [], estimatedTokens: 400 });
        return res.end();
      }
    }

    // Normal Chat, Coding & Game Dev
    const baseInstruction =
      body.assistantDefinition?.customInstructions ||
      'أنت مساعد ذكاء اصطناعي متطور اسمك Gmini 2، قام بصنعك وتطويرك المبرمج زياد محمد عطية. أنت مبرمج محترف، وصانع ألعاب خبير، ومهندس معماري ومصمم ديكور محترف.';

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
    const msg = err?.message || '';
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      sendEvent({ type: 'error', error: 'انتظر دقيقة واحدة ثم أعد المحاولة.' });
    } else {
      sendEvent({ type: 'error', error: msg || 'حدث خطأ في الاتصال.' });
    }
    return res.end();
  }
}
