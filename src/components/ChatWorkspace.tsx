import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Camera,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  Languages,
  Loader2,
  Menu,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Square,
  User,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AssistantDefinition,
  ChatMessage,
  ImageAttachment,
  LocalProfile,
  StudioMode,
  ThinkingMode,
  UILanguageCode,
} from '../types/chat';
import { getUIStrings, isRtlLanguage, SUPPORTED_LANGUAGES } from '../utils/i18n';
import { sanitizeExternalUrl } from '../utils/zikoLogic';
import { MarkdownRenderer } from './MarkdownRenderer';
import { PWAInstallButton } from './PWAInstallButton';
import { VoiceRecorderControls } from './VoiceRecorderControls';
import { ZikoEmblem } from './ZikoEmblem';

interface ChatWorkspaceProps {
  messages: ChatMessage[];
  isLoading: boolean;
  errorMessage: string | null;
  thinkingMode: ThinkingMode;
  onChangeThinkingMode: (mode: ThinkingMode) => void;
  studioMode: StudioMode;
  onChangeStudioMode: (mode: StudioMode) => void;
  useSearch: boolean;
  onToggleSearch: () => void;
  onSendMessage: (
    prompt: string,
    modeOverride?: StudioMode,
    attachmentsOverride?: ImageAttachment[],
  ) => void;
  onStopGeneration: () => void;
  onRetryLast: () => void;
  onOpenSidebar: () => void;
  profile: LocalProfile;
  onOpenAccount: () => void;
  uiLanguage: UILanguageCode;
  onChangeLanguage: (lang: UILanguageCode) => void;
  onOpenStandaloneGuide: () => void;
  assistantDefinition: AssistantDefinition;
  onOpenDefinition: () => void;
  onOpenCamera: () => void;
  onOpenGallery: () => void;
  pendingAttachments: ImageAttachment[];
  onAddPendingAttachments: (attachments: ImageAttachment[]) => void;
  onRemovePendingAttachment: (id: string) => void;
}

