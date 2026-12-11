import { useEffect, useState, Fragment } from 'react';
import { Check, Code2, Copy, Download, Maximize2, Play } from 'lucide-react';
import { isPreviewableHtmlBlock, sanitizeExternalUrl } from '../utils/zikoLogic';
import { CanvasPreviewModal, downloadHtmlArtifact } from './CanvasPreviewModal';

import type { UILanguageCode } from '../types/chat';

interface MarkdownRendererProps {
  content: string;
  uiLanguage?: UILanguageCode;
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
            <span>{copied ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {canPreview && showInlinePreview ? (
        <div className="bg-white">
          <iframe
            title="Live interactive canvas preview"
            srcDoc={code}
            sandbox="allow-scripts"
            className="h-[420px] w-full border-0 bg-white"
          />
        </div>
      ) : (
        <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-[#1f1f1f] dark:text-[#e3e3e3]">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
}

export function MarkdownRenderer({ content, uiLanguage = 'ar' }: MarkdownRendererProps) {
  const [modalHtmlCode, setModalHtmlCode] = useState<string | null>(null);

  const blocks: Array<
    | { type: 'code'; language: string; text: string; isClosed: boolean }
    | { type: 'text'; text: string }
  > = [];
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeBlockRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: 'text', text: content.slice(lastIndex, match.index) });
    }
    blocks.push({
      type: 'code',
      language: match[1] || '',
      text: match[2].replace(/\n$/, ''),
      isClosed: true,
    });
    lastIndex = codeBlockRegex.lastIndex;
  }

  if (lastIndex < content.length) {
    const remaining = content.slice(lastIndex);
    const openFenceMatch = /^```([a-zA-Z0-9_-]*)\n([\s\S]*)$/.exec(remaining.trimStart());
    if (openFenceMatch) {
      blocks.push({
        type: 'code',
        language: openFenceMatch[1] || '',
        text: openFenceMatch[2],
        isClosed: false,
      });
    } else {
      blocks.push({ type: 'text', text: remaining });
    }
  }

  return (
    <>
      <div className="space-y-3 text-[15px] leading-7 text-[#1f1f1f] dark:text-[#e3e3e3]">
        {blocks.map((block, blockIdx) => {
          if (block.type === 'code') {
            return (
              <CodeBlock
                key={`code-${blockIdx}`}
                language={block.language}
                code={block.text}
                isClosed={block.isClosed}
                uiLanguage={uiLanguage}
                onExpandPreview={setModalHtmlCode}
              />
            );
          }

          const lines = block.text.split('\n');
          const elements: React.ReactNode[] = [];
          let listItems: string[] = [];
          let orderedItems: string[] = [];

          const flushLists = (keyPrefix: string) => {
            if (listItems.length > 0) {
              elements.push(
                <ul key={`${keyPrefix}-ul`} className="my-2 list-disc space-y-1.5 ps-6">
                  {listItems.map((item, idx) => (
                    <li key={idx}>{renderInlineFormatting(item)}</li>
                  ))}
                </ul>,
              );
              listItems = [];
            }
            if (orderedItems.length > 0) {
              elements.push(
                <ol key={`${keyPrefix}-ol`} className="my-2 list-decimal space-y-1.5 ps-6">
                  {orderedItems.map((item, idx) => (
                    <li key={idx}>{renderInlineFormatting(item)}</li>
                  ))}
                </ol>,
              );
              orderedItems = [];
            }
          };

          lines.forEach((rawLine, lineIdx) => {
            const line = rawLine.trimEnd();
            const bulletMatch = /^\s*[-*•]\s+(.+)$/.exec(line);
            const orderedMatch = /^\s*\d+\.\s+(.+)$/.exec(line);
            const headingMatch = /^(#{1,3})\s+(.+)$/.exec(line);

            if (bulletMatch) {
              if (orderedItems.length > 0) flushLists(`b-${blockIdx}-${lineIdx}`);
              listItems.push(bulletMatch[1]);
            } else if (orderedMatch) {
              if (listItems.length > 0) flushLists(`o-${blockIdx}-${lineIdx}`);
              orderedItems.push(orderedMatch[1]);
            } else {
              flushLists(`t-${blockIdx}-${lineIdx}`);
              if (headingMatch) {
                const level = headingMatch[1].length;
                const headingClass =
                  level === 1
                    ? 'mt-4 mb-1 text-lg font-bold text-[#1f1f1f] dark:text-white'
                    : level === 2
                      ? 'mt-3.5 mb-1 text-base font-bold text-[#1f1f1f] dark:text-white'
                      : 'mt-3 mb-0.5 text-[15px] font-semibold text-[#1f1f1f] dark:text-white';
                elements.push(
                  <h3 key={`h-${blockIdx}-${lineIdx}`} className={headingClass}>
                    {renderInlineFormatting(headingMatch[2])}
                  </h3>,
                );
              } else if (line.trim().length > 0) {
                elements.push(
                  <p key={`p-${blockIdx}-${lineIdx}`} className="leading-7">
                    {renderInlineFormatting(line)}
                  </p>,
                );
              }
            }
          });

          flushLists(`end-${blockIdx}`);

          return <Fragment key={`txt-${blockIdx}`}>{elements}</Fragment>;
        })}
      </div>

      <CanvasPreviewModal
        code={modalHtmlCode}
        uiLanguage={uiLanguage}
        onClose={() => setModalHtmlCode(null)}
      />
    </>
  );
}
