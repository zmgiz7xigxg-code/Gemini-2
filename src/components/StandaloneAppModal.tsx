import { useState } from 'react';
import { Check, Copy, ExternalLink, Smartphone, Store, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { UILanguageCode } from '../types/chat';

interface StandaloneAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: UILanguageCode;
}

export function StandaloneAppModal({ isOpen, onClose, language }: StandaloneAppModalProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copiedCmd, setCopiedCmd] = useState(false);

  if (!isOpen) return null;

  const isAr = language === 'ar';
  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-published-app-url';
  const bubblewrapCommand = `npx @bubblewrap/cli init --manifest ${currentOrigin}/manifest.webmanifest`;

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(bubblewrapCommand);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="standalone-modal-title"
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#e0e3e7] bg-white p-6 shadow-2xl dark:border-[#333537] dark:bg-[#1e1f20]"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d3e3fd] text-[#041e49] dark:bg-[#283347] dark:text-[#d3e3fd]">
              <Smartphone className="h-5 w-5" />
            </div>
            <h2
              id="standalone-modal-title"
              className="text-lg font-bold text-[#1f1f1f] dark:text-white"
            >
              {isAr
                ? 'تشغيل Gmini 2 كتطبيق مستقل + متجر بلاي'
                : 'Standalone App & Google Play Guide'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق نافذة التطبيق المستقل' : 'Close standalone app modal'}
            className="rounded-lg p-1.5 text-[#5f6368] hover:bg-[#f0f4f9] dark:text-[#9aa0a6] dark:hover:bg-[#2d2f31]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 text-sm leading-6 text-[#444746] dark:text-[#c4c7c5]">
          <section className="rounded-2xl border border-[#d3e3fd] bg-[#f4f8fe] p-4 dark:border-[#2d3b55] dark:bg-[#172130]">
            <h3 className="font-bold text-[#1f1f1f] dark:text-white">
              {isAr
                ? '1. التخلص من شاشة المحرر وفتحه كتطبيق لوحده'
                : '1. Open Without the Editor (Standalone URL)'}
            </h3>
            <p className="mt-1 text-xs leading-5">
              {isAr
                ? 'لفتح التطبيق مباشرة بدون الدخول على شاشة الكود والتعديل في AI Studio: اضغط زر Publish (نشر) أعلى الصفحة في AI Studio أو من زر النشر في المحادثة، ثم افتح الرابط المنشور (Shared App URL). هذا الرابط يفتح Gmini 2 كتطبيق مستقل تماماً.'
                : 'To launch Gmini 2 directly without the AI Studio code editor, click Publish in AI Studio and open the Shared App URL. That link opens the standalone app directly.'}
            </p>
          </section>

          <section className="rounded-2xl border border-[#e0e3e7] bg-[#f8fafd] p-4 dark:border-[#2d2f31] dark:bg-[#131314]">
            <h3 className="font-bold text-[#1f1f1f] dark:text-white">
              {isAr
                ? '2. تثبيته على موبايلك أو الكمبيوتر فوراً (تطبيق مستقل)'
                : '2. Install Directly on Android / iOS / Desktop'}
            </h3>

            {isInstalled ? (
              <p className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {isAr
                  ? 'التطبيق يعمل الآن في الوضع المستقل المثبت (Standalone).'
                  : 'Running in installed Standalone mode.'}
              </p>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={() => {
                  void install();
                }}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1a73e8] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#041e49]"
              >
                {isAr ? 'تثبيت Gmini 2 على الجهاز الآن' : 'Install Gmini 2 Now'}
              </button>
            ) : isIOS ? (
              <p className="mt-1.5 text-xs leading-5">
                {isAr
                  ? 'على آيفون وآيباد (Safari): اضغط زر المشاركة (Share) بالأسفل ثم اختر "إضافة إلى الشاشة الرئيسية" (Add to Home Screen).'
                  : 'On iPhone / iPad (Safari): Tap Share, then tap Add to Home Screen.'}
              </p>
            ) : (
              <p className="mt-1.5 text-xs leading-5">
                {isAr
                  ? 'افتح الرابط المنشور للتطبيق في Chrome على أندرويد أو الكمبيوتر، ثم اضغط القائمة (⋮) واختر "تثبيت التطبيق" (Install app) ليظهر بأيقونة مستقلة مثل تطبيقات المتجر.'
                  : 'Open the published standalone URL in Chrome, open the browser menu (⋮), and choose "Install app" to run it fullscreen from your home screen.'}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-[#e0e3e7] bg-[#f8fafd] p-4 dark:border-[#2d2f31] dark:bg-[#131314]">
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
              <h3 className="font-bold text-[#1f1f1f] dark:text-white">
                {isAr
                  ? '3. تحويله إلى تطبيق أندرويد لمتجر Google Play (.aab / .apk)'
                  : '3. Package for Google Play Store (.aab / .apk)'}
              </h3>
            </div>
            <p className="mt-1.5 text-xs leading-5">
              {isAr
                ? 'التطبيق جاهز تقنياً بملف Manifest كامل وأيقونات متجر أندرويد وخدمة العمل المستقل (PWA). لرفعه على Google Play ستحتاج أولاً إلى نشره للحصول على الرابط العام، ثم تحويله لحزمة أندرويد عبر:'
                : 'This app already ships a complete Web App Manifest, maskable icons, and assetlinks endpoint. After publishing your standalone URL, package it into a signed Android App Bundle (.aab) via:'}
            </p>
            <ol className="mt-2 list-decimal space-y-1 ps-5 text-xs leading-5">
              <li>
                {isAr ? 'انسخ رابط التطبيق المنشور بعد الضغط على Publish.' : 'Copy your published Shared App URL.'}
              </li>
              <li>
                {isAr
                  ? 'ادخل على موقع PWABuilder.com وضع الرابط لتحميل ملفات حزمة أندرويد (.aab / .apk) مباشرة.'
                  : 'Paste the URL into PWABuilder.com to generate the Google Play Store (.aab) package.'}
              </li>
              <li>
                {isAr
                  ? 'أو استخدم أداة Google Bubblewrap من سطر الأوامر:'
                  : 'Or run Google Bubblewrap CLI:'}
              </li>
            </ol>

            <div
              dir="ltr"
              className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#dfe3ea] bg-white px-3 py-2 font-mono text-[11px] text-[#1f1f1f] dark:border-[#333537] dark:bg-[#1e1f20] dark:text-[#e3e3e3]"
            >
              <code className="truncate">{bubblewrapCommand}</code>
              <button
                type="button"
                onClick={handleCopyCommand}
                aria-label={isAr ? 'نسخ أمر التغليف' : 'Copy Bubblewrap command'}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#f0f4f9] px-2 py-1 text-[11px] font-semibold text-[#1f1f1f] hover:bg-[#e1e6ed] dark:bg-[#282a2c] dark:text-white"
              >
                {copiedCmd ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                <span>{copiedCmd ? (isAr ? 'نُسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <a
                href="https://www.pwabuilder.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1a73e8] hover:underline dark:text-[#8ab4f8]"
              >
                <span>PWABuilder.com</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
