import { useEffect, useState, Fragment } from 'react';
import { Check, Code2, Copy, Download, Maximize2, Play, X } from 'lucide-react';
import { isPreviewableHtmlBlock, sanitizeExternalUrl } from '../utils/zikoLogic';
import { CanvasPreviewModal, downloadHtmlArtifact } from './CanvasPreviewModal';

import type { UILanguageCode } from '../types/chat';

interface MarkdownRendererProps {
  content: string;
  uiLanguage?: UILanguageCode;
}

function GeneratedImageCard({
  src,
  alt,
  uiLanguage = 'ar',
}: {
  src: string;
  alt: string;
  uiLanguage?: UILanguageCode;
}) {
  const isAr = uiLanguage === 'ar';
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);

  const handleDownload = async () => {
    try {
      const response = await fetch(src);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `Gmini2-Photo-${Date.now()}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(src, '_blank', 'noopener,noreferrer');
    }
  };

  if (hasError) {
    return (
      <div className="my-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
        {isAr
          ? 'تعذر تحميل الصورة بسبب ضغط الشبكة، أعد إرسال الطلب مرة أخرى.'
          : 'Failed to load image, please try again.'}
      </div>
    );
  }

  return (
    <>
      <div className="group relative my-2 inline-block max-w-full overflow-hidden rounded-2xl border border-[#e0e3e7] bg-[#f8fafd] shadow-sm dark:border-[#333537] dark:bg-[#1e1f20]">
        {!isLoaded && (
          <div className="flex h-64 w-72 animate-pulse items-center justify-center bg-[#eef2f6] text-xs font-medium text-[#5f6368] dark:bg-[#282a2c] dark:text-[#9aa0a6]">
            {isAr ? 'جاري رسم الصورة 8K...' : 'Generating 8K image...'}
          </div>
        )}

        <img
          src={src}
          alt={alt || 'Gmini 2 Photo'}
          onLoad={() => setIsLoaded(true)}
          onError={() => setHasError(true)}
          onClick={() => setIsZoomed(true)}
          className={`max-h-[420px] w-auto cursor-zoom-in rounded-2xl object-contain transition-opacity duration-300 ${
            isLoaded ? 'opacity-100' : 'h-0 w-0 opacity-0'
          }`}
        />

        {isLoaded && (
          <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1.5 text-white backdrop-blur-md">
            <button
              type="button"
              onClick={() => setIsZoomed(true)}
              className="inline-flex items-center gap-1 text-xs font-medium hover:text-blue-300"
              title={isAr ? 'تكبير الصورة' : 'Zoom image'}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <span className="text-white/30">|</span>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1 text-xs font-medium hover:text-emerald-300"
              title={isAr ? 'تحميل الصورة' : 'Download image'}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isAr ? 'حفظ' : 'Save'}</span>
            </button>
          </div>
        )}
      </div>

      {isZoomed && (
        <div
          onClick={() => setIsZoomed(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setIsZoomed(false)}
            className="absolute top-4 right-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={src}
            alt={alt || 'Gmini 2 Photo'}
            className="max-h-[90vh] max-w-[95vw] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`b-${keyCounter++}`} className="font-semibold text-[#1f1f1f] dark:text-white">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`c-${keyCounter++}`}
          dir="ltr"
          className="mx-0.5 rounded bg-[#e8eef6] px-1.5 py-0.5 font-mono text-[13px] text-[#1a498f] dark:bg-[#2a2b2d] dark:text-[#a8c7fa]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const label = linkMatch[1];
        const safeUrl = sanitizeExternalUrl(linkMatch[2]);
        if (safeUrl) {
          nodes.push(
            <a
              key={`a-${keyCounter++}`}
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1a73e8] underline underline-offset-4 hover:text-[#1557b0] dark:text-[#8ab4f8] dark:hover:text-[#aecbfa]"
            >
              {label}
            </a>,
          );
        } else {
          nodes.push(label);
        }
      } else {
        nodes.push(token);
      }
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function CodeBlock({
  language,
  code,
  isClosed,
  uiLanguage = 'ar',
  onExpandPreview,
}: {
  language: string;
  code: string;
  isClosed: boolean;
  uiLanguage?: UILanguageCode;
  onExpandPreview: (htmlCode: string) => void;
}) {
  const isAr = uiLanguage === 'ar';
  const [copied, setCopied] = useState(false);
  const canPreview = isClosed && isPreviewableHtmlBlock(language, code);
  const [showInlinePreview, setShowInlinePreview] = useState(canPreview);

  useEffect(() => {
    if (canPreview) {
      setShowInlinePreview(true);
    }
  }, [canPreview]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard might be blocked in restricted frames
    }
  };

  return (
    <div
      dir="ltr"
      className="my-3 overflow-hidden rounded-xl border border-[#e0e3e7] bg-[#f8fafd] dark:border-[#333537] dark:bg-[#1e1f20]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e0e3e7] px-4 py-2 text-xs text-[#5f6368] dark:border-[#333537] dark:text-[#9aa0a6]">
        <span className="font-mono">{language || 'code'}</span>

        <div dir={isAr ? 'rtl' : 'ltr'} className="flex flex-wrap items-center gap-1.5">
          {canPreview && (
            <>
              <button
                type="button"
                onClick={() => setShowInlinePreview((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#d3e3fd] px-2.5 py-1 text-xs font-semibold text-[#041e49] transition-colors hover:bg-[#c2d7fa] dark:bg-[#283347] dark:text-[#d3e3fd]"
              >
                {showInlinePreview ? (
                  <>
                    <Code2 className="h-3.5 w-3.5" />
                    <span>{isAr ? 'عرض الكود' : 'Code'}</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>{isAr ? 'تشغيل المعاينة' : 'Play / Preview'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onExpandPreview(code)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#444746] transition-colors hover:bg-[#e8eef6] dark:text-[#c4c7c5] dark:hover:bg-[#2d2f31]"
                aria-label={isAr ? 'فتح المعاينة بملء الشاشة' : 'Fullscreen preview'}
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>{isAr ? 'ملء الشاشة' : 'Fullscreen'}</span>
              </button>

              <button
                type="button"
                onClick={() => downloadHtmlArtifact(code)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#444746] transition-colors hover:bg-[#e8eef6] dark:text-[#c4c7c5] dark:hover:bg-[#2d2f31]"
                aria-label={isAr ? 'تحميل التصميم كملف HTML' : 'Download HTML file'}
              >
                <Download className="h-3.5 w-3.5" />
                <span>HTML</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[#444746] transition-colors hover:bg-[#e8eef6] dark:text-[#c4c7c5] dark:hover:bg-[#2d2f31]"
            aria-label={isAr ? 'نسخ الكود البرمجي' : 'Copy code'}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[#444746] transition..."
        aria-label={isAr ? 'نسخ الكود البرمجي' : 'Copy code'}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
        <span>{isAr ? 'نسخ' : 'Copy'}</span>
      </button>
            
