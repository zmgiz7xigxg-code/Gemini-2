import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  Loader2,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { GalleryPhoto, UILanguageCode } from '../types/chat';
import {
  buildCssFilterString,
  computeTargetDimensions,
  DEFAULT_EDIT_ADJUSTMENTS,
  FILTER_PRESETS,
  getResolutionBadge,
  loadImageElement,
  parseAiEditSuggestion,
  renderEditedImage,
  type CropAspect,
  type ImageEditAdjustments,
  type ResolutionTier,
} from '../utils/imageEditor8k';

interface ImageEditor8KModalProps {
  photo: GalleryPhoto | null;
  onClose: () => void;
  onSaveEditedPhoto: (edited: GalleryPhoto) => Promise<void> | void;
  uiLanguage: UILanguageCode;
}

const CROP_ASPECTS: Array<{ value: CropAspect; labelAr: string; labelEn: string }> = [
  { value: 'original', labelAr: 'أصلي', labelEn: 'Original' },
  { value: '16:9', labelAr: '16:9 سينمائي', labelEn: '16:9 Wide' },
  { value: '9:16', labelAr: '9:16 طولي', labelEn: '9:16 Portrait' },
  { value: '1:1', labelAr: '1:1 مربع', labelEn: '1:1 Square' },
  { value: '4:3', labelAr: '4:3 كلاسيك', labelEn: '4:3 Classic' },
  { value: '3:2', labelAr: '3:2 كاميرا', labelEn: '3:2 DSLR' },
];

const RESOLUTION_TIERS: Array<{ value: ResolutionTier; labelAr: string; labelEn: string }> = [
  { value: '8k', labelAr: '8K UHD (7680px)', labelEn: '8K UHD (7680px)' },
  { value: '4k', labelAr: '4K UHD (3840px)', labelEn: '4K UHD (3840px)' },
  { value: '2k', labelAr: '2K QHD (2560px)', labelEn: '2K QHD (2560px)' },
  { value: 'original', labelAr: 'الدقة الأصلية', labelEn: 'Original Size' },
];

