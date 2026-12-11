export type ResolutionTier = 'original' | '2k' | '4k' | '8k';
export type CropAspect = 'original' | '16:9' | '9:16' | '1:1' | '4:3' | '3:2';
export type EditPresetId =
  | 'natural'
  | 'cinematic-8k'
  | 'vivid-hdr'
  | 'bw-pro'
  | 'warm-gold'
  | 'cool-night';

export interface ImageEditAdjustments {
  brightness: number; // 50..160, default 100
  contrast: number; // 50..170, default 100
  saturation: number; // 0..200, default 100
  warmth: number; // -50..50, default 0
  sharpness: number; // 0..100, default 25
  blur: number; // 0..10, default 0
  vignette: number; // 0..80, default 0
  grayscale: number; // 0..100, default 0
  sepia: number; // 0..100, default 0
  rotation: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  flipVertical: boolean;
  cropAspect: CropAspect;
  presetId: EditPresetId;
  overlayText: string;
}

export const DEFAULT_EDIT_ADJUSTMENTS: ImageEditAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  sharpness: 25,
  blur: 0,
  vignette: 0,
  grayscale: 0,
  sepia: 0,
  rotation: 0,
  flipHorizontal: false,
  flipVertical: false,
  cropAspect: 'original',
  presetId: 'natural',
  overlayText: '',
};

export interface FilterPresetMeta {
  id: EditPresetId;
  labelAr: string;
  labelEn: string;
  patch: Partial<ImageEditAdjustments>;
}

export const FILTER_PRESETS: FilterPresetMeta[] = [
  {
    id: 'natural',
    labelAr: 'طبيعي',
    labelEn: 'Natural',
    patch: {
      brightness: 100,
      contrast: 100,
      saturation: 100,
      warmth: 0,
      sharpness: 20,
      grayscale: 0,
      sepia: 0,
      vignette: 0,
    },
  },
  {
    id: 'cinematic-8k',
    labelAr: 'سينمائي 8K',
    labelEn: 'Cinematic 8K',
    patch: {
      brightness: 102,
      contrast: 118,
      saturation: 112,
      warmth: 8,
      sharpness: 55,
      grayscale: 0,
      sepia: 0,
      vignette: 24,
    },
  },
  {
    id: 'vivid-hdr',
    labelAr: 'زاهي HDR',
    labelEn: 'Vivid HDR',
    patch: {
      brightness: 106,
      contrast: 122,
      saturation: 135,
      warmth: 4,
      sharpness: 60,
      grayscale: 0,
      sepia: 0,
      vignette: 8,
    },
  },
  {
    id: 'bw-pro',
    labelAr: 'أبيض وأسود',
    labelEn: 'B&W Pro',
    patch: {
      brightness: 104,
      contrast: 128,
      saturation: 0,
      warmth: 0,
      sharpness: 45,
      grayscale: 100,
      sepia: 0,
      vignette: 20,
    },
  },
  {
    id: 'warm-gold',
    labelAr: 'ذهبي دافئ',
    labelEn: 'Warm Gold',
    patch: {
      brightness: 105,
      contrast: 110,
      saturation: 115,
      warmth: 28,
      sharpness: 30,
      grayscale: 0,
      sepia: 18,
      vignette: 14,
    },
  },
  {
    id: 'cool-night',
    labelAr: 'ليلي بارد',
    labelEn: 'Cool Night',
    patch: {
      brightness: 98,
      contrast: 116,
      saturation: 108,
      warmth: -26,
      sharpness: 42,
      grayscale: 0,
      sepia: 0,
      vignette: 28,
    },
  },
];

