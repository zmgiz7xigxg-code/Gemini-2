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

                        
