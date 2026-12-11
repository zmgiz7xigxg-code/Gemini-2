import {
  Code2,
  Gamepad2,
  Image as ImageIcon,
  Languages,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelRightClose,
  Plus,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import type {
  ActiveView,
  Conversation,
  LocalProfile,
  StudioMode,
  UILanguageCode,
} from '../types/chat';
import { getUIStrings, isRtlLanguage, SUPPORTED_LANGUAGES } from '../utils/i18n';
import { ZikoEmblem } from './ZikoEmblem';

interface SidebarProps {
  isOpen: boolean;
  onCloseMobile: () => void;
  conversations: Conversation[];
  activeConversationId: string;
  activeView: ActiveView;
  studioMode: StudioMode;
  onSelectView: (view: ActiveView) => void;
  onSelectStudioMode: (mode: StudioMode) => void;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  uiLanguage: UILanguageCode;
  onChangeLanguage: (lang: UILanguageCode) => void;
  profile: LocalProfile;
  onOpenAccount: () => void;
  onOpenStandaloneGuide: () => void;
  onOpenDefinition: () => void;
  galleryCount: number;
}

export function Sidebar({
  isOpen,
  onCloseMobile,
  conversations,
  activeConversationId,
  activeView,
  studioMode,
  onSelectView,
  onSelectStudioMode,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  theme,
  onToggleTheme,
  uiLanguage,
  onChangeLanguage,
  profile,
  onOpenAccount,
  onOpenStandaloneGuide,
  onOpenDefinition,
  galleryCount,
}: SidebarProps) {
  const strings = getUIStrings(uiLanguage);
  const isRtl = isRtlLanguage(uiLanguage);

  const sidePositionClasses = isRtl
    ? `right-0 border-l ${isOpen ? 'translate-x-0' : 'translate-x-full lg:hidden'}`
    : `left-0 border-r ${isOpen ? 'translate-x-0' : '-translate-x-full lg:hidden'}`;

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label={strings.appName}
        className={`fixed inset-y-0 z-40 flex w-[280px] shrink-0 flex-col border-[#e0e3e7] bg-[#f0f4f9] transition-transform duration-200 dark:border-[#2d2f31] dark:bg-[#1e1f20] lg:static lg:translate-x-0 ${sidePositionClasses}`}
      >
        <div className="flex h-14 items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <ZikoEmblem size={24} />
            <span className="text-[16px] font-bold tracking-tight text-[#1f1f1f] whitespace-nowrap shrink-0 dark:text-[#e3e3e3]">
              {strings.appName}
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg p-2 text-[#444746] transition-colors hover:bg-[#e1e6ed] dark:text-[#c4c7c5] dark:hover:bg-[#2d2f31] lg:hidden"
            aria-label="Close sidebar"
          >
            {isRtl ? (
              <PanelRightClose className="h-5 w-5" />
            ) : (
              <PanelLeftClose className="h-5 w-5" />
            )}
          </button>
        </div>

        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl bg-[#d3e3fd] px-4 py-2.5 text-sm font-semibold text-[#041e49] transition-colors hover:bg-[#c2d7fa] whitespace-nowrap dark:bg-[#283347] dark:text-[#d3e3fd] dark:hover:bg-[#32405a]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>{strings.newChat}</span>
          </button>
        </div>

        <nav className="space-y-1 px-3 pb-3" aria-label="Workspace sections">
          <button
            type="button"
            onClick={() => {
              onSelectStudioMode('chat');
              onCloseMobile();
            }}
            className={`flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              activeView === 'chat' && studioMode === 'chat'
                ? 'bg-[#e2e7ee] text-[#1f1f1f] dark:bg-[#2d2f31] dark:text-white'
                : 'text-[#444746] hover:bg-[#e7ecf2] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]'
            }`}
          >
            <MessageSquare className="h-4 w-4 shrink-0" />
            <span>{strings.smartChat}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectStudioMode('game');
              onCloseMobile();
            }}
            className={`flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              activeView === 'chat' && studioMode === 'game'
                ? 'bg-[#e2e7ee] text-[#1f1f1f] dark:bg-[#2d2f31] dark:text-white'
                : 'text-[#444746] hover:bg-[#e7ecf2] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]'
            }`}
          >
            <Gamepad2 className="h-4 w-4 shrink-0" />
            <span>{strings.gameMaker}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectStudioMode('code');
              onCloseMobile();
            }}
            className={`flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              activeView === 'chat' && studioMode === 'code'
                ? 'bg-[#e2e7ee] text-[#1f1f1f] dark:bg-[#2d2f31] dark:text-white'
                : 'text-[#444746] hover:bg-[#e7ecf2] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]'
            }`}
          >
            <Code2 className="h-4 w-4 shrink-0" />
            <span>{strings.codeStudio}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectView('gallery');
              onCloseMobile();
            }}
            className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              activeView === 'gallery'
                ? 'bg-[#e2e7ee] text-[#1f1f1f] dark:bg-[#2d2f31] dark:text-white'
                : 'text-[#444746] hover:bg-[#e7ecf2] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]'
            }`}
          >
            <span className="flex min-w-0 items-center gap-3">
              <ImageIcon className="h-4 w-4 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
              <span className="truncate">{strings.galleryNav}</span>
            </span>
            {galleryCount > 0 && (
              <span className="rounded-md bg-[#d3e3fd] px-1.5 py-0.5 text-[11px] font-bold text-[#041e49] tabular-nums dark:bg-[#283347] dark:text-[#d3e3fd]">
                {galleryCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenDefinition();
              onCloseMobile();
            }}
            className="flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#444746] transition-colors hover:bg-[#e7ecf2] whitespace-nowrap dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
            <span className="truncate">{strings.definitionNav}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenStandaloneGuide();
              onCloseMobile();
            }}
            className="flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#0b57d0] transition-colors hover:bg-[#e2ecfc] whitespace-nowrap dark:text-[#8ab4f8] dark:hover:bg-[#243044]"
          >
            <Smartphone className="h-4 w-4 shrink-0" />
            <span className="truncate">{strings.standaloneApp}</span>
          </button>
        </nav>

        <div className="border-t border-[#e0e3e7] px-4 pt-3 pb-1.5 dark:border-[#2d2f31]">
          <h2 className="text-xs font-semibold text-[#5f6368] dark:text-[#9aa0a6]">
            {strings.recentChats}
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-3">
          {conversations.length === 0 ? (
            <p className="px-3 py-2 text-xs text-[#5f6368] dark:text-[#9aa0a6]">
              {strings.noChats}
            </p>
          ) : (
            <ul className="space-y-1">
              {conversations.map((conv) => {
                const isSelected = activeView === 'chat' && conv.id === activeConversationId;
                return (
                  <li key={conv.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        onSelectView('chat');
                        onCloseMobile();
                      }}
                      className={`min-w-0 flex-1 truncate rounded-xl px-3 py-2 text-start text-sm transition-colors ${
                        isSelected
                          ? 'bg-[#e2e7ee] font-medium text-[#1f1f1f] dark:bg-[#2d2f31] dark:text-white'
                          : 'text-[#444746] hover:bg-[#e7ecf2] dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]'
                      }`}
                    >
                      {conv.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conv.id)}
                      aria-label={`Delete ${conv.title}`}
                      className="rounded-lg p-1.5 text-[#5f6368] opacity-70 transition-opacity hover:bg-[#e2e7ee] hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100 dark:text-[#9aa0a6] dark:hover:bg-[#2d2f31] dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-1 border-t border-[#e0e3e7] p-3 dark:border-[#2d2f31]">
          <div className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm text-[#444746] dark:text-[#c4c7c5]">
            <Languages className="h-4 w-4 shrink-0" />
            <label htmlFor="sidebar-lang-select" className="sr-only">
              Language
            </label>
            <select
              id="sidebar-lang-select"
              value={uiLanguage}
              onChange={(e) => onChangeLanguage(e.target.value as UILanguageCode)}
              className="w-full cursor-pointer bg-transparent text-xs font-semibold text-[#1f1f1f] focus:outline-none dark:text-[#e3e3e3]"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code} className="dark:bg-[#1e1f20]">
                  {lang.nativeName}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#444746] transition-colors hover:bg-[#e7ecf2] whitespace-nowrap dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 shrink-0" />
            ) : (
              <Moon className="h-4 w-4 shrink-0" />
            )}
            <span>{theme === 'dark' ? strings.lightMode : strings.darkMode}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAccount}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#444746] transition-colors hover:bg-[#e7ecf2] whitespace-nowrap dark:text-[#c4c7c5] dark:hover:bg-[#282a2c]"
          >
            <UserCircle2 className="h-4 w-4 shrink-0" />
            <span className="truncate">{profile.name || strings.accountDefault}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
