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
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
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
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
    setLoadingTtsId(null);
  };

  const handleToggleSpeak = (id: string, text: string) => {
    if (speakingId === id) {
      stopAudioPlayback();
      return;
    }

    stopAudioPlayback();
    setVoiceError(null);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceError(
        uiLanguage === 'ar'
          ? 'متصفحك لا يدعم ميزة القراءة الصوتية.'
          : 'Your browser does not support speech synthesis.',
      );
      return;
    }

    try {
      const cleanText = text
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/[#*_`~>-]/g, ' ')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();

      if (!cleanText) return;

      const utterance = new SpeechSynthesisUtterance(cleanText);
      const isArabic = /[\u0600-\u06FF]/.test(cleanText);
      utterance.lang = isArabic ? 'ar-SA' : 'en-US';
      utterance.rate = 1;

      utterance.onstart = () => {
        setSpeakingId(id);
        setLoadingTtsId(null);
      };
      utterance.onend = () => {
        setSpeakingId(null);
      };
      utterance.onerror = () => {
        setSpeakingId(null);
        setLoadingTtsId(null);
      };

      setSpeakingId(id);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeakingId(null);
      setVoiceError(
        uiLanguage === 'ar' ? 'تعذر تشغيل القراءة الصوتية.' : 'Unable to play audio.',
      );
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
                        
