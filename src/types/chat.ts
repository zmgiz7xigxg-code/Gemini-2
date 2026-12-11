export interface GroundingSource {
  title: string;
  url: string;
}

export interface ImageAttachment {
  id: string;
  dataUrl: string;
  mimeType: string;
  width?: number;
  height?: number;
  name?: string;
}

export interface GalleryPhoto {
  id: string;
  name: string;
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  createdAt: string;
  source: 'camera' | 'upload' | 'edited-8k';
  resolutionLabel: string;
  editSummary?: string;
}

export interface AssistantDefinition {
  assistantName: string;
  presetId: 'universal-google' | 'encyclopedic-teacher' | 'coding-architect' | 'photo-director' | 'custom';
  customInstructions: string;
  alwaysUseGoogleSearch: boolean;
  answerAllTopics: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  attachments?: ImageAttachment[];
  sources?: GroundingSource[];
  usedSearch?: boolean;
  thinkingMode?: 'fast' | 'deep';
  studioMode?: StudioMode;
  estimatedTokens?: number;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface LocalProfile {
  name: string;
  email: string;
}

export type ActiveView = 'chat' | 'gallery';
export type ThinkingMode = 'fast' | 'deep';
export type StudioMode = 'chat' | 'code' | 'game';
export type UILanguageCode = 'ar' | 'en' | 'fr' | 'es' | 'de' | 'tr' | 'zh' | 'hi';
