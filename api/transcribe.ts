export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is missing on Vercel' });
    }

    // قراءة البيانات المرسلة من المايك
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    const rawBuffer = Buffer.concat(chunks);
    const contentType = req.headers['content-type'] || '';

    let audioBase64 = '';
    let mimeType = 'audio/webm';

    if (contentType.includes('application/json')) {
      const body = JSON.parse(rawBuffer.toString('utf-8'));
      audioBase64 = (body.audio || body.file || '').replace(/^data:audio\/\w+;base64,/, '');
      if (body.mimeType) mimeType = body.mimeType;
    } else if (contentType.includes('multipart/form-data')) {
      // استخراج ملف الصوت من FormData بدون الحاجة لمكتبات خارجية
      const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
      const boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : '';
      const rawText = rawBuffer.toString('latin1');
      const parts = rawText.split(`--${boundary}`);

      for (const part of parts) {
        if (part.includes('filename=')) {
          const typeMatch = part.match(/Content-Type:\s*([^\r\n]+)/i);
          if (typeMatch) mimeType = typeMatch[1].trim();

          const headerEnd = part.indexOf('\r\n\r\n');
          if (headerEnd !== -1) {
            const binaryData = part.slice(headerEnd + 4, part.lastIndexOf('\r\n'));
            audioBase64 = Buffer.from(binaryData, 'latin1').toString('base64');
            break;
          }
        }
      }
    } else {
      audioBase64 = rawBuffer.toString('base64');
      if (contentType.startsWith('audio/')) mimeType = contentType;
    }

    if (!audioBase64) {
      return res.status(400).json({ error: 'لم يتم استلام أي ملف صوتي' });
    }

    // إرسال الصوت إلى Gemini 2.5 Flash لتفريغه إلى نص
    const geminiResponse = await fetch(
      `https://googleapis.com{apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: 'قم بتفريغ هذا التسجيل الصوتي إلى نص مكتوب بدقة وبنفس اللغة المنطوقة فقط بدون أي مقدمات أو إضافات.',
                },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: audioBase64,
                  },
                },
              ],
            },
          ],
        }),
      }
    );

    const data = await geminiResponse.json();

    if (!geminiResponse.ok) {
      return res.status(geminiResponse.status).json({
        error: data.error?.message || 'فشل الاتصال بخدمة الصوت من Gemini',
      });
    }

    const transcript =
      data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';

    // إرجاع النص بأكثر من صيغة ليتوافق مع كود الواجهة أياً كان اسم المتغير
    return res.status(200).json({
      text: transcript,
      transcript: transcript,
    });
  } catch (error: any) {
    return res.status(500).json({
      error: error.message || 'حدث خطأ أثناء معالجة الصوت',
    });
  }
                    }