export const RESOLUTION_TIER_LONG_EDGE: Record<ResolutionTier, number | null> = {
  original: null,
  '2k': 2560,
  '4k': 3840,
  '8k': 7680,
};

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function getAspectRatioValue(cropAspect: CropAspect): number | null {
  switch (cropAspect) {
    case '16:9':
      return 16 / 9;
    case '9:16':
      return 9 / 16;
    case '1:1':
      return 1;
    case '4:3':
      return 4 / 3;
    case '3:2':
      return 3 / 2;
    default:
      return null;
  }
}

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export function computeCropRect(
  orientedWidth: number,
  orientedHeight: number,
  cropAspect: CropAspect,
): CropRect {
  const safeW = Math.max(1, Math.round(orientedWidth));
  const safeH = Math.max(1, Math.round(orientedHeight));
  const targetRatio = getAspectRatioValue(cropAspect);
  if (!targetRatio) {
    return { sx: 0, sy: 0, sw: safeW, sh: safeH };
  }

  const currentRatio = safeW / safeH;
  if (Math.abs(currentRatio - targetRatio) < 0.005) {
    return { sx: 0, sy: 0, sw: safeW, sh: safeH };
  }

  if (currentRatio > targetRatio) {
    const sw = Math.max(1, Math.round(safeH * targetRatio));
    const sx = Math.floor((safeW - sw) / 2);
    return { sx, sy: 0, sw, sh: safeH };
  }

  const sh = Math.max(1, Math.round(safeW / targetRatio));
  const sy = Math.floor((safeH - sh) / 2);
  return { sx: 0, sy, sw: safeW, sh };
}

export function computeTargetDimensions(
  sourceWidth: number,
  sourceHeight: number,
  tier: ResolutionTier,
  rotation: 0 | 90 | 180 | 270 = 0,
  cropAspect: CropAspect = 'original',
): { width: number; height: number } {
  const isQuarterTurn = rotation === 90 || rotation === 270;
  const orientedW = Math.max(1, Math.round(isQuarterTurn ? sourceHeight : sourceWidth));
  const orientedH = Math.max(1, Math.round(isQuarterTurn ? sourceWidth : sourceHeight));
  const crop = computeCropRect(orientedW, orientedH, cropAspect);

  const targetLongEdge = RESOLUTION_TIER_LONG_EDGE[tier];
  if (!targetLongEdge) {
    return { width: crop.sw, height: crop.sh };
  }

  const exactRatio = getAspectRatioValue(cropAspect) ?? crop.sw / crop.sh;
  if (exactRatio >= 1) {
    const width = targetLongEdge;
    const height = Math.max(1, Math.round(targetLongEdge / exactRatio));
    return { width, height };
  }

  const height = targetLongEdge;
  const width = Math.max(1, Math.round(targetLongEdge * exactRatio));
  return { width, height };
}

export function getResolutionBadge(width: number, height: number): string {
  const longEdge = Math.max(width, height);
  if (longEdge >= 7000) return '8K UHD';
  if (longEdge >= 3800) return '4K UHD';
  if (longEdge >= 2500) return '2K QHD';
  if (longEdge >= 1200) return 'HD';
  return 'SD';
}

export function buildCssFilterString(adj: ImageEditAdjustments): string {
  const parts: string[] = [
    `brightness(${clampNumber(adj.brightness, 50, 160)}%)`,
    `contrast(${clampNumber(adj.contrast, 50, 170)}%)`,
    `saturate(${clampNumber(adj.saturation, 0, 200)}%)`,
  ];
  if (adj.grayscale > 0) {
    parts.push(`grayscale(${clampNumber(adj.grayscale, 0, 100)}%)`);
  }
  if (adj.sepia > 0) {
    parts.push(`sepia(${clampNumber(adj.sepia, 0, 100)}%)`);
  }
  if (adj.blur > 0) {
    parts.push(`blur(${clampNumber(adj.blur, 0, 10)}px)`);
  }
  return parts.join(' ');
}