export function ChatWorkspace({
  messages,
  isLoading,
  errorMessage,
  thinkingMode,
  onChangeThinkingMode,
  studioMode,
  onChangeStudioMode,
  useSearch,
  onToggleSearch,
  onSendMessage,
  onStopGeneration,
  onRetryLast,
  onOpenSidebar,
  profile,
  onOpenAccount,
  uiLanguage,
  onChangeLanguage,
  onOpenStandaloneGuide,
  assistantDefinition,
  onOpenDefinition,
  onOpenCamera,
  onOpenGallery,
  pendingAttachments,
  onAddPendingAttachments,
  onRemovePendingAttachment,
}: ChatWorkspaceProps) {
  const strings = getUIStrings(uiLanguage);
  const isRtl = isRtlLanguage(uiLanguage);
  const [inputValue, setInputValue] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = inputValue.trim();
    if ((!trimmed && pendingAttachments.length === 0) || isLoading) return;
    const effectivePrompt =
      trimmed ||
      (uiLanguage === 'ar'
        ? 'صف هذه الصورة وحلل محتواها بالتفصيل.'
        : 'Describe and analyze this image in detail.');
    setInputValue('');
    setVoiceError(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    onSendMessage(effectivePrompt);
  };

  const handleComposerFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const loaded = await Promise.all(
      files.slice(0, 4).map(
        (file) =>
          new Promise<ImageAttachment | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl = typeof reader.result === 'string' ? reader.result : '';
              if (!dataUrl) {
                resolve(null);
                return;
              }
              resolve({
                id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                dataUrl,
                mimeType: file.type || 'image/jpeg',
                name: file.name,
              });
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          }),
      ),
    );
    const valid = loaded.filter((item): item is ImageAttachment => item !== null);
    if (valid.length > 0) {
      onAddPendingAttachments(valid);
    }
    e.target.value = '';
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const stopAudioPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setSpeakingId(null);
  };

  const handleToggleSpeak = async (id: string, text: string) => {
    if (speakingId === id) {
      stopAudioPlayback();
      return;
    }

    stopAudioPlayback();
    setVoiceError(null);
    setLoadingTtsId(id);

    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const payload = (await response.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!response.ok || !payload.audioBase64) {
        throw new Error(payload.error || 'Unable to play audio.');
      }

      const audio = new Audio(
        `data:${payload.mimeType || 'audio/wav'};base64,${payload.audioBase64}`,
      );
      audioRef.current = audio;
      setSpeakingId(id);
      audio.onended = () => {
        setSpeakingId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setSpeakingId(null);
        audioRef.current = null;
        setVoiceError('Browser failed to play generated audio.');
      };
      await audio.play();
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Unable to generate audio.');
    } finally {
      setLoadingTtsId(null);
    }
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-white dark:bg-[#131314]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#eceff3] px-3 sm:px-4 dark:border-[#242628]">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0 rounded-lg p-2 text-[#444746] transition-colors hover:bg-[#f0f4f9] dark:text-[#c4c7c5] dark:hover:bg-[#1e1f20]"
            aria-label="Toggle sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>

          <span className="text-[16px] font-bold tracking-tight text-[#1f1f1f] whitespace-nowrap shrink-0 sm:text-[17px] dark:text-[#e3e3e3]">
            {strings.appName}
          </span>

          <div
            role="group"
            aria-label="Speed and reasoning mode"
            className="hidden md:flex items-center gap-1 rounded-xl bg-[#f0f4f9] p-1 dark:bg-[#1e1f20]"
          >
            <button
              type="button"
              onClick={() => onChangeThinkingMode('fast')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                thinkingMode === 'fast'
                  ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#2d2f31] dark:text-white'
                  : 'text-[#5f6368] hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-white'
              }`}
            >
              {strings.fastMode}
            </button>
            <button
              type="button"
              onClick={() => onChangeThinkingMode('deep')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                thinkingMode === 'deep'
                  ? 'bg-white text-[#1f1f1f] shadow-xs dark:bg-[#2d2f31] dark:text-white'
                  : 'text-[#5f6368] hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-white'
              }`}
            >
              {strings.deepMode}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenDefinition}
            aria-label={strings.definitionNav}
            title={assistantDefinition.assistantName || strings.appName}
            className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#d3e3fd] bg-[#f4f8fe] px-2.5 py-1.5 text-xs font-semibold text-[#0b57d0] transition-colors hover:bg-[#e4eefc] whitespace-nowrap shrink-0 dark:border-[#2d3b55] dark:bg-[#172130] dark:text-[#8ab4f8] dark:hover:bg-[#212f45]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{strings.googleConnectedBadge}</span>
          </button>

          <div className="hidden md:flex items-center gap-1.5 rounded-xl border border-[#e0e3e7] bg-white px-2.5 py-1.5 dark:border-[#333537] dark:bg-[#1e1f20]">
            <Languages className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
            <label htmlFor="header-lang-select" className="sr-only">
              Language
            </label>
            <select
              id="header-lang-select"
              value={uiLanguage}
              onChange={(e) => onChangeLanguage(e.target.value as UILanguageCode)}
              className="cursor-pointer bg-transparent text-xs font-semibold text-[#1f1f1f] focus:outline-none dark:text-[#e3e3e3]"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code} className="dark:bg-[#1e1f20]">
                  {lang.nativeName}
                </option>
              ))}
            </select>
          </div>

          <PWAInstallButton
            label={strings.installAppBtn}
            onOpenStandaloneGuide={onOpenStandaloneGuide}
          />

          <button
            type="button"
            onClick={onOpenAccount}
            aria-label={profile.name || strings.accountDefault}
            className="inline-flex min-h-[36px] items-center gap-2 rounded-xl border border-[#e0e3e7] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1f1f1f] transition-colors hover:bg-[#f0f4f9] whitespace-nowrap shrink-0 dark:border-[#333537] dark:bg-[#1e1f20] dark:text-[#e3e3e3] dark:hover:bg-[#282a2c]"
          >
            <User className="h-3.5 w-3.5 text-[#1a73e8] dark:text-[#8ab4f8]" />
            <span className="hidden sm:inline max-w-[96px] truncate">
              {profile.name || strings.accountDefault}
            </span>
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-3xl flex-col justify-center py-6">
            <div className="mb-8 space-y-3">
              <div className="flex items-center gap-3">
                <ZikoEmblem size={36} />
                <h1 className="bg-gradient-to-l from-[#1a73e8] via-[#4285f4] to-[#7c5cff] bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-4xl">
                  {strings.welcomeGreeting(profile.name || strings.accountDefault)}
                </h1>
              </div>
              <p className="text-base font-medium text-[#5f6368] sm:text-lg dark:text-[#9aa0a6]">
                {strings.welcomeSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {strings.suggestions.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onSendMessage(item.prompt, item.mode)}
                  className="flex flex-col items-start gap-2 rounded-2xl border border-[#e0e3e7] bg-[#f8fafd] p-4 text-start transition-colors hover:bg-[#eef3fa] dark:border-[#2d2f31] dark:bg-[#1e1f20] dark:hover:bg-[#282a2c]"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                      {item.title}
                    </span>
                    <span className="text-[11px] font-semibold text-[#1a73e8] dark:text-[#8ab4f8]">
                      {item.badge}
                    </span>
                  </div>
                  <span className="line-clamp-2 text-xs leading-relaxed text-[#5f6368] dark:text-[#9aa0a6]">
                    {item.prompt}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 pb-4">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-start">
                    <div
                      dir="auto"
                      className="max-w-[85%] space-y-2.5 rounded-3xl bg-[#f0f4f9] px-5 py-3.5 text-[15px] leading-7 text-[#1f1f1f] dark:bg-[#282a2c] dark:text-[#e3e3e3]"
                    >
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {msg.attachments.map((att) => (
                            <img
                              key={att.id}
                              src={att.dataUrl}
                              alt={att.name || 'صورة مرفقة'}
                              className="max-h-48 rounded-2xl border border-[#dfe3ea] object-cover dark:border-[#3c4043]"
                            />
                          ))}
                        </div>
                      )}
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex items-start gap-3.5">
                  <div className="mt-1 shrink-0">
                    <ZikoEmblem size={24} />
                  </div>
                  <div dir="auto" className="min-w-0 flex-1 space-y-3">
                    <MarkdownRenderer content={msg.content} uiLanguage={uiLanguage} />

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="border-t border-[#eceff3] pt-3 dark:border-[#282a2c]">
                        <p className="mb-2 text-xs font-semibold text-[#5f6368] dark:text-[#9aa0a6]">
                          {strings.webSources}
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                          {msg.sources.map((src) => {
                            const safeUrl = sanitizeExternalUrl(src.url);
                            if (!safeUrl) return null;
                            return (
                              <a
                                key={safeUrl}
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#1a73e8] hover:underline dark:text-[#8ab4f8]"
                              >
                                <span className="max-w-[200px] truncate">{src.title}</span>
                                <ExternalLink className="h-3 w-3 shrink-0" />
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(msg.id, msg.content)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors hover:bg-[#f0f4f9] hover:text-[#1f1f1f] dark:hover:bg-[#1e1f20] dark:hover:text-white"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedId === msg.id ? strings.copiedReply : strings.copyReply}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleSpeak(msg.id, msg.content)}
                        disabled={loadingTtsId === msg.id}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors hover:bg-[#f0f4f9] hover:text-[#1f1f1f] disabled:opacity-50 dark:hover:bg-[#1e1f20] dark:hover:text-white"
                      >
                        {loadingTtsId === msg.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : speakingId === msg.id ? (
                          <Square className="h-3 w-3 fill-current text-[#1a73e8] dark:text-[#8ab4f8]" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                        <span>{speakingId === msg.id ? strings.stopAudio : strings.listenReply}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex items-start gap-3.5" aria-live="polite">
                <div className="mt-1 shrink-0 animate-spin" style={{ animationDuration: '3s' }}>
                  <ZikoEmblem size={24} />
                </div>
                <div className="space-y-2 pt-1.5">
                  <p className="text-sm font-medium text-[#5f6368] dark:text-[#9aa0a6]">
                    {strings.thinkingLabel}
                  </p>
                  <div className="h-2.5 w-64 rounded-full bg-[#eef2f7] dark:bg-[#282a2c]" />
                  <div className="h-2.5 w-48 rounded-full bg-[#eef2f7] dark:bg-[#282a2c]" />
                </div>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              >
                <span>{errorMessage}</span>
                <button
                  type="button"
                  onClick={onRetryLast}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{strings.retryBtn}</span>
                </button>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </main>

      <div className="shrink-0 bg-white px-3 pt-1.5 pb-3 sm:px-6 sm:pb-4 dark:bg-[#131314]">
        {voiceError && (
          <div
            role="alert"
            className="mx-auto mb-2 flex max-w-3xl items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <span>{voiceError}</span>
            <button
              type="button"
              onClick={() => setVoiceError(null)}
              className="shrink-0 text-xs underline"
            >
              ×
            </button>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="mx-auto max-w-3xl rounded-3xl border border-[#dfe3ea] bg-[#f0f4f9] px-4 py-2.5 transition-shadow focus-within:border-[#1a73e8] focus-within:ring-1 focus-within:ring-[#1a73e8] dark:border-[#333537] dark:bg-[#1e1f20] dark:focus-within:border-[#8ab4f8] dark:focus-within:ring-[#8ab4f8]"
        >
          {pendingAttachments.length > 0 && (
            <div className="mb-2.5 flex flex-wrap gap-2 border-b border-[#dfe3ea] pb-2.5 dark:border-[#333537]">
              {pendingAttachments.map((att) => (
                <div key={att.id} className="relative">
                  <img
                    src={att.dataUrl}
                    alt={att.name || 'صورة مرفقة'}
                    className="h-16 w-16 rounded-xl border border-[#d0d5dd] object-cover dark:border-[#3c4043]"
                  />
                  <button
                    type="button"
                    onClick={() => onRemovePendingAttachment(att.id)}
                    aria-label={uiLanguage === 'ar' ? 'إزالة الصورة المرفقة' : 'Remove attached photo'}
                    className="absolute -top-1.5 -end-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#1f1f1f] text-white shadow-sm hover:bg-black dark:bg-[#e3e3e3] dark:text-[#131314]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleComposerFilesSelected}
            className="hidden"
          />

          <label htmlFor="ziko-prompt-input" className="sr-only">
            {strings.composerPlaceholder}
          </label>
          <textarea
            id="ziko-prompt-input"
            ref={textareaRef}
            rows={1}
            dir={inputValue.trim() ? 'auto' : isRtl ? 'rtl' : 'ltr'}
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
            }}
            onKeyDown={handleKeyDown}
            placeholder={strings.composerPlaceholder}
            className="max-h-40 w-full resize-none bg-transparent text-[15px] leading-6 text-[#1f1f1f] placeholder:text-[#5f6368] focus:outline-none dark:text-[#e3e3e3] dark:placeholder:text-[#9aa0a6]"
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <div
                role="group"
                aria-label="Studio mode"
                className="inline-flex items-center gap-0.5 rounded-xl bg-white/80 p-0.5 dark:bg-[#131314]"
              >
                <button
                  type="button"
                  onClick={() => onChangeStudioMode('chat')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    studioMode === 'chat'
                      ? 'bg-[#d3e3fd] text-[#041e49] dark:bg-[#283347] dark:text-[#d3e3fd]'
                      : 'text-[#5f6368] hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-white'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>{strings.modeChat}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStudioMode('code')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    studioMode === 'code'
                      ? 'bg-[#d3e3fd] text-[#041e49] dark:bg-[#283347] dark:text-[#d3e3fd]'
                      : 'text-[#5f6368] hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-white'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>{strings.modeCode}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStudioMode('game')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    studioMode === 'game'
                      ? 'bg-[#d3e3fd] text-[#041e49] dark:bg-[#283347] dark:text-[#d3e3fd]'
                      : 'text-[#5f6368] hover:text-[#1f1f1f] dark:text-[#9aa0a6] dark:hover:text-white'
                  }`}
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  <span>{strings.modeGame}</span>
                </button>
              </div>

              {studioMode === 'chat' && (
                <button
                  type="button"
                  onClick={onToggleSearch}
                  aria-pressed={useSearch}
                  className={`hidden sm:inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    useSearch
                      ? 'bg-[#d3e3fd] text-[#041e49] dark:bg-[#283347] dark:text-[#d3e3fd]'
                      : 'text-[#5f6368] hover:bg-[#e1e6ed] dark:text-[#9aa0a6] dark:hover:bg-[#2d2f31]'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>{useSearch ? strings.searchOn : strings.searchOff}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onChangeThinkingMode(thinkingMode === 'fast' ? 'deep' : 'fast')}
                className="md:hidden inline-flex items-center rounded-xl bg-[#e7ecf2] px-2.5 py-1 text-xs font-semibold text-[#1f1f1f] transition-colors whitespace-nowrap shrink-0 dark:bg-[#282a2c] dark:text-[#e3e3e3]"
              >
                {thinkingMode === 'fast' ? strings.fastMode : strings.deepMode}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenCamera}
                disabled={isLoading}
                aria-label={strings.cameraBtn}
                title={strings.cameraBtn}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-[#d0d5dd] bg-white px-2.5 text-xs font-semibold text-[#1f1f1f] transition-colors hover:bg-[#e8eef6] disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-[#3c4043] dark:bg-[#282a2c] dark:text-[#e3e3e3] dark:hover:bg-[#333537]"
              >
                <Camera className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
                <span className="hidden sm:inline">{strings.cameraBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={isLoading}
                aria-label={strings.attachPhotoBtn}
                title={strings.attachPhotoBtn}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-[#d0d5dd] bg-white px-2.5 text-xs font-semibold text-[#1f1f1f] transition-colors hover:bg-[#e8eef6] disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-[#3c4043] dark:bg-[#282a2c] dark:text-[#e3e3e3] dark:hover:bg-[#333537]"
              >
                <ImagePlus className="h-4 w-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
              </button>

              <button
                type="button"
                onClick={onOpenGallery}
                aria-label={strings.galleryBtn}
                title={strings.galleryBtn}
                className="hidden sm:inline-flex h-9 items-center gap-1 rounded-full border border-[#d0d5dd] bg-white px-2.5 text-xs font-semibold text-[#1f1f1f] transition-colors hover:bg-[#e8eef6] whitespace-nowrap shrink-0 dark:border-[#3c4043] dark:bg-[#282a2c] dark:text-[#e3e3e3] dark:hover:bg-[#333537]"
              >
                <ImageIcon className="h-4 w-4 text-[#7c5cff] dark:text-[#a8c7fa]" />
                <span>{strings.galleryBtn}</span>
              </button>

              <VoiceRecorderControls
                disabled={isLoading}
                label={strings.micLabel}
                onVoiceError={setVoiceError}
                onTranscribed={(transcript) => {
                  setVoiceError(null);
                  onSendMessage(transcript);
                }}
              />

              {isLoading ? (
                <button
                  type="button"
                  onClick={onStopGeneration}
                  aria-label={strings.stopLabel}
                  title={strings.stopLabel}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#1f1f1f] text-white transition-colors hover:bg-black dark:bg-[#e3e3e3] dark:text-[#131314]"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!inputValue.trim() && pendingAttachments.length === 0}
                  aria-label={strings.sendLabel}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#1a73e8] text-white transition-colors hover:bg-[#1557b0] disabled:cursor-not-allowed disabled:bg-[#c4c7c5] disabled:text-white dark:bg-[#8ab4f8] dark:text-[#041e49] dark:hover:bg-[#aecbfa] dark:disabled:bg-[#3c4043] dark:disabled:text-[#9aa0a6]"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </form>
        <p className="mx-auto mt-1.5 max-w-3xl text-center text-[11px] text-[#5f6368] dark:text-[#9aa0a6]">
          {strings.disclaimer}
        </p>
      </div>
    </div>
  );
}
