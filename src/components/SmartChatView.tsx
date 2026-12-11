import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpLeft,
  BookPlus,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ACTION_ROLE_OPTIONS } from '../data/arabicDictionary';
import { AppTab, ChatMessage, DictActionRole, LearnedWord } from '../types/accounting';
import { GlobalDashboardSummary } from '../utils/calculations';
import { formatMoney } from '../utils/formatters';
import { LuxuryModal } from './LuxuryModal';

interface SmartChatViewProps {
  messages: ChatMessage[];
  summary: GlobalDashboardSummary;
  currency: string;
  onSendMessage: (text: string) => void;
  onLearnWord: (
    promptId: string,
    word: string,
    category: LearnedWord['category'],
    originalInput: string
  ) => void;
  onNavigate: (tab: AppTab, targetId?: string) => void;
  onClearChat: () => void;
}

const EXAMPLE_PROMPTS = [
  'أنشئ حوش جديد باسم النور',
  'عدّل مبلغ آخر حركة إلى 50000',
  'افتح حوش التلال المربي خالد والمالك فهد برأس مال 50 ألف ثم شراء 20 نعجة ب 20000 و مصاريف علف 2500 وموت 1 نعجة',
  'بعت 5 نعاج من حوش رمزي ب 7000',
  'أعطيت أبو عبدالله المري سلفة 1500',
  'كم باقي في حوش رمزي',
  'افتح دفتر سوق الأحد في سوق الطائف شراء 15 نعجة بسعر 950 والايجار 15 والرسوم 10 والمصاريف 250',
];