export function parseAiEditSuggestion(raw: unknown): Partial<ImageEditAdjustments> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: Partial<ImageEditAdjustments> = {};

  if (typeof obj.brightness === 'number') out.brightness = Math.round(clampNumber(obj.brightness, 60, 150));
  if (typeof obj.contrast === 'number') out.contrast = Math.round(clampNumber(obj.contrast, 60, 160));
  if (typeof obj.saturation === 'number') out.saturation = Math.round(clampNumber(obj.saturation, 0, 180));
  if (typeof obj.warmth === 'number') out.warmth = Math.round(clampNumber(obj.warmth, -45, 45));
  if (typeof obj.sharpness === 'number') out.sharpness = Math.round(clampNumber(obj.sharpness, 0, 100));
  if (typeof obj.vignette === 'number') out.vignette = Math.round(clampNumber(obj.vignette, 0, 70));
  if (typeof obj.grayscale === 'number') out.grayscale = Math.round(clampNumber(obj.grayscale, 0, 100));
  if (typeof obj.sepia === 'number') out.sepia = Math.round(clampNumber(obj.sepia, 0, 100));

  const validPresets = new Set<EditPresetId>([
    'natural',
    'cinematic-8k',
    'vivid-hdr',
    'bw-pro',
    'warm-gold',
    'cool-night',
  ]);
  if (typeof obj.presetId === 'string' && validPresets.has(obj.presetId as EditPresetId)) {
    out.presetId = obj.presetId as EditPresetId;
  }

  return out;
}

export function applyWarmthAndSharpnessToPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  warmth: number,
  sharpness: number,
): void {
  const safeWarmth = clampNumber(warmth, -50, 50);
  const safeSharpness = clampNumber(sharpness, 0, 100);

  if (safeWarmth !== 0) {
    const rShift = safeWarmth * 0.9;
    const gShift = safeWarmth * 0.15;
    const bShift = -safeWarmth * 0.9;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = clampNumber(data[i] + rShift, 0, 255);
      data[i + 1] = clampNumber(data[i + 1] + gShift, 0, 255);
      data[i + 2] = clampNumber(data[i + 2] + bShift, 0, 255);
    }
  }

  if (safeSharpness > 5 && width > 2 && height > 2) {
    const amount = (safeSharpness / 100) * 0.85;
    const copy = new Uint8ClampedArray(data);
    const rowStride = width * 4;
    for (let y = 1; y < height - 1; y += 1) {
      const rowOffset = y * rowStride;
      for (let x = 1; x < width - 1; x += 1) {
        const idx = rowOffset + x * 4;
        for (let c = 0; c < 3; c += 1) {
          const center = copy[idx + c];
          const blurAvg =
            (copy[idx - 4 + c] +
              copy[idx + 4 + c] +
              copy[idx - rowStride + c] +
              copy[idx + rowStride + c]) *
            0.25;
          const sharpened = center + amount * (center - blurAvg);
          data[idx + c] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : sharpened;
        }
      }
    }
  }
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر تحميل الصورة للمعالجة.'));
    img.src = src;
  });
}