async function createCompressedPreviewBase64(
  dataUrl: string,
): Promise<{ base64: string; mimeType: string }> {
  const img = await loadImageElement(dataUrl);
  const maxSide = 1024;
  const srcW = img.naturalWidth || 1024;
  const srcH = img.naturalHeight || 768;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(srcW * scale));
  canvas.height = Math.max(1, Math.round(srcH * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const comma = dataUrl.indexOf(',');
    return {
      base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
      mimeType: 'image/jpeg',
    };
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const smallUrl = canvas.toDataURL('image/jpeg', 0.85);
  return {
    base64: smallUrl.slice(smallUrl.indexOf(',') + 1),
    mimeType: 'image/jpeg',
  };
}

export function ImageEditor8KModal({
  photo,
  onClose,
  onSaveEditedPhoto,
  uiLanguage,
}: ImageEditor8KModalProps) {
  const isAr = uiLanguage === 'ar';
  const [adjustments, setAdjustments] = useState<ImageEditAdjustments>(DEFAULT_EDIT_ADJUSTMENTS);
  const [resolutionTier, setResolutionTier] = useState<ResolutionTier>('8k');
  const [showBefore, setShowBefore] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isAiAdjusting, setIsAiAdjusting] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [editorError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (!photo) return;
    setAdjustments(DEFAULT_EDIT_ADJUSTMENTS);
    setResolutionTier('8k');
    setShowBefore(false);
    setAiPrompt('');
    setAiMessage(null);
    setExportStatus(null);
    setExportError(null);
  }, [photo]);

  if (!photo) return null;

  const targetDims = computeTargetDimensions(
    photo.width,
    photo.height,
    resolutionTier,
    adjustments.rotation,
    adjustments.cropAspect,
  );
  const targetBadge = getResolutionBadge(targetDims.width, targetDims.height);

  const handleApplyPreset = (preset: (typeof FILTER_PRESETS)[number]) => {
    setAdjustments((prev) => ({
      ...prev,
      ...preset.patch,
      presetId: preset.id,
    }));
  };

  const handleAiAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    const instruction = aiPrompt.trim();
    if (!instruction || isAiAdjusting) return;

    setIsAiAdjusting(true);
    setExportError(null);
    setAiMessage(null);

    try {
      const { base64, mimeType } = await createCompressedPreviewBase64(photo.dataUrl);
      const response = await fetch('/api/ai-image-adjust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          instruction,
        }),
      });
      const payload = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(
          typeof payload.error === 'string'
            ? payload.error
            : isAr
              ? 'تعذر تطبيق التعديل الذكي.'
              : 'AI adjustment failed.',
        );
      }

      const patch = parseAiEditSuggestion(payload);
      setAdjustments((prev) => ({ ...prev, ...patch }));
      if (typeof payload.explanation === 'string' && payload.explanation.trim()) {
        setAiMessage(payload.explanation.trim());
      } else {
        setAiMessage(isAr ? 'تم تطبيق التعديل الذكي بدقة 8K.' : 'AI color grading applied.');
      }
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : isAr ? 'تعذر الاتصال بالمساعد.' : 'Error',
      );
    } finally {
      setIsAiAdjusting(false);
    }
  };

  const handleSaveOrDownload = async (mode: 'save' | 'download') => {
    if (isExporting) return;
    setIsExporting(true);
    setExportError(null);
    setExportStatus(null);

    try {
      const rendered = await renderEditedImage(photo.dataUrl, adjustments, resolutionTier);
      const badge = getResolutionBadge(rendered.width, rendered.height);

      if (mode === 'download') {
        const ext = rendered.mimeType === 'image/jpeg' ? 'jpg' : 'png';
        const link = document.createElement('a');
        link.href = rendered.dataUrl;
        link.download = `gmini2-${badge.replace(/\s+/g, '-').toLowerCase()}-${Date.now()}.${ext}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setExportStatus(
          isAr
            ? `تم تحميل الصورة بدقة ${rendered.width} × ${rendered.height} (${badge})`
            : `Downloaded at ${rendered.width} × ${rendered.height} (${badge})`,
        );
      } else {
        const editedPhoto: GalleryPhoto = {
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: `${photo.name.replace(/\s*\(8K.*\)$/, '')} (${badge})`,
          dataUrl: rendered.dataUrl,
          mimeType: rendered.mimeType,
          width: rendered.width,
          height: rendered.height,
          createdAt: new Date().toISOString(),
          source: 'edited-8k',
          resolutionLabel: badge,
          editSummary: aiMessage || adjustments.presetId,
        };
        await onSaveEditedPhoto(editedPhoto);
        setExportStatus(
          isAr
            ? `تم الحفظ في المعرض بدقة ${rendered.width} × ${rendered.height} (${badge})`
            : `Saved to gallery at ${rendered.width} × ${rendered.height} (${badge})`,
        );
      }
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر معالجة الصورة بهذه الدقة.'
            : 'Export failed.',
      );
    } finally {
      setIsExporting(false);
    }
  };

  const cssFilter = showBefore ? 'none' : buildCssFilterString(adjustments);
  const previewTransform = showBefore
    ? 'none'
    : `rotate(${adjustments.rotation}deg) scaleX(${adjustments.flipHorizontal ? -1 : 1}) scaleY(${adjustments.flipVertical ? -1 : 1})`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/75 p-2 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-8k-title"
        className="flex h-full w-full flex-col overflow-hidden rounded-3xl border border-[#333537] bg-[#131314] text-[#e3e3e3] shadow-2xl"
      >
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#282a2c] px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Sparkles className="h-5 w-5 shrink-0 text-[#8ab4f8]" />
            <h2 id="editor-8k-title" className="truncate text-sm font-bold sm:text-base">
              {isAr ? 'استوديو تعديل الصور بدقة 8K' : '8K Ultra-HD Photo Studio'}
            </h2>
            <span className="hidden sm:inline-flex rounded-lg bg-[#283347] px-2.5 py-0.5 text-xs font-bold text-[#d3e3fd] tabular-nums">
              {targetDims.width} × {targetDims.height} · {targetBadge}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBefore((prev) => !prev)}
              aria-pressed={showBefore}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                showBefore
                  ? 'bg-[#8ab4f8] text-[#041e49]'
                  : 'border border-[#3c4043] text-[#e3e3e3] hover:bg-[#282a2c]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{showBefore ? (isAr ? 'الأصل' : 'Before') : isAr ? 'مقارنة' : 'Compare'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAdjustments(DEFAULT_EDIT_ADJUSTMENTS)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#3c4043] px-2.5 py-1.5 text-xs font-semibold text-[#e3e3e3] hover:bg-[#282a2c]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isAr ? 'إعادة ضبط' : 'Reset'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق محرر الصور 8K' : 'Close 8K photo editor'}
              className="rounded-lg p-1.5 text-[#9aa0a6] hover:bg-[#282a2c] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Preview Canvas Area */}
          <div className="relative flex min-h-[240px] flex-1 items-center justify-center overflow-hidden bg-[#0a0a0b] p-4">
            <div className="relative flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-2xl">
              <img
                src={photo.dataUrl}
                alt={photo.name}
                style={{
                  filter: cssFilter,
                  transform: previewTransform,
                }}
                className="max-h-[55dvh] lg:max-h-[75dvh] w-auto max-w-full rounded-xl object-contain transition-all duration-150"
              />
              {!showBefore && adjustments.overlayText.trim() && (
                <div className="pointer-events-none absolute inset-x-4 bottom-4 text-center text-lg font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                  {adjustments.overlayText}
                </div>
              )}
            </div>
          </div>

          {/* Controls Panel */}
          <aside className="w-full shrink-0 space-y-4 overflow-y-auto border-t border-[#282a2c] bg-[#1e1f20] p-4 lg:w-[370px] lg:border-t-0 lg:border-s">
            {/* AI Prompt Guided Adjust */}
            <form
              onSubmit={handleAiAdjust}
              className="space-y-2 rounded-2xl border border-[#2d3b55] bg-[#172130] p-3"
            >
              <label
                htmlFor="ai-edit-prompt"
                className="flex items-center gap-1.5 text-xs font-bold text-[#d3e3fd]"
              >
                <Wand2 className="h-3.5 w-3.5 text-[#8ab4f8]" />
                <span>
                  {isAr ? 'تعديل ذكي بالوصف (Google AI)' : 'AI Smart Edit by Prompt'}
                </span>
              </label>
              <div className="flex gap-2">
                <input
                  id="ai-edit-prompt"
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: إضاءة سينمائية دافئة وحدة عالية...'
                      : 'e.g. Warm cinematic tone with crisp detail...'
                  }
                  className="min-w-0 flex-1 rounded-xl border border-[#3c4043] bg-[#131314] px-3 py-2 text-xs text-white placeholder:text-[#9aa0a6] focus:border-[#8ab4f8] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!aiPrompt.trim() || isAiAdjusting}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#8ab4f8] px-3 py-2 text-xs font-bold text-[#041e49] hover:bg-[#aecbfa] disabled:opacity-50"
                >
                  {isAiAdjusting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>{isAr ? 'تطبيق' : 'Apply'}</span>
                </button>
              </div>
              {aiMessage && (
                <p className="text-[11px] leading-4 text-[#a8c7fa]">{aiMessage}</p>
              )}
            </form>

            {/* Filter Presets */}
            <div>
              <p className="mb-2 text-xs font-bold text-[#c4c7c5]">
                {isAr ? 'فلاتر احترافية:' : 'Pro Presets:'}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {FILTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className={`rounded-xl px-2 py-2 text-[11px] font-semibold transition-colors ${
                      adjustments.presetId === preset.id
                        ? 'bg-[#8ab4f8] text-[#041e49]'
                        : 'border border-[#333537] bg-[#131314] text-[#e3e3e3] hover:bg-[#282a2c]'
                    }`}
                  >
                    {isAr ? preset.labelAr : preset.labelEn}
                  </button>
                ))}
              </div>
            </div>

            {/* Output Resolution & Aspect */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="res-tier-select" className="block text-[11px] font-semibold text-[#c4c7c5]">
                  {isAr ? 'دقة التصدير' : 'Output Resolution'}
                </label>
                <select
                  id="res-tier-select"
                  value={resolutionTier}
                  onChange={(e) => setResolutionTier(e.target.value as ResolutionTier)}
                  className="w-full rounded-xl border border-[#3c4043] bg-[#131314] px-2.5 py-2 text-xs font-semibold text-white focus:border-[#8ab4f8] focus:outline-none"
                >
                  {RESOLUTION_TIERS.map((tier) => (
                    <option key={tier.value} value={tier.value}>
                      {isAr ? tier.labelAr : tier.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="crop-aspect-select" className="block text-[11px] font-semibold text-[#c4c7c5]">
                  {isAr ? 'أبعاد القص' : 'Crop Aspect'}
                </label>
                <select
                  id="crop-aspect-select"
                  value={adjustments.cropAspect}
                  onChange={(e) =>
                    setAdjustments((prev) => ({
                      ...prev,
                      cropAspect: e.target.value as CropAspect,
                    }))
                  }
                  className="w-full rounded-xl border border-[#3c4043] bg-[#131314] px-2.5 py-2 text-xs font-semibold text-white focus:border-[#8ab4f8] focus:outline-none"
                >
                  {CROP_ASPECTS.map((aspect) => (
                    <option key={aspect.value} value={aspect.value}>
                      {isAr ? aspect.labelAr : aspect.labelEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Rotate & Flip */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() =>
                  setAdjustments((prev) => ({
                    ...prev,
                    rotation: ((prev.rotation + 90) % 360) as 0 | 90 | 180 | 270,
                  }))
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3c4043] bg-[#131314] px-2.5 py-2 text-xs font-semibold hover:bg-[#282a2c]"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>{isAr ? 'تدوير 90°' : 'Rotate'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setAdjustments((prev) => ({ ...prev, flipHorizontal: !prev.flipHorizontal }))
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3c4043] bg-[#131314] px-2.5 py-2 text-xs font-semibold hover:bg-[#282a2c]"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                <span>{isAr ? 'قلب أفقي' : 'Flip H'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setAdjustments((prev) => ({ ...prev, flipVertical: !prev.flipVertical }))
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3c4043] bg-[#131314] px-2.5 py-2 text-xs font-semibold hover:bg-[#282a2c]"
              >
                <FlipVertical2 className="h-3.5 w-3.5" />
                <span>{isAr ? 'قلب رأسي' : 'Flip V'}</span>
              </button>
            </div>

            {/* Precision Sliders */}
            <div className="space-y-3">
              {[
                {
                  key: 'brightness' as const,
                  label: isAr ? 'الإضاءة' : 'Brightness',
                  min: 50,
                  max: 160,
                  unit: '%',
                },
                {
                  key: 'contrast' as const,
                  label: isAr ? 'التباين' : 'Contrast',
                  min: 50,
                  max: 170,
                  unit: '%',
                },
                {
                  key: 'saturation' as const,
                  label: isAr ? 'تشبع الألوان' : 'Saturation',
                  min: 0,
                  max: 200,
                  unit: '%',
                },
                {
                  key: 'sharpness' as const,
                  label: isAr ? 'حدة التفاصيل (8K Clarity)' : '8K Sharpness',
                  min: 0,
                  max: 100,
                  unit: '',
                },
                {
                  key: 'warmth' as const,
                  label: isAr ? 'حرارة اللون' : 'Warmth',
                  min: -50,
                  max: 50,
                  unit: '',
                },
                {
                  key: 'vignette' as const,
                  label: isAr ? 'تظليل الأطراف' : 'Vignette',
                  min: 0,
                  max: 80,
                  unit: '%',
                },
              ].map((slider) => (
                <div key={slider.key} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor={`slider-${slider.key}`} className="font-semibold text-[#c4c7c5]">
                      {slider.label}
                    </label>
                    <span className="font-mono text-[#8ab4f8] tabular-nums">
                      {adjustments[slider.key]}
                      {slider.unit}
                    </span>
                  </div>
                  <input
                    id={`slider-${slider.key}`}
                    type="range"
                    min={slider.min}
                    max={slider.max}
                    value={adjustments[slider.key]}
                    onChange={(e) =>
                      setAdjustments((prev) => ({
                        ...prev,
                        [slider.key]: Number(e.target.value),
                      }))
                    }
                    className="h-1.5 w-full cursor-pointer accent-[#8ab4f8]"
                  />
                </div>
              ))}
            </div>

            {/* Text Overlay */}
            <div className="space-y-1">
              <label htmlFor="overlay-text-input" className="block text-[11px] font-semibold text-[#c4c7c5]">
                {isAr ? 'كتابة نص أو توقيع على الصورة' : 'Add Text / Watermark'}
              </label>
              <input
                id="overlay-text-input"
                type="text"
                value={adjustments.overlayText}
                onChange={(e) =>
                  setAdjustments((prev) => ({ ...prev, overlayText: e.target.value }))
                }
                placeholder={isAr ? 'نص اختياري أسفل الصورة...' : 'Optional caption...'}
                className="w-full rounded-xl border border-[#3c4043] bg-[#131314] px-3 py-2 text-xs text-white placeholder:text-[#9aa0a6] focus:border-[#8ab4f8] focus:outline-none"
              />
            </div>

            {editorError && (
              <p role="alert" className="rounded-xl bg-red-950/60 px-3 py-2 text-xs text-red-300">
                {editorError}
              </p>
            )}

            {exportStatus && (
              <p className="flex items-center gap-1.5 rounded-xl bg-emerald-950/60 px-3 py-2 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{exportStatus}</span>
              </p>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleSaveOrDownload('save')}
                className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#8ab4f8] px-2.5 py-2.5 text-xs font-bold text-[#041e49] hover:bg-[#aecbfa] disabled:opacity-50"
              >
                {isExporting ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 shrink-0" />
                )}
                <span>
                  {isAr ? `حفظ ${targetBadge}` : `Save ${targetBadge}`}
                </span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleSaveOrDownload('download')}
                className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#8ab4f8] px-2.5 py-2.5 text-xs font-bold text-[#8ab4f8] hover:bg-[#283347] disabled:opacity-50"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>{isAr ? `تحميل ${targetBadge}` : `Download ${targetBadge}`}</span>
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
