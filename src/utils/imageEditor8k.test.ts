import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyWarmthAndSharpnessToPixels,
  buildCssFilterString,
  computeCropRect,
  computeTargetDimensions,
  DEFAULT_EDIT_ADJUSTMENTS,
  getResolutionBadge,
  parseAiEditSuggestion,
} from './imageEditor8k';

test('computes true 8K dimensions while preserving aspect ratios and rotation', () => {
  assert.deepEqual(computeTargetDimensions(1920, 1080, '8k', 0, 'original'), {
    width: 7680,
    height: 4320,
  });
  assert.deepEqual(computeTargetDimensions(1080, 1920, '8k', 0, 'original'), {
    width: 4320,
    height: 7680,
  });
  assert.deepEqual(computeTargetDimensions(1920, 1080, '8k', 90, 'original'), {
    width: 4320,
    height: 7680,
  });
  assert.deepEqual(computeTargetDimensions(1000, 1000, '8k', 0, '16:9'), {
    width: 7680,
    height: 4320,
  });
  assert.deepEqual(computeTargetDimensions(1200, 900, '4k', 0, 'original'), {
    width: 3840,
    height: 2880,
  });
});

test('computes centered crop rectangles and resolution badges accurately', () => {
  assert.deepEqual(computeCropRect(1600, 1200, '1:1'), {
    sx: 200,
    sy: 0,
    sw: 1200,
    sh: 1200,
  });
  assert.equal(getResolutionBadge(7680, 4320), '8K UHD');
  assert.equal(getResolutionBadge(3840, 2160), '4K UHD');
  assert.equal(getResolutionBadge(2560, 1440), '2K QHD');
  assert.equal(getResolutionBadge(1280, 720), 'HD');
  assert.equal(getResolutionBadge(800, 600), 'SD');
});

test('builds CSS filter string and clamps AI edit suggestions safely', () => {
  const filter = buildCssFilterString({
    ...DEFAULT_EDIT_ADJUSTMENTS,
    brightness: 115,
    contrast: 120,
    saturation: 130,
    grayscale: 20,
  });
  assert.equal(
    filter,
    'brightness(115%) contrast(120%) saturate(130%) grayscale(20%)',
  );

  const parsed = parseAiEditSuggestion({
    brightness: 999,
    contrast: 125,
    warmth: -100,
    sharpness: 65,
    presetId: 'cinematic-8k',
  });
  assert.deepEqual(parsed, {
    brightness: 150,
    contrast: 125,
    warmth: -45,
    sharpness: 65,
    presetId: 'cinematic-8k',
  });
});

test('applies pixel warmth and sharpening within valid 0..255 channel bounds', () => {
  const pixels = new Uint8ClampedArray([
    100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100, 255,
    100, 100, 100, 255, 200, 150, 100, 255, 100, 100, 100, 255,
    100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100, 255,
  ]);
  applyWarmthAndSharpnessToPixels(pixels, 3, 3, 20, 60);
  // Center pixel red boosted (warmth + sharpen) and blue reduced (warmth)
  const centerIdx = (1 * 3 + 1) * 4;
  assert.ok(pixels[centerIdx] > 200);
  assert.ok(pixels[centerIdx + 2] < 100);
  assert.equal(pixels[centerIdx + 3], 255);
});