const QUICK_LEARN_ROLES: DictActionRole[] = [
  'expense',
  'purchase',
  'capital',
  'sale',
  'advance',
  'mortality',
  'create_open',
  'edit',
  'delete',
  'name_marker',
  'ignore_filler',
  'inquiry',
];

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const SmartChatView: React.FC<SmartChatViewProps> = ({
  messages,
  summary,
  currency,
  onSendMessage,
  onLearnWord,
  onNavigate,
  onClearChat,
}) => {
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [learningModalPrompt, setLearningModalPrompt] = useState<{
    promptId: string;
    word: string;
    originalInput: string;
  } | null>(null);
  const feedEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setInput('');
  };

  const toggleVoiceInput = () => {
    setVoiceNotice(null);
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceNotice('الإدخال الصوتي غير مدعوم في هذا المتصفح، يمكنك الكتابة مباشرة أو استخدام ميكروفون لوحة المفاتيح.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-SA';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setIsListening(false);
        setVoiceNotice('تعذر التقاط الصوت. تأكد من صلاحية الميكروفون أو اكتب الأمر نصياً.');
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setVoiceNotice('تعذر تشغيل الميكروفون على هذا الجهاز.');
    }
  };

  return (
    <div className="flex flex-col min-h-[500px] h-[calc(100dvh-8.5rem)] lg:h-[calc(100vh-2.5rem)] max-w-5xl mx-auto">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 mb-3 sm:mb-4 shrink-0">
        <div className="bg-white border border-[#E6E2DA] rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3">
          <div className="text-[11px] sm:text-xs text-[#5C635E]">النعاج الحية</div>
          <div className="text-base sm:text-lg font-bold text-[#141917] tabular-nums mt-0.5">
            {summary.totalLiveSheep} رأس
          </div>
          <div className="text-[11px] text-[#5C635E] mt-0.5 truncate">
            {summary.totalPens} أحواش · {summary.readyPensCount} جاهز للبيع
          </div>
        </div>

        <div className="bg-white border border-[#E6E2DA] rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3">
          <div className="text-[11px] sm:text-xs text-[#5C635E]">رصيد الأحواش المتبقي</div>
          <div className="text-base sm:text-lg font-bold text-[#0F523B] tabular-nums mt-0.5">
            {formatMoney(summary.totalPensCapitalBalance, currency)}
          </div>
          <div className="text-[11px] text-[#5C635E] mt-0.5 tabular-nums truncate">
            من أصل {formatMoney(summary.totalPensCapital, currency)}
          </div>
        </div>

        <div className="bg-white border border-[#E6E2DA] rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3">
          <div className="text-[11px] sm:text-xs text-[#5C635E]">ديون لي عندهم</div>
          <div className="text-base sm:text-lg font-bold text-[#13734C] tabular-nums mt-0.5">
            {formatMoney(summary.totalOwedToMe, currency)}
          </div>
          <div className="text-[11px] text-[#5C635E] mt-0.5 truncate">مستحقات التحصيل</div>
        </div>

        <div className="bg-white border border-[#E6E2DA] rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3">
          <div className="text-[11px] sm:text-xs text-[#5C635E]">ديون لهم عندي</div>
          <div className="text-base sm:text-lg font-bold text-[#B91C1C] tabular-nums mt-0.5">
            {formatMoney(summary.totalIOwe, currency)}
          </div>
          <div className="text-[11px] text-[#5C635E] mt-0.5 truncate">التزامات واجبة السداد</div>
        </div>
      </div>

      {/* Main Chat Container */}
      <section
        aria-label="المحادثة الذكية المحلية"
        className="flex-1 min-h-0 bg-white border border-[#E6E2DA] rounded-2xl flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3 border-b border-[#E6E2DA] flex items-center justify-between gap-3 bg-[#FAF9F6]">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[#141917] flex items-center gap-2 whitespace-nowrap">
              <Sparkles className="w-4 h-4 text-[#B68D40] shrink-0" />
              <span>المساعد المحاسبي الذكي</span>
            </h2>
            <p className="hidden sm:block text-xs text-[#5C635E] truncate">
              محرك محلي 100% · إنشاء وتعديل وحذف وتوزيع أرباح بالأوامر العربية الطبيعية
            </p>
          </div>
          <button
            type="button"
            onClick={onClearChat}
            aria-label="مسح سجل المحادثة"
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-xs font-semibold text-[#5C635E] flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>محادثة جديدة</span>
          </button>
        </div>

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4 bg-[#FCFBF9]">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    isUser
                      ? 'bg-[#0F523B] text-white'
                      : 'bg-white border border-[#E6E2DA] text-[#141917]'
                  }`}
                >
                  {msg.text}

                  {/* Action Navigation Badges */}
                  {!isUser && msg.badges && msg.badges.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-[#F1EFE9]">
                      {msg.badges.map((badge, idx) => (
                        <button
                          key={`${msg.id}-b-${idx}`}
                          type="button"
                          onClick={() => badge.targetTab && onNavigate(badge.targetTab, badge.targetId)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F1EFE9] hover:bg-[#E6E2DA] text-[#0F523B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>{badge.label}</span>
                          <ArrowUpLeft className="w-3.5 h-3.5" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Self-Learning Action-Role Classifier */}
                  {!isUser && msg.pendingLearning && !msg.pendingLearning.resolved && (
                    <div className="mt-3 pt-3 border-t border-[#E6E2DA] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#A16207]">
                          حدد فعل أو دور الكلمة «{msg.pendingLearning.unknownWords[0]}» لحفظها في القاموس:
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setLearningModalPrompt({
                              promptId: msg.pendingLearning!.id,
                              word: msg.pendingLearning!.unknownWords[0],
                              originalInput: msg.pendingLearning!.originalInput,
                            })
                          }
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#FEF9E7] border border-[#B68D40]/40 text-[#92400E] text-xs font-semibold flex items-center gap-1 cursor-pointer hover:bg-[#FDE68A]/50"
                        >
                          <BookPlus className="w-3.5 h-3.5" />
                          <span>عرض شرح الأدوار</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_LEARN_ROLES.map((roleId) => {
                          const roleOpt = ACTION_ROLE_OPTIONS.find((r) => r.id === roleId);
                          if (!roleOpt) return null;
                          return (
                            <button
                              key={roleOpt.id}
                              type="button"
                              onClick={() =>
                                onLearnWord(
                                  msg.pendingLearning!.id,
                                  msg.pendingLearning!.unknownWords[0],
                                  roleOpt.id,
                                  msg.pendingLearning!.originalInput
                                )
                              }
                              className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#0F523B]/25 bg-[#EBF7F1] hover:bg-[#0F523B] hover:text-white text-[#0F523B] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              {roleOpt.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={feedEndRef} />
        </div>

        {/* Quick Example Chips */}
        <div className="px-3.5 sm:px-4 py-2 border-t border-[#F1EFE9] bg-white flex items-center gap-2 overflow-x-auto">
          <span className="text-[11px] font-semibold text-[#5C635E] whitespace-nowrap shrink-0">
            أمثلة سريعة:
          </span>
          {EXAMPLE_PROMPTS.map((ex, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setInput(ex)}
              className="min-h-[32px] px-2.5 py-1 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] hover:bg-[#F1EFE9] text-xs text-[#141917] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {ex.length > 36 ? `${ex.slice(0, 36)}...` : ex}
            </button>
          ))}
        </div>

        {voiceNotice && (
          <div className="px-4 py-2 bg-[#FEF9E7] border-t border-[#FDE68A] text-xs text-[#A16207]">
            {voiceNotice}
          </div>
        )}

        {/* Chat Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="p-2.5 sm:p-4 border-t border-[#E6E2DA] bg-white flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-label={isListening ? 'إيقاف التسجيل الصوتي' : 'إدخال صوتي بالعربية'}
            className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isListening
                ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                : 'bg-[#F8F7F4] text-[#141917] border-[#E6E2DA] hover:bg-[#F1EFE9]'
            }`}
          >
            {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="أدخل أمرك المحاسبي بالعربية"
            placeholder="اكتب أمرك بالعربية (إنشاء، شراء، بيع، تعديل، حذف...)"
            className="flex-1 min-w-0 w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F523B]/25 focus:border-[#0F523B] text-sm text-[#141917] placeholder:text-[#8A918C]"
          />

          <button
            type="submit"
            aria-label="إرسال الأمر"
            className="min-h-[44px] px-4 sm:px-5 py-2 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-sm font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
          >
            <span>تنفيذ</span>
            <Send className="w-4 h-4 rotate-180" />
          </button>
        </form>
      </section>

      {learningModalPrompt && (
        <LuxuryModal
          title={`تحديد فعل ودور الكلمة «${learningModalPrompt.word}»`}
          subtitle="اختر الدور الذي تقوم به هذه الكلمة ليتم حفظه في قاموس التعلّم الذاتي وتنفيذ الأمر فوراً"
          icon={<BookPlus className="w-5 h-5" />}
          size="lg"
          onClose={() => setLearningModalPrompt(null)}
        >
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ACTION_ROLE_OPTIONS.map((roleOpt) => (
              <button
                key={roleOpt.id}
                type="button"
                onClick={() => {
                  onLearnWord(
                    learningModalPrompt.promptId,
                    learningModalPrompt.word,
                    roleOpt.id,
                    learningModalPrompt.originalInput
                  );
                  setLearningModalPrompt(null);
                }}
                className="text-right p-3.5 rounded-2xl border border-[#E6E2DA] bg-[#FAF9F6] hover:bg-[#EBF7F1] hover:border-[#0F523B] transition-colors space-y-1 cursor-pointer"
              >
                <div className="text-sm font-bold text-[#0F523B]">{roleOpt.label}</div>
                <div className="text-xs text-[#5C635E] leading-relaxed">{roleOpt.description}</div>
              </button>
            ))}
          </div>
        </LuxuryModal>
      )}
    </div>
  );
};
