import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Pen, PenMovement, PenMovementType, PenPartner } from '../types/accounting';
import { getTodayIsoDate } from '../utils/calculations';

interface PenFormModalProps {
  initialPen?: Pen;
  defaultCycleDays: number;
  defaultBreederSharePercent: number;
  currency: string;
  onSave: (penData: {
    name: string;
    breederName: string;
    breederSharePercent: number;
    durationDays: number;
    startDate: string | null;
    notes: string;
    partners: PenPartner[];
    initialCapitals: Record<string, number>;
  }) => void;
  onClose: () => void;
}

export const PenFormModal: React.FC<PenFormModalProps> = ({
  initialPen,
  defaultCycleDays,
  defaultBreederSharePercent,
  currency,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState(initialPen?.name ?? '');
  const [breederName, setBreederName] = useState(initialPen?.breederName ?? '');
  const [breederSharePercent, setBreederSharePercent] = useState(
    String(initialPen?.breederSharePercent ?? defaultBreederSharePercent)
  );
  const [durationDays, setDurationDays] = useState(
    String(initialPen?.durationDays ?? defaultCycleDays)
  );
  const [startDate, setStartDate] = useState(initialPen?.startDate ?? '');
  const [notes, setNotes] = useState(initialPen?.notes ?? '');

  const [partners, setPartners] = useState<
    { id: string; name: string; initialCapital: string; profitSharePercent: string }[]
  >(() => {
    if (initialPen && initialPen.partners.length > 0) {
      return initialPen.partners.map((p) => ({
        id: p.id,
        name: p.name,
        initialCapital: String(p.capital || ''),
        profitSharePercent: String(p.profitSharePercent),
      }));
    }
    return [
      {
        id: `partner-${Date.now()}`,
        name: '',
        initialCapital: '',
        profitSharePercent: '100',
      },
    ];
  });

  const [error, setError] = useState<string | null>(null);

  const handleAddPartner = () => {
    setPartners((prev) => [
      ...prev,
      {
        id: `partner-${Date.now()}-${prev.length}`,
        name: '',
        initialCapital: '',
        profitSharePercent: '0',
      },
    ]);
  };

  const handleRemovePartner = (id: string) => {
    if (partners.length <= 1) return;
    setPartners((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('يرجى إدخال اسم الحوش.');
      return;
    }
    if (!breederName.trim()) {
      setError('يرجى إدخال اسم المربي.');
      return;
    }

    const formattedName = name.trim().startsWith('حوش') ? name.trim() : `حوش ${name.trim()}`;
    const cleanedPartners: PenPartner[] = [];
    const initialCapitals: Record<string, number> = {};

    partners.forEach((p, idx) => {
      const pName = p.name.trim() || `شريك ${idx + 1}`;
      const share = Math.max(0, Number(p.profitSharePercent) || 0);
      const cap = Math.max(0, Number(p.initialCapital) || 0);
      cleanedPartners.push({
        id: p.id,
        name: pName,
        capital: initialPen ? (initialPen.partners.find((ep) => ep.id === p.id)?.capital ?? 0) : 0,
        profitSharePercent: share,
      });
      if (!initialPen && cap > 0) {
        initialCapitals[p.id] = cap;
      }
    });

    onSave({
      name: formattedName,
      breederName: breederName.trim(),
      breederSharePercent: Math.min(100, Math.max(0, Number(breederSharePercent) || 50)),
      durationDays: Math.max(1, Number(durationDays) || 60),
      startDate: startDate ? startDate : null,
      notes: notes.trim(),
      partners: cleanedPartners,
      initialCapitals,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialPen ? `تعديل ${initialPen.name}` : 'إضافة حوش جديد'}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl border border-[#E6E2DA] max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E2DA]">
          <h2 className="text-base font-bold text-[#141917]">
            {initialPen ? `تعديل بيانات ${initialPen.name}` : 'فتح حوش جديد'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#F1EFE9] text-[#5C635E] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="pen-name" className="block text-xs font-semibold text-[#141917] mb-1.5">
                اسم الحوش
              </label>
              <input
                id="pen-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثلاً: حوش النخبة"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] focus:bg-white focus:outline-none focus:border-[#0F523B] text-sm"
              />
            </div>

            <div>
              <label htmlFor="pen-breeder" className="block text-xs font-semibold text-[#141917] mb-1.5">
                اسم المربي
              </label>
              <input
                id="pen-breeder"
                type="text"
                value={breederName}
                onChange={(e) => setBreederName(e.target.value)}
                placeholder="مثلاً: خالد"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] focus:bg-white focus:outline-none focus:border-[#0F523B] text-sm"
              />
            </div>

            <div>
              <label htmlFor="pen-breeder-share" className="block text-xs font-semibold text-[#141917] mb-1.5">
                نسبة المربي من الأرباح (%)
              </label>
              <input
                id="pen-breeder-share"
                type="number"
                min="0"
                max="100"
                value={breederSharePercent}
                onChange={(e) => setBreederSharePercent(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] focus:bg-white focus:outline-none focus:border-[#0F523B] text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="pen-duration" className="block text-xs font-semibold text-[#141917] mb-1.5">
                مدة دورة التربية (أيام)
              </label>
              <input
                id="pen-duration"
                type="number"
                min="1"
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] focus:bg-white focus:outline-none focus:border-[#0F523B] text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="pen-start-date" className="block text-xs font-semibold text-[#141917] mb-1.5">
                تاريخ البداية (اختياري — يُضبط من أول شراء)
              </label>
              <input
                id="pen-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] focus:bg-white focus:outline-none focus:border-[#0F523B] text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="pen-notes" className="block text-xs font-semibold text-[#141917] mb-1.5">
                ملاحظات
              </label>
              <input
                id="pen-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="نوع القطيع أو ملاحظات إضافية"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] focus:bg-white focus:outline-none focus:border-[#0F523B] text-sm"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#E6E2DA] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-[#141917]">الملاك / الممولون (الشركاء)</div>
                <div className="text-[11px] text-[#5C635E]">
                  حدد حصة كل ممول من ربح الممولين (تُحسب تلقائياً في كشف توزيع الأرباح)
                </div>
              </div>
              <button
                type="button"
                onClick={handleAddPartner}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F1EFE9] hover:bg-[#E6E2DA] text-xs font-semibold text-[#0F523B] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة شريك</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {partners.map((partner, idx) => (
                <div
                  key={partner.id}
                  className="grid grid-cols-12 gap-2 items-end bg-[#F8F7F4] p-3 rounded-xl border border-[#E6E2DA]"
                >
                  <div className={initialPen ? 'col-span-7' : 'col-span-5'}>
                    <label className="block text-[11px] text-[#5C635E] mb-1">
                      اسم المالك / الشريك {idx + 1}
                    </label>
                    <input
                      type="text"
                      value={partner.name}
                      onChange={(e) =>
                        setPartners((prev) =>
                          prev.map((item) =>
                            item.id === partner.id ? { ...item, name: e.target.value } : item
                          )
                        )
                      }
                      placeholder="مثلاً: فهد"
                      className="w-full min-h-[38px] px-3 rounded-lg border border-[#E6E2DA] bg-white text-xs"
                    />
                  </div>

                  {!initialPen && (
                    <div className="col-span-3">
                      <label className="block text-[11px] text-[#5C635E] mb-1">
                        رأس المال ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={partner.initialCapital}
                        onChange={(e) =>
                          setPartners((prev) =>
                            prev.map((item) =>
                              item.id === partner.id
                                ? { ...item, initialCapital: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="0"
                        className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#E6E2DA] bg-white text-xs tabular-nums"
                      />
                    </div>
                  )}

                  <div className={initialPen ? 'col-span-4' : 'col-span-3'}>
                    <label className="block text-[11px] text-[#5C635E] mb-1">نسبة الممول %</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={partner.profitSharePercent}
                      onChange={(e) =>
                        setPartners((prev) =>
                          prev.map((item) =>
                            item.id === partner.id
                              ? { ...item, profitSharePercent: e.target.value }
                              : item
                          )
                        )
                      }
                      className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#E6E2DA] bg-white text-xs tabular-nums"
                    />
                  </div>

                  <div className="col-span-1 flex justify-center">
                    <button
                      type="button"
                      onClick={() => handleRemovePartner(partner.id)}
                      disabled={partners.length <= 1}
                      aria-label={`حذف الشريك ${idx + 1}`}
                      className="min-h-[38px] min-w-[34px] flex items-center justify-center rounded-lg text-[#B91C1C] disabled:opacity-30 hover:bg-white cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#E6E2DA]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E6E2DA] text-sm font-semibold text-[#5C635E] hover:bg-[#F1EFE9] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-6 py-2 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-sm font-semibold cursor-pointer"
            >
              {initialPen ? 'حفظ التعديلات' : 'إنشاء الحوش'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface MovementFormModalProps {
  pen: Pen;
  initialMovement?: PenMovement;
  currency: string;
  onSave: (movementData: Omit<PenMovement, 'id' | 'createdAt'>) => void;
  onClose: () => void;
}

const MOVEMENT_TYPE_OPTIONS: { value: PenMovementType; label: string }[] = [
  { value: 'purchase', label: 'شراء نعاج' },
  { value: 'expense', label: 'مصروفات (علف / نقل / علاج / رسوم)' },
  { value: 'sale', label: 'بيع نعاج' },
  { value: 'mortality', label: 'موت / نفوق' },
  { value: 'capital', label: 'رأس مال / تمويل' },
];

export const MovementFormModal: React.FC<MovementFormModalProps> = ({
  pen,
  initialMovement,
  currency,
  onSave,
  onClose,
}) => {
  const [type, setType] = useState<PenMovementType>(initialMovement?.type ?? 'purchase');
  const [date, setDate] = useState(initialMovement?.date ?? getTodayIsoDate());
  const [quantity, setQuantity] = useState(
    initialMovement?.quantity ? String(initialMovement.quantity) : '1'
  );
  const [amount, setAmount] = useState(
    initialMovement?.amount !== undefined ? String(initialMovement.amount) : ''
  );
  const [note, setNote] = useState(initialMovement?.note ?? '');
  const [partnerId, setPartnerId] = useState(
    initialMovement?.partnerId ?? pen.partners[0]?.id ?? ''
  );
  const [error, setError] = useState<string | null>(null);

  const needsQuantity = type === 'purchase' || type === 'sale' || type === 'mortality';
  const needsAmount = type !== 'mortality';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = needsQuantity ? Math.max(0, Math.round(Number(quantity) || 0)) : 0;
    const amtNum = needsAmount ? Math.max(0, Number(amount) || 0) : 0;

    if (needsQuantity && qtyNum <= 0) {
      setError('يرجى إدخال عدد الرؤوس (أكبر من صفر).');
      return;
    }
    if (needsAmount && amtNum <= 0) {
      setError('يرجى إدخال المبلغ الصحيح.');
      return;
    }

    onSave({
      type,
      date,
      quantity: qtyNum,
      amount: amtNum,
      unitPrice: qtyNum > 0 && amtNum > 0 ? amtNum / qtyNum : undefined,
      note: note.trim() || MOVEMENT_TYPE_OPTIONS.find((o) => o.value === type)?.label || '',
      partnerId: type === 'capital' ? partnerId : undefined,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialMovement ? 'تعديل حركة الحوش' : `إضافة حركة في ${pen.name}`}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[#E6E2DA] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E2DA]">
          <h2 className="text-base font-bold text-[#141917]">
            {initialMovement ? 'تعديل الحركة' : `تسجيل حركة — ${pen.name}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#F1EFE9] text-[#5C635E] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="mv-type" className="block text-xs font-semibold text-[#141917] mb-1.5">
              نوع الحركة
            </label>
            <select
              id="mv-type"
              value={type}
              onChange={(e) => setType(e.target.value as PenMovementType)}
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
            >
              {MOVEMENT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mv-date" className="block text-xs font-semibold text-[#141917] mb-1.5">
                التاريخ
              </label>
              <input
                id="mv-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>

            {needsQuantity && (
              <div>
                <label htmlFor="mv-qty" className="block text-xs font-semibold text-[#141917] mb-1.5">
                  عدد النعاج / الرؤوس
                </label>
                <input
                  id="mv-qty"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
                />
              </div>
            )}
          </div>

          {needsAmount && (
            <div>
              <label htmlFor="mv-amount" className="block text-xs font-semibold text-[#141917] mb-1.5">
                المبلغ الإجمالي ({currency})
              </label>
              <input
                id="mv-amount"
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>
          )}

          {type === 'capital' && pen.partners.length > 0 && (
            <div>
              <label htmlFor="mv-partner" className="block text-xs font-semibold text-[#141917] mb-1.5">
                الشريك / الممول
              </label>
              <select
                id="mv-partner"
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
              >
                {pen.partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="mv-note" className="block text-xs font-semibold text-[#141917] mb-1.5">
              البيان / الملاحظة
            </label>
            <input
              id="mv-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً: علف شعير وبرسيم"
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#E6E2DA]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E6E2DA] text-sm font-semibold text-[#5C635E] hover:bg-[#F1EFE9] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-6 py-2 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-sm font-semibold cursor-pointer"
            >
              {initialMovement ? 'حفظ التعديل' : 'إضافة الحركة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
