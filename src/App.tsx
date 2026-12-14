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
    messages: new Array<ChatMessage>(),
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
    const saved = readStorage<Conversation[]>(STORAGE_KEYS.conversations, new Array<Conversation>());
    return saved.length > 0 ? saved : new Array<Conversation>(createEmptyConversation());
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
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>(() => new Array<GalleryPhoto>());
  const [pendingAttachments, setPendingAttachments] = useState<ImageAttachment[]>(() => new Array<ImageAttachment>());

  const abortControllerRef = useRef<AbortController | null>(null);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? conversations.at(0);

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
    setConversations((prev) => new Array<Conversation>(fresh, ...prev));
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
        return new Array<Conversation>(fresh);
      }
      if (activeConversationId === id && filtered.at(0)) {
        setActiveConversationId(filtered.at(0)!.id);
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
    _titleForLedger: string,
    modeOverride?: StudioMode,
  ) => {
    const effectiveStudioMode = modeOverride ?? studioMode;
    setIsLoading(true);
    setErrorMessage(null);
    const assistantMsgId = `msg-${Date.now()}-ai`;
    let hasInsertedAssistant = false;
    let streamedText = '';
    let finalSources: GroundingSource[] = new Array<GroundingSource>();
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
  const rawText = await response.text().catch(() => '');
  let errorMsg = 'حدث خطأ أثناء الاتصال بالخدمة.';
  try {
    const errBody = JSON.parse(rawText) as { error?: string; message?: string };
    errorMsg = errBody.error || errBody.message || errorMsg;
  } catch {
    if (rawText && !rawText.trim().startsWith('<')) {
      errorMsg = rawText.slice(0, 150);
    }
  }
  throw new Error(errorMsg);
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
          if (!event) continue;

          if (event.type === 'chunk' && event.text) {
            streamedText += event.text;
            if (!hasInsertedAssistant) {
              hasInsertedAssistant = true;
              const initialMsg: ChatMessage = {
                id: assistantMsgId,
                role: 'assistant',
                content: streamedText,
                createdAt: new Date().toISOString(),
                sources: new Array<GroundingSource>(),
                usedSearch: useSearch && effectiveStudioMode === 'chat',
                thinkingMode,
                studioMode: effectiveStudioMode,
              };
              setConversations((prev) =>
                prev.map((conv) =>
                  conv.id === targetConvId
                    ? {
                        ...conv,
                        messages: new Array<ChatMessage>(...conv.messages, initialMsg),
                        updatedAt: new Date().toISOString(),
                      }
                    : conv,
                ),
              );
            } else {
              const latestText = streamedText;
              setConversations((prev) =>
                prev.map((conv) =>
                  conv.id === targetConvId
                    ? {
                        ...conv,
                        messages: conv.messages.map((m) =>
                          m.id === assistantMsgId ? { ...m, content: latestText } : m,
                        ),
                        updatedAt: new Date().toISOString(),
                      }
                    : conv,
                ),
              );
            }
          } else if (event.type === 'done') {
            finalSources = event.sources ?? new Array<GroundingSource>();
            finalTokens =
              event.estimatedTokens ?? Math.max(100, Math.ceil(streamedText.length / 4));
            setConversations((prev) =>
              prev.map((conv) =>
                conv.id === targetConvId
                  ? {
                      ...conv,
                      messages: conv.messages.map((m) =>
                        m.id === assistantMsgId
                          ? { ...m, sources: finalSources, estimatedTokens: finalTokens }
                          : m,
                      ),
                    }
                  : conv,
              ),
            );
          } else if (event.type === 'error') {
            throw new Error(event.error || 'تعذر إتمام الرد.');
          }
        }
      }

      if (!streamedText.trim()) {
        throw new Error('لم يتمكن النموذج من توليد رد نصي لهذه الرسالة.');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (hasInsertedAssistant && !streamedText.trim()) {
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === targetConvId
              ? { ...conv, messages: conv.messages.filter((m) => m.id !== assistantMsgId) }
              : conv,
          ),
        );
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذر الاتصال بخادم Gmini 2.',
      );
    } finally {
      abortControllerRef.current = null;
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (
    prompt: string,
    modeOverride?: StudioMode,
    attachmentsOverride?: ImageAttachment[],
  ) => {
    if (!activeConversation || isLoading) return;
    if (modeOverride) {
      setStudioMode(modeOverride);
    }

    const usedAttachments = attachmentsOverride ?? pendingAttachments;
    if (!attachmentsOverride && pendingAttachments.length > 0) {
      setPendingAttachments(new Array<ImageAttachment>());
    }

    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: prompt,
      createdAt: new Date().toISOString(),
      attachments: usedAttachments.length > 0 ? usedAttachments : undefined,
    };

    const nextTitle =
      activeConversation.messages.length === 0
        ? deriveConversationTitle(prompt)
        : activeConversation.title;

    const nextMessages = new Array<ChatMessage>(...activeConversation.messages, userMessage);

    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === activeConversation.id
          ? {
              ...conv,
              title: nextTitle,
              messages: nextMessages,
              updatedAt: new Date().toISOString(),
            }
          : conv,
      ),
    );

    await requestAssistantReply(activeConversation.id, nextMessages, nextTitle, modeOverride);
  };

  const handleSaveGalleryPhoto = async (photo: GalleryPhoto) => {
    await saveGalleryPhoto(photo);
    setGalleryPhotos((prev) => new Array<GalleryPhoto>(photo, ...prev.filter((p) => p.id !== photo.id)));

    const attachment: ImageAttachment = {
      id: `att-${photo.id}`,
      dataUrl: photo.dataUrl,
      mimeType: photo.mimeType,
      width: photo.width,
      height: photo.height,
      name: photo.name,
    };
    setPendingAttachments((prev) => new Array<ImageAttachment>(...prev.slice(-3), attachment));
    setActiveView('chat');
    setIsCameraOpen(false);
  };

  const handleUploadGalleryPhotos = async (photos: GalleryPhoto[]) => {
    for (const p of photos) {
      await saveGalleryPhoto(p);
    }
    setGalleryPhotos((prev) => {
      const ids = new Set(photos.map((p) => p.id));
      return new Array<GalleryPhoto>(...photos, ...prev.filter((p) => !ids.has(p.id)));
    });
  };

  const handleDeleteGalleryPhoto = async (id: string) => {
    await deleteGalleryPhoto(id);
    setGalleryPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const handleAskAiWithPhoto = (photo: GalleryPhoto) => {
    const attachment: ImageAttachment = {
      id: `att-${photo.id}`,
      dataUrl: photo.dataUrl,
      mimeType: photo.mimeType,
      width: photo.width,
      height: photo.height,
      name: photo.name,
    };
    setPendingAttachments((prev) => new Array<ImageAttachment>(...prev.slice(-3), attachment));
    setActiveView('chat');
    setIsCameraOpen(false);
  };

  const handleRetryLast = async () => {
    if (!activeConversation || isLoading || activeConversation.messages.length === 0) {
      return;
    }
    const last = activeConversation.messages.at(-1);
    if (!last || last.role !== 'user') return;
    await requestAssistantReply(
      activeConversation.id,
      activeConversation.messages,
      activeConversation.title,
    );
  };

  return (
    <main className="flex h-dvh w-full overflow-hidden bg-white text-[#1f1f1f] dark:bg-[#131314] dark:text-[#e3e3e3]">
      <OfflineIndicator uiLanguage={uiLanguage} />

      <Sidebar
        isOpen={isSidebarOpen}
        onCloseMobile={() => {
          if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            setIsSidebarOpen(false);
          }
        }}
        conversations={conversations}
        activeConversationId={activeConversation?.id ?? ''}
        activeView={activeView}
        studioMode={studioMode}
        onSelectView={setActiveView}
        onSelectStudioMode={(mode) => {
          setStudioMode(mode);
          setActiveView('chat');
        }}
        onSelectConversation={(id) => {
          setActiveConversationId(id);
          setErrorMessage(null);
        }}
        onNewChat={() => handleNewChat()}
        onDeleteConversation={handleDeleteConversation}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        uiLanguage={uiLanguage}
        onChangeLanguage={setUiLanguage}
        profile={profile}
        onOpenAccount={() => setIsAccountOpen(true)}
        onOpenStandaloneGuide={() => setIsStandaloneOpen(true)}
        onOpenDefinition={() => setIsDefinitionOpen(true)}
        galleryCount={galleryPhotos.length}
      />

      {activeView === 'chat' ? (
        <ChatWorkspace
          messages={activeConversation?.messages ?? new Array<ChatMessage>()}
          isLoading={isLoading}
          errorMessage={errorMessage}
          thinkingMode={thinkingMode}
          onChangeThinkingMode={setThinkingMode}
          studioMode={studioMode}
          onChangeStudioMode={setStudioMode}
          useSearch={useSearch}
          onToggleSearch={() => setUseSearch((prev) => !prev)}
          onSendMessage={handleSendMessage}
          onStopGeneration={handleStopGeneration}
          onRetryLast={handleRetryLast}
          onOpenSidebar={() => setIsSidebarOpen((prev) => !prev)}
          profile={profile}
          onOpenAccount={() => setIsAccountOpen(true)}
          uiLanguage={uiLanguage}
          onChangeLanguage={setUiLanguage}
          onOpenStandaloneGuide={() => setIsStandaloneOpen(true)}
          assistantDefinition={assistantDefinition}
          onOpenDefinition={() => setIsDefinitionOpen(true)}
          onOpenCamera={() => setIsCameraOpen(true)}
          onOpenGallery={() => setActiveView('gallery')}
          pendingAttachments={pendingAttachments}
          onAddPendingAttachments={(items) =>
            setPendingAttachments((prev) => new Array<ImageAttachment>(...prev, ...items).slice(0, 4))
                      }
          onRemovePendingAttachment={(id) =>
            setPendingAttachments((prev) => prev.filter((item) => item.id !== id))
          }
        />
      ) : (
        <PhotoGalleryPanel
          photos={galleryPhotos}
          onUploadPhotos={handleUploadGalleryPhotos}
          onDeletePhoto={handleDeleteGalleryPhoto}
          onOpenCamera={() => setIsCameraOpen(true)}
          onOpenEditor8k={(photo) => setEditingPhoto(photo)}
          onAskAiWithPhoto={handleAskAiWithPhoto}
          onOpenSidebar={() => setIsSidebarOpen((prev) => !prev)}
          uiLanguage={uiLanguage}
        />
      )}

      <AccountModal
        isOpen={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
        profile={profile}
        onSaveProfile={setProfile}
      />

      <AssistantDefinitionModal
        isOpen={isDefinitionOpen}
        onClose={() => setIsDefinitionOpen(false)}
        definition={assistantDefinition}
        onSaveDefinition={setAssistantDefinition}
        uiLanguage={uiLanguage}
      />

      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onSavePhoto={handleSaveGalleryPhoto}
        onOpenEditor8k={(photo) => setEditingPhoto(photo)}
        onAskAiWithPhoto={handleAskAiWithPhoto}
        uiLanguage={uiLanguage}
      />

      <ImageEditor8KModal
        photo={editingPhoto}
        onClose={() => setEditingPhoto(null)}
        onSaveEditedPhoto={handleSaveGalleryPhoto}
        uiLanguage={uiLanguage}
      />

      <StandaloneAppModal
        isOpen={isStandaloneOpen}
        onClose={() => setIsStandaloneOpen(false)}
        uiLanguage={uiLanguage}
      />
    </main>
  );
}
