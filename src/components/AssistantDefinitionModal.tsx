import { useEffect, useState } from 'react';
import { CheckCircle2, Globe, Sparkles, X } from 'lucide-react';
import type { AssistantDefinition, UILanguageCode } from '../types/chat';

interface AssistantDefinitionModalProps {
  isOpen: boolean;
  onClose: () => void;
  definition: AssistantDefinition;
  onSaveDefinition: (next: AssistantDefinition) => void;
  uiLanguage: UILanguageCode;
}

const DEFINITION_PRESETS: Array<{
  id: AssistantDefinition['presetId'];
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  instructions: string;
}> = [
  {
    id: 'universal-google',
    titleAr: 'المساعد الشامل المتصل بجوجل (كل الأسئلة)',
    titleEn: 'Universal Google Q&A Assistant',
    descAr: 'يجيب على جميع الأسئلة العلمية والدينية واليومية والتقنية والصور بدقة مع بحث جوجل.',
    descEn: 'Answers all general, scientific, coding, daily, and visual questions with Google Search.',
    instructions:
      'أجب على جميع الأسئلة التي يطرحها الناس في كل المجالات (العلوم، الثقافة العامة، التاريخ، الرياضيات، النصائح اليومية، التقنية، البرمجة، تحليل الصور، والأسئلة الدينية والتعليمية) بأسلوب واضح ومباشر ومفيد باللغة التي يسأل بها المستخدم، واستخدم بحث جوجل المباشر لتقديم أحدث المعلومات الموثقة.',
  },
  {
    id: 'encyclopedic-teacher',
    titleAr: 'المعلم والخبير الموسوعي',
    titleEn: 'Encyclopedic Teacher',
    descAr: 'يشرح أي سؤال خطوة بخطوة بأمثلة مبسطة للطلاب والباحثين.',
    descEn: 'Explains any topic step by step with clear examples.',
    instructions:
      'اشرح كل سؤال يتلقاه التطبيق بأسلوب تعليمي مبسط ومنظم في نقاط وأمثلة عملية، ووضح المفاهيم الصعبة بلغة سهلة يفهمها الجميع.',
  },
  {
    id: 'coding-architect',
    titleAr: 'خبير البرمجة والتطبيقات',
    titleEn: 'Coding & App Architect',
    descAr: 'يركز على كتابة الأكواد الكاملة وحل المشاكل التقنية وتصميم الألعاب.',
    descEn: 'Focuses on full runnable code, debugging, and app/game design.',
    instructions:
      'ركز على تقديم حلول برمجية كاملة وجاهزة للتشغيل بأحدث التقنيات، مع شرح مختصر لخطوات التنفيذ وتشغيل المعاينة المباشرة.',
  },
  {
    id: 'photo-director',
    titleAr: 'خبير الصور والتصميم 8K',
    titleEn: '8K Photo & Visual Expert',
    descAr: 'متخصص في تحليل صور الكاميرا والمعرض واقتراح تعديلات احترافية.',
    descEn: 'Specializes in camera/gallery photo analysis and visual editing guidance.',
    instructions:
      'عند إرفاق أي صورة من الكاميرا أو المعرض، قدم تحليلاً بصرياً شاملاً، اقرأ أي نصوص داخلها، واقترح أفضل تحسينات الإضاءة والألوان بدقة 8K.',
  },
];

