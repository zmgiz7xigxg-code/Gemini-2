export function sanitizeExternalUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function deriveConversationTitle(firstPrompt: string): string {
  const cleaned = firstPrompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'محادثة جديدة';
  return cleaned.length > 42 ? `${cleaned.slice(0, 42)}…` : cleaned;
}

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
]);

export function normalizeAudioMimeType(rawMime: string): string {
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME_TYPES.has(base)) {
    return base;
  }
  return 'audio/webm';
}

export function formatRecordingDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function isPreviewableHtmlBlock(language: string, code: string): boolean {
  const lang = language.trim().toLowerCase();
  const trimmed = code.trim();
  if (!trimmed) return false;
  if (lang === 'html' || lang === 'htm' || lang === 'svg') {
    return trimmed.includes('<') && trimmed.includes('>');
  }
  const lower = trimmed.toLowerCase();
  return (
    lower.includes('<!doctype html') ||
    (lower.includes('<html') && lower.includes('</html>')) ||
    (lower.includes('<svg') && lower.includes('</svg>'))
  );
}

export interface StreamEventPayload {
  type: 'chunk' | 'done' | 'error';
  text?: string;
  sources?: Array<{ title: string; url: string }>;
  estimatedTokens?: number;
  error?: string;
}

export function parseSseDataLine(line: string): StreamEventPayload | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) return null;
  const rawJson = trimmed.slice(5).trim();
  if (!rawJson || rawJson === '[DONE]') return null;
  try {
    const parsed = JSON.parse(rawJson) as Partial<StreamEventPayload>;
    if (parsed.type === 'chunk' || parsed.type === 'done' || parsed.type === 'error') {
      return parsed as StreamEventPayload;
    }
    return null;
  } catch {
    return null;
  }
}
