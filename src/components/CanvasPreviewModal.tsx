import { useState } from 'react';
import { Download, RotateCw, X } from 'lucide-react';
import type { UILanguageCode } from '../types/chat';

interface CanvasPreviewModalProps {
  code: string | null;
  title?: string;
  uiLanguage?: UILanguageCode;
  onClose: () => void;
}

export function downloadHtmlArtifact(code: string, filename = 'gmini-2-design.html') {
  const blob = new Blob([code], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function CanvasPreviewModal({
  code,
  title,
  uiLanguage = 'ar',
  onClose,
}: CanvasPreviewModalProps) {
  const [reloadNonce, setReloadNonce] = useState(0);

  if (!code) return null;

  const isAr = uiLanguage === 'ar';
  const resolvedTitle = title ?? (isAr ? 'المعاينة التفاعلية — Gmini 2' : 'Interactive Canvas — Gmini 2');

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/60 p-2 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="canvas-preview-title"
        className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[#dfe3ea] bg-white shadow-2xl dark:border-[#333537] dark:bg-[#1e1f20]"
      >
        <div className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-[#e0e3e7] px-4 dark:border-[#333537]">
          <h2
            id="canvas-preview-title"
            className="truncate text-sm font-bold text-[#1f1f1f] dark:text-[#e3e3e3]"
          >
            {resolvedTitle}
          </h2>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-xs font-semibold text-[#1f1f1f] transition-colors hover:bg-[#f0f4f9] whitespace-nowrap dark:border-[#3c4043] dark:text-[#e3e3e3] dark:hover:bg-[#2d2f31]"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>{isAr ? 'إعادة التشغيل' : 'Restart'}</span>
            </button>

            <button
              type="button"
              onClick={() => downloadHtmlArtifact(code)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a73e8] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1557b0] whitespace-nowrap dark:bg-[#8ab4f8] dark:text-[#041e49]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isAr ? 'تحميل HTML' : 'Download HTML'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق المعاينة التفاعلية' : 'Close interactive preview'}
              className="rounded-lg p-1.5 text-[#5f6368] hover:bg-[#f0f4f9] dark:text-[#9aa0a6] dark:hover:bg-[#2d2f31]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 bg-white">
          <iframe
            key={reloadNonce}
            title="Interactive Canvas Preview"
            srcDoc={code}
            sandbox="allow-scripts"
            className="h-full w-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );
}