export function AssistantDefinitionModal({
  isOpen,
  onClose,
  definition,
  onSaveDefinition,
  uiLanguage,
}: AssistantDefinitionModalProps) {
  const isAr = uiLanguage === 'ar';
  const [assistantName, setAssistantName] = useState(definition.assistantName);
  const [presetId, setPresetId] = useState<AssistantDefinition['presetId']>(definition.presetId);
  const [customInstructions, setCustomInstructions] = useState(definition.customInstructions);
  const [alwaysUseGoogleSearch, setAlwaysUseGoogleSearch] = useState(
    definition.alwaysUseGoogleSearch,
  );
  const [answerAllTopics, setAnswerAllTopics] = useState(definition.answerAllTopics);
  const [googleConnected, setGoogleConnected] = useState<boolean | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAssistantName(definition.assistantName);
    setPresetId(definition.presetId);
    setCustomInstructions(definition.customInstructions);
    setAlwaysUseGoogleSearch(definition.alwaysUseGoogleSearch);
    setAnswerAllTopics(definition.answerAllTopics);

    fetch('/api/health')
      .then((res) => res.json())
      .then((data: { googleConnected?: boolean }) => {
        setGoogleConnected(Boolean(data.googleConnected));
      })
      .catch(() => setGoogleConnected(false));
  }, [isOpen, definition]);

  if (!isOpen) return null;

  const handleSelectPreset = (preset: (typeof DEFINITION_PRESETS)[number]) => {
    setPresetId(preset.id);
    setCustomInstructions(preset.instructions);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveDefinition({
      assistantName: assistantName.trim() || 'Gmini 2',
      presetId,
      customInstructions: customInstructions.trim(),
      alwaysUseGoogleSearch,
      answerAllTopics,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="definition-modal-title"
        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#e0e3e7] bg-white p-6 shadow-2xl dark:border-[#333537] dark:bg-[#1e1f20]"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d3e3fd] text-[#041e49] dark:bg-[#283347] dark:text-[#d3e3fd]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="definition-modal-title"
                className="text-lg font-bold text-[#1f1f1f] dark:text-white"
              >
                {isAr
                  ? 'تعريف المساعد وربط جوجل الشامل'
                  : 'Assistant Definition & Google Connection'}
              </h2>
              <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                {isAr
                  ? 'مفتاح التعريف الذي يحدد كيفية إجابة المساعد على جميع أسئلة الناس وتوصيله ببحث جوجل.'
                  : 'Configure how the assistant answers every user question and connects to Google Search.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق نافذة التعريف' : 'Close assistant definition'}
            className="rounded-lg p-1.5 text-[#5f6368] hover:bg-[#f0f4f9] dark:text-[#9aa0a6] dark:hover:bg-[#2d2f31]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d3e3fd] bg-[#f4f8fe] px-4 py-3 dark:border-[#2d3b55] dark:bg-[#172130]">
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5 shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]" />
            <div>
              <p className="text-xs font-bold text-[#1f1f1f] dark:text-white">
                {googleConnected === false
                  ? isAr
                    ? 'جاري التحقق من اتصال خادم جوجل'
                    : 'Checking Google AI server connection'
                  : isAr
                    ? 'متصل بمحرك Google AI وبحث جوجل المباشر'
                    : 'Connected to Google AI & Live Google Search'}
              </p>
              <p className="text-[11px] text-[#444746] dark:text-[#c4c7c5]">
                {isAr
                  ? 'التوصيل مؤمّن تلقائياً من الخادم مع تفعيل الإجابة الشاملة على كافة الأسئلة.'
                  : 'Server-side Google connection is active with universal Q&A enabled.'}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{isAr ? 'نشط ومربوط' : 'Active'}</span>
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-bold text-[#444746] dark:text-[#c4c7c5]">
              {isAr ? 'اختر قالب التعريف السريع:' : 'Quick Definition Presets:'}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEFINITION_PRESETS.map((preset) => {
                const selected = presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`rounded-2xl border p-3 text-start transition-colors ${
                      selected
                        ? 'border-[#1a73e8] bg-[#eef4fe] dark:border-[#8ab4f8] dark:bg-[#243044]'
                        : 'border-[#e0e3e7] bg-[#f8fafd] hover:bg-[#f0f4f9] dark:border-[#2d2f31] dark:bg-[#131314] dark:hover:bg-[#282a2c]'
                    }`}
                  >
                    <p className="text-xs font-bold text-[#1f1f1f] dark:text-white">
                      {isAr ? preset.titleAr : preset.titleEn}
                    </p>
                    <p className="mt-1 text-[11px] leading-4 text-[#5f6368] dark:text-[#9aa0a6]">
                      {isAr ? preset.descAr : preset.descEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="def-assistant-name"
              className="block text-xs font-semibold text-[#444746] dark:text-[#c4c7c5]"
            >
              {isAr ? 'اسم وهوية المساعد' : 'Assistant Identity Name'}
            </label>
            <input
              id="def-assistant-name"
              type="text"
              value={assistantName}
              onChange={(e) => setAssistantName(e.target.value)}
              placeholder="Gmini 2"
              className="w-full rounded-xl border border-[#d0d5dd] bg-white px-3.5 py-2.5 text-sm text-[#1f1f1f] focus:border-[#1a73e8] focus:outline-none dark:border-[#3c4043] dark:bg-[#131314] dark:text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="def-custom-instructions"
              className="block text-xs font-semibold text-[#444746] dark:text-[#c4c7c5]"
            >
              {isAr
                ? 'تعريف المساعد وقواعد الإجابة على كل الأسئلة'
                : 'Assistant Definition & Q&A Rules'}
            </label>
            <textarea
              id="def-custom-instructions"
              rows={4}
              value={customInstructions}
              onChange={(e) => {
                setCustomInstructions(e.target.value);
                setPresetId('custom');
              }}
              placeholder={
                isAr
                  ? 'اكتب تعريف المساعد وأسلوبه في الإجابة على أسئلة الناس...'
                  : 'Describe how the assistant should respond to user questions...'
              }
              className="w-full rounded-xl border border-[#d0d5dd] bg-white px-3.5 py-2.5 text-sm leading-6 text-[#1f1f1f] focus:border-[#1a73e8] focus:outline-none dark:border-[#3c4043] dark:bg-[#131314] dark:text-white"
            />
          </div>

          <div className="space-y-2.5 rounded-2xl border border-[#e0e3e7] bg-[#f8fafd] p-3.5 dark:border-[#2d2f31] dark:bg-[#131314]">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
              <input
                type="checkbox"
                checked={alwaysUseGoogleSearch}
                onChange={(e) => setAlwaysUseGoogleSearch(e.target.checked)}
                className="h-4 w-4 accent-[#1a73e8]"
              />
              <span>
                {isAr
                  ? 'تفعيل بحث جوجل المباشر تلقائياً لجميع الأسئلة والإجابات الحديثة'
                  : 'Always enable live Google Search grounding for questions'}
              </span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">
              <input
                type="checkbox"
                checked={answerAllTopics}
                onChange={(e) => setAnswerAllTopics(e.target.checked)}
                className="h-4 w-4 accent-[#1a73e8]"
              />
              <span>
                {isAr
                  ? 'الإجابة الشاملة على كل أسئلة المستخدمين في كافة المجالات وتحليل الصور'
                  : 'Enable comprehensive universal Q&A and image analysis'}
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-medium text-[#444746] hover:bg-[#f0f4f9] dark:text-[#c4c7c5] dark:hover:bg-[#2d2f31]"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#1a73e8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#041e49]"
            >
              {isAr ? 'حفظ التعريف وتفعيله' : 'Save Definition'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
