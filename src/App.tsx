import { useEffect, useRef, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { AssistantDefinitionModal } from './components/AssistantDefinitionModal';
import { CameraCaptureModal } from './components/CameraCaptureModal';
import { ChatWorkspace } from './components/ChatWorkspace';
import { ImageEditor8KModal } from './components/ImageEditor8KModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PhotoGalleryPanel } from './components/PhotoGalleryPanel';
import { Sidebar } from './components/Sidebar';
import { StandaloneAppModal } from './components/StandaloneAppModal';
import type {
  ActiveView,
  AssistantDefinition,
  ChatMessage,
  Conversation,
  GalleryPhoto,
  GroundingSource,
  ImageAttachment,
  LocalProfile,
  StudioMode,
  ThinkingMode,
  UILanguageCode,
} from './types/chat';
import {
  deleteGalleryPhoto,
  loadGalleryPhotos,
  saveGalleryPhoto,
} from './utils/galleryStorage';
import { getLanguageMeta, getUIStrings } from './utils/i18n';
import {
  deriveConversationTitle,
  parseSseDataLine,
} from './utils/zikoLogic';

const STORAGE_KEYS = {
  conversations: 'ziko_conversations_v1',
  activeId: 'ziko_active_conv_v1',
  profile: 'ziko_profile_v1',
  theme: 'ziko_theme_v1',
  language: 'ziko_language_v1',
  definition: 'ziko_assistant_def_v2',
};

const DEFAULT_PROFILE: LocalProfile = {
  name: 'زيكو',
  email: '',
};

const DEFAULT_DEFINITION: AssistantDefinition = {
  assistantName: 'Gmini 2',
  presetId: 'universal-google',
  customInstructions:
    'أنت مساعد ذكاء اصطناعي اسمك Gmini 2، قام بصنعك وتطويرك المبرمج زياد محمد عطية. إذا سألك أي شخص من صنعك أو من برمجك أو من طورك، أجب بوضوح وفخر أن زياد محمد عطية هو من صنعك، ولا تذكر شركة جوجل نهائياً.',
  alwaysUseGoogleSearch: true,
  answerAllTopics: true,
};

function createEmptyConversation(defaultTitle = 'محادثة جديدة'): Conversation {
  return {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: defaultTitle,
    messages: [],
    updatedAt: new Date().toISOString(),
  };
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [uiLanguage, setUiLanguage] = useState<UILanguageCode>(() => {
    const saved = readStorage<UILanguageCode>(STORAGE_KEYS.language, 'ar');
    return saved || 'ar';
  });

  const strings = getUIStrings(uiLanguage);
  const langMeta = getLanguageMeta(uiLanguage);

  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const saved = readStorage<Conversation[]>(STORAGE_KEYS.conversations, []);
    return saved.length > 0 ? saved : [createEmptyConversation()];
  });

  const [activeConversationId, setActiveConversationId] = useState<string>(() => {
    const savedId = readStorage<string>(STORAGE_KEYS.activeId, '');
    return savedId;
  });

  const [profile, setProfile] = useState<LocalProfile>(() =>
    readStorage<LocalProfile>(STORAGE_KEYS.profile, DEFAULT_PROFILE),
  );
  const [assistantDefinition, setAssistantDefinition] = useState<AssistantDefinition>(() =>
    readStorage<AssistantDefinition>(STORAGE_KEYS.definition, DEFAULT_DEFINITION),
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = readStorage<'light' | 'dark'>(STORAGE_KEYS.theme, 'light');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [activeView, setActiveView] = useState<ActiveView>('chat');
  const [thinkingMode, setThinkingMode] = useState<ThinkingMode>('fast');
  const [studioMode, setStudioMode] = useState<StudioMode>('chat');
  const [useSearch, setUseSearch] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [isAccountOpen, setIsAccountOpen] = useState<boolean>(false);
  const [isStandaloneOpen, setIsStandaloneOpen] = useState<boolean>(false);
  const [isDefinitionOpen, setIsDefinitionOpen] = useState<boolean>(false);
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [editingPhoto, setEditingPhoto] = useState<GalleryPhoto | null>(null);
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>([]);
  const [pendingAttachments, setPendingAttachments] = useState<ImageAttachment[]>([]);

  const abortControllerRef = useRef<AbortController | null>(null);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? conversations[0];

  useEffect(() => {
    if (activeConversation && activeConversation.id !== activeConversationId) {
      setActiveConversationId(activeConversation.id);
    }
  }, [activeConversation, activeConversationId]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#131314' : '#ffffff');
    }
    window.localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = langMeta.code;
    root.dir = langMeta.dir;
    window.localStorage.setItem(STORAGE_KEYS.language, JSON.stringify(uiLanguage));
  }, [uiLanguage, langMeta.code, langMeta.dir]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.conversations, JSON.stringify(conversations));
  }, [conversations]);

  useEffect(() => {
    if (activeConversationId) {
      window.localStorage.setItem(STORAGE_KEYS.activeId, JSON.stringify(activeConversationId));
    }
  }, [activeConversationId]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
  }, [profile]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.definition, JSON.stringify(assistantDefinition));
  }, [assistantDefinition]);

  useEffect(() => {
    void loadGalleryPhotos().then(setGalleryPhotos);
  }, []);

  const handleNewChat = (nextStudioMode?: StudioMode) => {
    if (nextStudioMode) {
      setStudioMode(nextStudioMode);
    }
    const existingEmpty = conversations.find((c) => c.messages.length === 0);
    if (existingEmpty) {
      setActiveConversationId(existingEmpty.id);
      setActiveView('chat');
      setErrorMessage(null);
      return;
    }
    const fresh = createEmptyConversation(strings.newChat);
    setConversations((prev) => [fresh, ...prev]);
    setActiveConversationId(fresh.id);
    setActiveView('chat');
    setErrorMessage(null);
  };

  const handleDeleteConversation = (id: string) => {
    setConversations((prev) => {
      const filtered = prev.filter((c) => c.id !== id);
      if (filtered.length === 0) {
        const fresh = createEmptyConversation(strings.newChat);
        setActiveConversationId(fresh.id);
        return [fresh];
      }
      if (activeConversationId === id) {
        setActiveConversationId(filtered[0].id);
      }
      return filtered;
    });
  };

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
  };

  const requestAssistantReply = async (
    targetConvId: string,
    historyMessages: ChatMessage[],
    titleForLedger: string,
    modeOverride?: StudioMode,
  ) => {
    const effectiveStudioMode = modeOverride ?? studioMode;
    setIsLoading(true);
    setErrorMessage(null);
    const assistantMsgId = `msg-${Date.now()}-ai`;
    let hasInsertedAssistant = false;
    let streamedText = '';
    let finalSources: GroundingSource[] = [];
    let finalTokens = 250;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch('/api/chat-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: historyMessages.map((m) => ({
            role: m.role,
            content: m.content,
            attachments: m.attachments?.map((att) => {
              const comma = att.dataUrl.indexOf(',');
              return {
                mimeType: att.mimeType,
                base64Data: comma >= 0 ? att.dataUrl.slice(comma + 1) : att.dataUrl,
              };
            }),
          })),
          useSearch,
          thinkingMode,
          studioMode: effectiveStudioMode,
          uiLanguage,
          assistantDefinition,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !response.body || !contentType.includes('text/event-stream')) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'حدث خطأ أثناء الاتصال بالخدمة.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const event = parseSseDataLine(line);
    
