import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BUILTIN_DICTIONARY,
  getDictionaryCategoryArabicLabel,
  normalizeArabic,
} from '../data/arabicDictionary';
import { AppDataState, AppSettings, DictIntentCategory, LearnedWord } from '../types/accounting';
import { parseBackupJson } from '../utils/storage';

interface SettingsBackupViewProps {
  state: AppDataState;
  onUpdateSettings: (settings: AppSettings) => void;
  onAddLearnedWord: (word: string, category: LearnedWord['category']) => void;
  onDeleteLearnedWord: (id: string) => void;
  onImportBackup: (restored: AppDataState) => void;
  onResetDemoData: () => void;
}

const CURRENCY_OPTIONS = ['ريال', 'جنيه', 'دينار', 'درهم', 'دولار'];

const LEARNABLE_CATEGORIES: { id: LearnedWord['category']; label: string }[] = [
  { id: 'expense', label: 'مصروفات / علف / رسوم' },
  { id: 'purchase', label: 'شراء نعاج / أغنام' },
  { id: 'capital', label: 'رأس مال / تمويل' },
  { id: 'sale', label: 'بيع / تحصيل / سداد' },
  { id: 'advance', label: 'ديون / سلفة / عهدة' },
  { id: 'mortality', label: 'موت / نفوق' },
  { id: 'inquiry', label: 'استعلام / كشف حساب' },
];

