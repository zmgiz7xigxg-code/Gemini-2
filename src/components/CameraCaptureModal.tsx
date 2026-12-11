import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import type { GalleryPhoto, UILanguageCode } from '../types/chat';
import { getResolutionBadge } from '../utils/imageEditor8k';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSavePhoto: (photo: GalleryPhoto) => Promise<void> | void;
  onOpenEditor8k: (photo: GalleryPhoto) => void;
  onAskAiWithPhoto: (photo: GalleryPhoto) => void;
  uiLanguage: UILanguageCode;
}

export function CameraCaptureModal({
  isOpen,
  onClose,
  onSavePhoto,
  onOpenEditor8k,
  onAskAiWithPhoto,
  uiLanguage,
}: CameraCaptureModalProps) {
  const isAr = uiLanguage === 'ar';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState<GalleryPhoto | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const startCamera = async (mode: 'environment' | 'user') => {
    stopStream();
    setCameraError(null);
    setIsStarting(true);

    if (!navigator.mediaDevices?.getUserMedia) {
      setIsStarting(false);
      setCameraError(
        isAr
          ? 'المتصفح الحالي لا يدعم الوصول المباشر للكاميرا. يمكنك رفع صورة من جهازك أدناه.'
          : 'Camera access is not supported in this browser. You can upload an image from your device below.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setCameraError(
          isAr
            ? 'يرجى السماح بالوصول إلى الكاميرا من إعدادات المتصفح، أو اختر صورة من جهازك مباشرة.'
            : 'Please allow camera permission in your browser, or upload an image from your device.',
        );
      } else {
        setCameraError(
          isAr
            ? 'لم يتم العثور على كاميرا متصلة أو متاحة حالياً. يمكنك رفع صورة من جهازك مباشرة.'
            : 'No available camera found on this device. You can upload an image directly instead.',
        );
      }
    } finally {
      setIsStarting(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCapturedPhoto(null);
      setCameraError(null);
      setSavedNotice(false);
      return;
    }
    if (!capturedPhoto) {
      void startCamera(facingMode);
    }
    return () => {
      stopStream();
    };
  }, [isOpen, facingMode]);

  if (!isOpen) return null;

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    const photo: GalleryPhoto = {
      id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `كاميرا ${new Date().toLocaleTimeString('ar-EG')}`,
      dataUrl,
      mimeType: 'image/jpeg',
      width: canvas.width,
      height: canvas.height,
      createdAt: new Date().toISOString(),
      source: 'camera',
      resolutionLabel: getResolutionBadge(canvas.width, canvas.height),
    };
    stopStream();
    setCapturedPhoto(photo);
    setSavedNotice(false);
  };

  const handleFallbackFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        const photo: GalleryPhoto = {
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name || 'صورة مرفوعة',
          dataUrl,
          mimeType: file.type || 'image/jpeg',
          width: img.naturalWidth || 1280,
          height: img.naturalHeight || 720,
          createdAt: new Date().toISOString(),
          source: 'upload',
          resolutionLabel: getResolutionBadge(img.naturalWidth || 1280, img.naturalHeight || 720),
        };
        stopStream();
        setCapturedPhoto(photo);
        setSavedNotice(false);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveToGallery = async () => {
    if (!capturedPhoto) return;
    await onSavePhoto(capturedPhoto);
    setSavedNotice(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-modal-title"
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#333537] bg-[#131314] text-white shadow-2xl"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#282a2c] px-4">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-[#8ab4f8]" />
            <h2 id="camera-modal-title" className="text-base font-bold">
              {isAr ? 'كاميرا Gmini 2 الذكية' : 'Gmini 2 Smart Camera'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق الكاميرا' : 'Close camera'}
            className="rounded-lg p-1.5 text-[#9aa0a6] hover:bg-[#282a2c] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative flex min-h-[280px] flex-1 items-center justify-center overflow-hidden bg-black">
          {capturedPhoto ? (
            <img
              src={capturedPhoto.dataUrl}
              alt={capturedPhoto.name}
              className="max-h-[60dvh] w-full object-contain"
            />
          ) : cameraError ? (
            <div className="flex max-w-md flex-col items-center gap-4 p-6 text-center">
              <Camera className="h-12 w-12 text-[#8ab4f8]" />
              <p className="text-sm leading-6 text-[#e3e3e3]">{cameraError}</p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#8ab4f8] px-4 py-2.5 text-sm font-semibold text-[#041e49] hover:bg-[#aecbfa]"
              >
                <ImagePlus className="h-4 w-4" />
                <span>{isAr ? 'اختيار صورة من الجهاز' : 'Upload Photo from Device'}</span>
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`max-h-[60dvh] w-full object-cover ${
                  facingMode === 'user' ? '-scale-x-100' : ''
                }`}
              />
              {isStarting && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-sm text-[#c4c7c5]">
                  {isAr ? 'جاري تشغيل الكاميرا...' : 'Starting camera...'}
                </div>
              )}
            </>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFallbackFileUpload}
          className="hidden"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#282a2c] bg-[#1e1f20] px-4 py-3">
          {capturedPhoto ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCapturedPhoto(null);
                    setSavedNotice(false);
                    void startCamera(facingMode);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#3c4043] px-3 py-2 text-xs font-semibold text-[#e3e3e3] hover:bg-[#2d2f31]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isAr ? 'إعادة الالتقاط' : 'Retake'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveToGallery}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#3c4043] px-3 py-2 text-xs font-semibold text-[#e3e3e3] hover:bg-[#2d2f31]"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    {savedNotice
                      ? isAr
                        ? 'تم الحفظ في المعرض ✓'
                        : 'Saved ✓'
                      : isAr
                        ? 'حفظ في المعرض'
                        : 'Save to Gallery'}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onSavePhoto(capturedPhoto);
                    onClose();
                    onOpenEditor8k(capturedPhoto);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c5cff] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6a48f5]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{isAr ? 'تعديل بدقة 8K' : 'Edit in 8K'}</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await onSavePhoto(capturedPhoto);
                    onClose();
                    onAskAiWithPhoto(capturedPhoto);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#8ab4f8] px-3.5 py-2 text-xs font-semibold text-[#041e49] hover:bg-[#aecbfa]"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>{isAr ? 'اسأل المساعد' : 'Ask AI'}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                  }
                  disabled={Boolean(cameraError)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#3c4043] px-3 py-2 text-xs font-semibold text-[#e3e3e3] hover:bg-[#2d2f31] disabled:opacity-40"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{isAr ? 'تبديل الكاميرا' : 'Flip Camera'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#3c4043] px-3 py-2 text-xs font-semibold text-[#e3e3e3] hover:bg-[#2d2f31]"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{isAr ? 'من الجهاز' : 'From Device'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleCapture}
                disabled={Boolean(cameraError) || isStarting}
                className="inline-flex items-center gap-2 rounded-full bg-[#8ab4f8] px-5 py-2.5 text-sm font-bold text-[#041e49] hover:bg-[#aecbfa] disabled:opacity-40"
              >
                <Camera className="h-4 w-4" />
                <span>{isAr ? 'التقاط صورة' : 'Capture Photo'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
