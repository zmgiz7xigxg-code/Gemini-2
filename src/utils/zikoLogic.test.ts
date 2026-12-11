import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getLanguageMeta,
  getUIStrings,
  isRtlLanguage,
  SUPPORTED_LANGUAGES,
} from './i18n';
import {
  deriveConversationTitle,
  formatRecordingDuration,
  isPreviewableHtmlBlock,
  normalizeAudioMimeType,
  parseSseDataLine,
  sanitizeExternalUrl,
} from './zikoLogic';

test('sanitizes URLs to block non-http schemes', () => {
  assert.equal(sanitizeExternalUrl('https://google.com/search?q=1'), 'https://google.com/search?q=1');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,hi'), null);
});

test('derives concise conversation title accurately', () => {
  assert.equal(deriveConversationTitle('   '), 'محادثة جديدة');
  assert.equal(deriveConversationTitle('اشرح لي الذكاء الاصطناعي ببساطة'), 'اشرح لي الذكاء الاصطناعي ببساطة');
});

test('normalizes audio mime types and formats recording durations', () => {
  assert.equal(normalizeAudioMimeType('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(normalizeAudioMimeType('audio/mp4'), 'audio/mp4');
  assert.equal(normalizeAudioMimeType('application/octet-stream'), 'audio/webm');
  assert.equal(formatRecordingDuration(0), '00:00');
  assert.equal(formatRecordingDuration(65), '01:05');
});

test('detects previewable HTML/SVG blocks and parses SSE lines', () => {
  assert.equal(isPreviewableHtmlBlock('html', '<div>Hello</div>'), true);
  assert.equal(isPreviewableHtmlBlock('python', 'print("hi")'), false);
  assert.equal(isPreviewableHtmlBlock('', '<!DOCTYPE html><html><body></body></html>'), true);
  assert.deepEqual(parseSseDataLine('data: {"type":"chunk","text":"أهلاً"}'), {
    type: 'chunk',
    text: 'أهلاً',
  });
  assert.equal(parseSseDataLine(': keepalive'), null);
});

test('provides complete multilingual UI translations and RTL/LTR direction metadata', () => {
  assert.equal(isRtlLanguage('ar'), true);
  assert.equal(isRtlLanguage('en'), false);
  assert.equal(getLanguageMeta('fr').dir, 'ltr');
  assert.equal(SUPPORTED_LANGUAGES.length >= 8, true);
  for (const lang of SUPPORTED_LANGUAGES) {
    const strings = getUIStrings(lang.code);
    assert.ok(strings.welcomeGreeting('Test').includes('Test'));
    assert.equal(strings.suggestions.length, 4);
  }
});
