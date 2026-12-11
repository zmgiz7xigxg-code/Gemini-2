import { useRef, useState } from 'react';
import {
  Camera,
  Download,
  Image as ImageIcon,
  ImagePlus,
  Menu,
  MessageSquare,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { GalleryPhoto, UILanguageCode } from '../types/chat';
import { getResolutionBadge } from '../utils/imageEditor8k';

interface PhotoGalleryPanelProps {
  photos: GalleryPhoto[];
  onUploadPhotos: (photos: GalleryPhoto[]) => Promise<void> | void;
  onDeletePhoto: (id: string) => Promise<void> | void;
  onOpenCamera: () => void;
  onOpenEditor8k: (photo: GalleryPhoto) => void;
  onAskAiWithPhoto: (photo: GalleryPhoto) => void;
  onOpenSidebar: () => void;
  uiLanguage: UILanguageCode;
}

export function PhotoGalleryPanel({
  photos,
  onUploadPhotos,
  onDeletePhoto,
  onOpenCamera,
  onOpenEditor8k,
  onAskAiWithPhoto,
  onOpenSidebar,
  uiLanguage,
}: PhotoGalleryPanelProps) {
  const isAr = uiLanguage === 'ar';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<'all' | 'edited-8k' | 'camera' | 'upload'>('all');

  const filteredPhotos =
    filter === 'all' ? photos : photos.filter((photo) => photo.source === filter);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const loaded = await Promise.all(
      files.map(
        (file) =>
          new Promise<GalleryPhoto | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl = typeof reader.result === 'string' ? reader.result : '';
              if (!dataUrl) {
                resolve(null);
                return;
              }
              const img = new Image();
              img.onload = () => {
                const w = img.naturalWidth || 1280;
                const h = img.naturalHeight || 720;
                resolve({
                  id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                  name: file.name.replace(/\.[^.]+$/, '') || 'صورة',
                  dataUrl,
                  mimeType: file.type || 'image/jpeg',
                  width: w,
                  height: h,
                  createdAt: new Date().toISOString(),
                  source: 'upload',
                  resolutionLabel: getResolutionBadge(w, h),
                });
              };
              img.onerror = () => resolve(null);
              img.src = dataUrl;
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          }),
      ),
    );

    const valid = loaded.filter((p): p is GalleryPhoto => p !== null);
    if (valid.length > 0) {
      await onUploadPhotos(valid);
    }
    e.target.value = '';
  };

  const handleCreateSamplePhoto = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1920;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1920, 1080);
    grad.addColorStop(0, '#0b1d3a');
    grad.addColorStop(0.5, '#1a73e8');
    grad.addColorStop(1, '#7c5cff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1920, 1080);

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(1480, 320, 260, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 72px "Google Sans", Outfit, "Noto Sans Arabic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Gmini 2 · 8K Studio', 960, 520);
    ctx.font = '500 34px "Google Sans", Outfit, "Noto Sans Arabic", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('1920×1080 Sample Ready for 8K Upscale & Grading', 960, 595);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    await onUploadPhotos([
      {
        id: `photo-${Date.now()}-sample`,
        name: isAr ? 'صورة استوديو جاهزة للتعديل' : 'Studio Sample Photo',
        dataUrl,
        mimeType: 'image/jpeg',
        width: 1920,
        height: 1080,
        createdAt: new Date().toISOString(),
        source: 'upload',
        resolutionLabel: 'HD',
      },
    ]);
  };

  const handleDownload = (photo: GalleryPhoto) => {
    const ext = photo.mimeType.includes('png') ? 'png' : 'jpg';
    const link = document.createElement('a');
    link.href = photo.dataUrl;
    link.download = `${photo.name || 'gmini2-photo'}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-white dark:bg-[#131314]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#eceff3] px-4 dark:border-[#242628]">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0 rounded-lg p-2 text-[#444746] transition-colors hover:bg-[#f0f4f9] dark:text-[#c4c7c5] dark:hover:bg-[#1e1f20]"
            aria-label="Toggle sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
          <ImageIcon className="h-5 w-5 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
          <h1 className="truncate text-[16px] font-bold text-[#1f1f1f] sm:text-[17px] dark:text-[#e3e3e3]">
            {isAr ? 'الكاميرا ومعرض الصور (8K)' : 'Camera & 8K Photo Gallery'}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCamera}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#d0d5dd] bg-white px-3 py-1.5 text-xs font-semibold text-[#1f1f1f] hover:bg-[#f0f4f9] whitespace-nowrap dark:border-[#3c4043] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c]"
          >
            <Camera className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
            <span>{isAr ? 'فتح الكاميرا' : 'Open Camera'}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a73e8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1557b0] whitespace-nowrap dark:bg-[#8ab4f8] dark:text-[#041e49]"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>{isAr ? 'إضافة صور' : 'Add Photos'}</span>
          </button>
        </div>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFilesSelected}
        className="hidden"
      />

      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label={isAr ? 'تصفية صور المعرض' : 'Filter gallery photos'}
              className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-[#f0f4f9] p-1 dark:bg-[#1e1f20]"
            >
              {[
                { id: 'all' as const, labelAr: 'الكل', labelEn: 'All' },
                { id: 'edited-8k' as const, labelAr: 'معدّلة 8K', labelEn: '8K Edited' },
                { id: 'camera' as const, labelAr: 'الكاميرا', labelEn: 'Camera' },
                { id: 'upload' as const, labelAr: 'مرفوعة', labelEn: 'Uploaded' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    filter === tab.id
                      ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#2d2f31] dark:text-white'
                      : 'text-[#5f6368] hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-white'
                  }`}
                >
                  {isAr ? tab.labelAr : tab.labelEn}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCreateSamplePhoto}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e0e3e7] bg-[#f8fafd] px-3 py-1.5 text-xs font-semibold text-[#444746] hover:bg-[#eef3fa] dark:border-[#2d2f31] dark:bg-[#1e1f20] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
              <span>{isAr ? 'إنشاء صورة تجريبية للتعديل' : 'Create Sample Photo'}</span>
            </button>
          </div>

          {filteredPhotos.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#d0d5dd] bg-[#f8fafd] px-6 py-16 text-center dark:border-[#333537] dark:bg-[#1e1f20]">
              <ImageIcon className="mb-3 h-12 w-12 text-[#1a73e8] dark:text-[#8ab4f8]" />
              <h2 className="text-base font-bold text-[#1f1f1f] dark:text-white">
                {isAr ? 'معرض الصور فارغ حالياً' : 'Your Photo Gallery is Empty'}
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-5 text-[#5f6368] dark:text-[#9aa0a6]">
                {isAr
                  ? 'التقط صورة بالكاميرا أو ارفع صوراً من جهازك لتعديلها بدقة 8K فائقة الوضوح أو سؤال المساعد عنها.'
                  : 'Capture a photo with the camera or upload photos from your device to edit in 8K UHD or analyze with AI.'}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenCamera}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#d0d5dd] bg-white px-4 py-2 text-xs font-semibold text-[#1f1f1f] hover:bg-[#f0f4f9] dark:border-[#3c4043] dark:bg-[#131314] dark:text-white"
                >
                  <Camera className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
                  <span>{isAr ? 'التقاط بالكاميرا' : 'Use Camera'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a73e8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#041e49]"
                >
                  <ImagePlus className="h-4 w-4" />
                  <span>{isAr ? 'رفع من الجهاز' : 'Upload Photo'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredPhotos.map((photo) => {
                const is8k = photo.resolutionLabel.includes('8K');
                return (
                  <article
                    key={photo.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-[#e0e3e7] bg-[#f8fafd] dark:border-[#2d2f31] dark:bg-[#1e1f20]"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-black/90">
                      <img
                        src={photo.dataUrl}
                        alt={photo.name}
                        className="h-full w-full object-cover"
                      />
                      <span
                        className={`absolute top-2.5 start-2.5 rounded-lg px-2 py-0.5 text-[11px] font-bold shadow-xs ${
                          is8k
                            ? 'bg-[#7c5cff] text-white'
                            : 'bg-black/70 text-white'
                        }`}
                      >
                        {photo.resolutionLabel}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                      <div>
                        <h3 className="truncate text-sm font-bold text-[#1f1f1f] dark:text-white">
                          {photo.name}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-[#5f6368] tabular-nums dark:text-[#9aa0a6]">
                          {photo.width} × {photo.height} px
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenEditor8k(photo)}
                          className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#1a73e8] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#041e49]"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{isAr ? 'تعديل 8K' : 'Edit 8K'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onAskAiWithPhoto(photo)}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#d0d5dd] bg-white px-2.5 py-2 text-xs font-semibold text-[#1f1f1f] hover:bg-[#f0f4f9] dark:border-[#3c4043] dark:bg-[#131314] dark:text-white dark:hover:bg-[#282a2c]"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
                          <span>{isAr ? 'اسأل المساعد' : 'Ask AI'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownload(photo)}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#e0e3e7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#444746] hover:bg-[#f0f4f9] dark:border-[#333537] dark:bg-[#131314] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{isAr ? 'تحميل' : 'Download'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void onDeletePhoto(photo.id)}
                          aria-label={`${isAr ? 'حذف' : 'Delete'} ${photo.name}`}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#e0e3e7] bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-[#333537] dark:bg-[#131314] dark:text-red-400 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{isAr ? 'حذف' : 'Delete'}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