function createProgressiveUpscaledCanvas(
  sourceCanvas: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
): HTMLCanvasElement {
  let currentCanvas = sourceCanvas;
  let curW = sourceCanvas.width;
  let curH = sourceCanvas.height;

  // Multi-step progressive scaling (max 2x per step) yields visibly cleaner 8K edges.
  while (curW * 2 < targetWidth && curH * 2 < targetHeight) {
    const nextW = Math.min(targetWidth, curW * 2);
    const nextH = Math.min(targetHeight, curH * 2);
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const stepCtx = stepCanvas.getContext('2d');
    if (!stepCtx) break;
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = 'high';
    stepCtx.drawImage(currentCanvas, 0, 0, nextW, nextH);
    currentCanvas = stepCanvas;
    curW = nextW;
    curH = nextH;
  }

  if (curW === targetWidth && curH === targetHeight) {
    return currentCanvas;
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = targetWidth;
  finalCanvas.height = targetHeight;
  const finalCtx = finalCanvas.getContext('2d');
  if (!finalCtx) {
    throw new Error('تعذر إنشاء مساحة الرسم بدقة 8K في المتصفح.');
  }
  finalCtx.imageSmoothingEnabled = true;
  finalCtx.imageSmoothingQuality = 'high';
  finalCtx.drawImage(currentCanvas, 0, 0, targetWidth, targetHeight);
  return finalCanvas;
}

export async function renderEditedImage(
  imageSrc: string,
  adjustments: ImageEditAdjustments,
  tier: ResolutionTier,
): Promise<{ dataUrl: string; mimeType: string; width: number; height: number }> {
  const img = await loadImageElement(imageSrc);
  const srcW = img.naturalWidth || img.width || 1280;
  const srcH = img.naturalHeight || img.height || 720;

  // Step 1: Orient (rotate + flip) onto base canvas
  const quarterTurn = adjustments.rotation === 90 || adjustments.rotation === 270;
  const orientedW = quarterTurn ? srcH : srcW;
  const orientedH = quarterTurn ? srcW : srcH;

  const orientedCanvas = document.createElement('canvas');
  orientedCanvas.width = orientedW;
  orientedCanvas.height = orientedH;
  const oCtx = orientedCanvas.getContext('2d');
  if (!oCtx) throw new Error('تعذر تهيئة محرر الصور.');

  oCtx.save();
  oCtx.translate(orientedW / 2, orientedH / 2);
  oCtx.rotate((adjustments.rotation * Math.PI) / 180);
  oCtx.scale(adjustments.flipHorizontal ? -1 : 1, adjustments.flipVertical ? -1 : 1);
  oCtx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);
  oCtx.restore();

  // Step 2: Crop to selected aspect ratio
  const crop = computeCropRect(orientedW, orientedH, adjustments.cropAspect);
  const croppedCanvas = document.createElement('canvas');
  croppedCanvas.width = crop.sw;
  croppedCanvas.height = crop.sh;
  const cCtx = croppedCanvas.getContext('2d');
  if (!cCtx) throw new Error('تعذر قص الصورة.');

  cCtx.filter = buildCssFilterString(adjustments);
  cCtx.drawImage(orientedCanvas, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, crop.sw, crop.sh);
  cCtx.filter = 'none';

  // Step 3: Scale progressively to target tier (e.g. 8K = 7680px long edge)
  const target = computeTargetDimensions(srcW, srcH, tier, adjustments.rotation, adjustments.cropAspect);
  const outputCanvas = createProgressiveUpscaledCanvas(croppedCanvas, target.width, target.height);
  const outCtx = outputCanvas.getContext('2d');
  if (!outCtx) throw new Error('تعذر معالجة الإخراج النهائي.');

  // Step 4: Pixel-level warmth & unsharp-mask clarity pass
  if (adjustments.warmth !== 0 || adjustments.sharpness > 5) {
    const imgData = outCtx.getImageData(0, 0, target.width, target.height);
    applyWarmthAndSharpnessToPixels(
      imgData.data,
      target.width,
      target.height,
      adjustments.warmth,
      adjustments.sharpness,
    );
    outCtx.putImageData(imgData, 0, 0);
  }

  // Step 5: Vignette
  if (adjustments.vignette > 0) {
    const cx = target.width / 2;
    const cy = target.height / 2;
    const radius = Math.hypot(cx, cy);
    const gradient = outCtx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius);
    const alpha = clampNumber(adjustments.vignette / 100, 0, 0.85);
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(1, `rgba(0,0,0,${alpha.toFixed(2)})`);
    outCtx.fillStyle = gradient;
    outCtx.fillRect(0, 0, target.width, target.height);
  }

  // Step 6: Optional text overlay scaled proportionally to resolution
  const cleanText = adjustments.overlayText.trim();
  if (cleanText) {
    const fontSize = Math.max(24, Math.round(target.width * 0.04));
    outCtx.save();
    outCtx.font = `700 ${fontSize}px "Google Sans", Outfit, "Noto Sans Arabic", sans-serif`;
    outCtx.textAlign = 'center';
    outCtx.textBaseline = 'bottom';
    outCtx.shadowColor = 'rgba(0,0,0,0.75)';
    outCtx.shadowBlur = Math.max(8, Math.round(fontSize * 0.35));
    outCtx.fillStyle = '#ffffff';
    outCtx.fillText(cleanText, target.width / 2, target.height - Math.round(fontSize * 0.85));
    outCtx.restore();
  }

  // JPEG quality 0.95 keeps 8K file sizes fast & browser-friendly (~3-8MB instead of 40MB raw PNG)
  const mimeType = tier === '8k' ? 'image/jpeg' : 'image/png';
  const dataUrl =
    mimeType === 'image/jpeg'
      ? outputCanvas.toDataURL('image/jpeg', 0.95)
      : outputCanvas.toDataURL('image/png');

  return {
    dataUrl,
    mimeType,
    width: target.width,
    height: target.height,
  };
}