export const SettingsBackupView: React.FC<SettingsBackupViewProps> = ({
  state,
  onUpdateSettings,
  onAddLearnedWord,
  onDeleteLearnedWord,
  onImportBackup,
  onResetDemoData,
}) => {
  const [dictSearch, setDictSearch] = useState('');
  const [dictCategory, setDictCategory] = useState<'all' | DictIntentCategory>('all');
  const [newWord, setNewWord] = useState('');
  const [newWordCategory, setNewWordCategory] = useState<LearnedWord['category']>('expense');
  const [customCurrency, setCustomCurrency] = useState(state.settings.currency);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredBuiltin = BUILTIN_DICTIONARY.filter((entry) => {
    const matchesCat = dictCategory === 'all' || entry.category === dictCategory;
    const normQ = normalizeArabic(dictSearch);
    const matchesSearch = !normQ || entry.normalized.includes(normQ) || entry.word.includes(dictSearch);
    return matchesCat && matchesSearch;
  });

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mizan-alhalal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMessage({ type: 'ok', text: 'تم تصدير النسخة الاحتياطية (JSON) بنجاح.' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseBackupJson(text);
      onImportBackup(restored);
      setStatusMessage({ type: 'ok', text: 'تم استعادة النسخة الاحتياطية وتحديث جميع البيانات.' });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر قراءة ملف النسخة الاحتياطية.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleAddCustomWord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWord.trim()) return;
    onAddLearnedWord(newWord.trim(), newWordCategory);
    setNewWord('');
    setStatusMessage({ type: 'ok', text: `تم حفظ الكلمة "${newWord.trim()}" في قاموس التعلّم الذاتي.` });
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h2 className="text-xl font-bold text-[#141917]">القاموس الذكي والإعدادات والنسخ الاحتياطي</h2>
        <p className="text-xs text-[#5C635E] mt-0.5">
          إدارة قاموس التعلّم الذاتي، استعراض ~{BUILTIN_DICTIONARY.length} مصطلح عربي مدمج، وتصدير/استيراد النسخ الاحتياطية
        </p>
      </div>

      {statusMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold ${
            statusMessage.type === 'ok'
              ? 'bg-[#EBF7F1] border-[#0F523B]/25 text-[#0F523B]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Currency, Defaults & Backup Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-[#E6E2DA] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#141917]">إعدادات العملة ودورة التربية</h3>

          <div>
            <div className="text-xs font-semibold text-[#5C635E] mb-2">العملة الافتراضية</div>
            <div className="flex flex-wrap gap-2 mb-2.5">
              {CURRENCY_OPTIONS.map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => {
                    setCustomCurrency(curr);
                    onUpdateSettings({ ...state.settings, currency: curr });
                  }}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                    state.settings.currency === curr
                      ? 'bg-[#0F523B] text-white border-[#0F523B]'
                      : 'bg-[#F8F7F4] text-[#141917] border-[#E6E2DA]'
                  }`}
                >
                  {curr}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customCurrency}
                onChange={(e) => setCustomCurrency(e.target.value)}
                aria-label="عملة مخصصة"
                placeholder="أو اكتب عملة أخرى..."
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  customCurrency.trim() &&
                  onUpdateSettings({ ...state.settings, currency: customCurrency.trim() })
                }
                className="min-h-[40px] px-4 rounded-xl bg-[#F1EFE9] hover:bg-[#E6E2DA] text-xs font-semibold text-[#141917] cursor-pointer"
              >
                تطبيق
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#F1EFE9]">
            <div>
              <label htmlFor="set-days" className="block text-xs font-semibold text-[#141917] mb-1.5">
                مدة الدورة الافتراضية (أيام)
              </label>
              <input
                id="set-days"
                type="number"
                min="1"
                value={state.settings.defaultCycleDays}
                onChange={(e) =>
                  onUpdateSettings({
                    ...state.settings,
                    defaultCycleDays: Math.max(1, Number(e.target.value) || 60),
                  })
                }
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="set-share" className="block text-xs font-semibold text-[#141917] mb-1.5">
                نسبة المربي الافتراضية (%)
              </label>
              <input
                id="set-share"
                type="number"
                min="0"
                max="100"
                value={state.settings.defaultBreederSharePercent}
                onChange={(e) =>
                  onUpdateSettings({
                    ...state.settings,
                    defaultBreederSharePercent: Math.min(100, Math.max(0, Number(e.target.value) || 50)),
                  })
                }
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>
          </div>
        </section>

        <section className="bg-white border border-[#E6E2DA] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#141917]">النسخ الاحتياطي والاستعادة (محلي 100%)</h3>
          <p className="text-xs text-[#5C635E] leading-relaxed">
            جميع بياناتك محفوظة تلقائياً على هذا الجهاز (LocalStorage + IndexedDB). يمكنك تصدير نسخة احتياطية كملف JSON أو استعادتها عند نقل التطبيق لجهاز آخر.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleExportJson}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>تصدير نسخة JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] hover:bg-[#F1EFE9] text-[#141917] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#0F523B]" />
              <span>استيراد نسخة JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>

          <div className="pt-3 border-t border-[#F1EFE9]">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة ضبط البيانات التجريبية</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
                <span className="text-xs font-semibold text-[#B91C1C]">
                  سيتم استبدال السجلات الحالية بالبيانات التجريبية الافتراضية.
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#E6E2DA] text-xs font-semibold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemoData();
                      setConfirmReset(false);
                      setStatusMessage({ type: 'ok', text: 'تمت إعادة البيانات التجريبية الافتراضية.' });
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                  >
                    تأكيد
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Self-Learning Dictionary Manager */}
      <section className="bg-white border border-[#E6E2DA] rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#141917]">قاموس التعلّم الذاتي</h3>
          <p className="text-xs text-[#5C635E] mt-0.5">
            الكلمات والمصطلحات العامية الخاصة بك التي تعلّمها المساعد لحفظها دائماً على جهازك
          </p>
        </div>

        <form onSubmit={handleAddCustomWord} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            aria-label="كلمة أو مصطلح جديد"
            placeholder="أضف كلمة عامية جديدة (مثلاً: خراجية، دلالية، معلفية...)"
            className="sm:col-span-6 min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
          />
          <select
            value={newWordCategory}
            onChange={(e) => setNewWordCategory(e.target.value as LearnedWord['category'])}
            aria-label="تصنيف المصطلح"
            className="sm:col-span-4 min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
          >
            {LEARNABLE_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="sm:col-span-2 min-h-[42px] px-4 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>حفظ</span>
          </button>
        </form>

        {state.learnedWords.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#F8F7F4] text-xs text-[#5C635E]">
            لم تُضف كلمات متعلّمة بعد. عند كتابة أي كلمة غير مألوفة في المحادثة الذكية، سيطلب منك تصنيفها مرة واحدة ويحفظها هنا تلقائياً.
          </div>
        ) : (
          <div className="divide-y divide-[#F1EFE9] border border-[#E6E2DA] rounded-xl overflow-hidden">
            {state.learnedWords.map((lw) => (
              <div key={lw.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-bold text-[#141917]">{lw.word}</span>
                  <span aria-hidden="true" className="text-[#8A918C]">·</span>
                  <span className="text-xs text-[#0F523B] font-semibold">
                    {getDictionaryCategoryArabicLabel(lw.category)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteLearnedWord(lw.id)}
                  aria-label={`حذف الكلمة ${lw.word}`}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Built-in ~500-word Arabic Dictionary Explorer */}
      <section className="bg-white border border-[#E6E2DA] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#0F523B]" />
            <div>
              <h3 className="text-base font-bold text-[#141917]">
                القاموس العربي المدمج ({BUILTIN_DICTIONARY.length} كلمة ومصطلح)
              </h3>
              <p className="text-xs text-[#5C635E]">
                مفردات الأسواق والحلال والأحواش والمصاريف والديون العامية والفصحى
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-7 relative">
            <Search className="w-4 h-4 text-[#8A918C] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={dictSearch}
              onChange={(e) => setDictSearch(e.target.value)}
              aria-label="ابحث في القاموس المدمج"
              placeholder="ابحث عن أي مصطلح (شعير، نفوق، دلالة، سلفة...)"
              className="w-full min-h-[40px] pr-10 pl-4 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
            />
          </div>
          <select
            value={dictCategory}
            onChange={(e) => setDictCategory(e.target.value as 'all' | DictIntentCategory)}
            aria-label="تصفية القاموس حسب التصنيف"
            className="sm:col-span-5 min-h-[40px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
          >
            <option value="all">جميع التصنيفات ({BUILTIN_DICTIONARY.length})</option>
            {(
              [
                'pen_role',
                'sheep_term',
                'capital',
                'purchase',
                'expense',
                'sale',
                'mortality',
                'advance',
                'market_role',
                'inquiry',
                'connector',
              ] as DictIntentCategory[]
            ).map((cat) => (
              <option key={cat} value={cat}>
                {getDictionaryCategoryArabicLabel(cat)}
              </option>
            ))}
          </select>
        </div>

        <div className="max-h-72 overflow-y-auto border border-[#E6E2DA] rounded-xl divide-y divide-[#F1EFE9]">
          {filteredBuiltin.slice(0, 120).map((entry, idx) => (
            <div
              key={`${entry.normalized}-${idx}`}
              className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
            >
              <span className="font-semibold text-[#141917]">{entry.word}</span>
              <span className="text-[#5C635E]">
                {getDictionaryCategoryArabicLabel(entry.category)}
              </span>
            </div>
          ))}
          {filteredBuiltin.length > 120 && (
            <div className="px-4 py-2.5 text-center text-xs text-[#5C635E] bg-[#FAF9F6]">
              يتم عرض أول 120 نتيجة من أصل {filteredBuiltin.length} — استخدم مربع البحث للتصفية.
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
