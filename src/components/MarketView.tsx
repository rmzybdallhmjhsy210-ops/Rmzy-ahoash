import React, { useState } from 'react';
import { Edit3, Phone, Plus, Share2, ShoppingBag, Trash2, X } from 'lucide-react';
import { MarketBatch, MarketLedger } from '../types/accounting';
import {
  calculateMarketBatchMetrics,
  calculateMarketLedgerMetrics,
  getTodayIsoDate,
} from '../utils/calculations';
import {
  buildMarketLedgerStatementText,
  formatArabicDate,
  formatMoney,
} from '../utils/formatters';
import { StatementShareModal } from './StatementShareModal';

interface MarketViewProps {
  ledgers: MarketLedger[];
  selectedLedgerId: string | null;
  onSelectLedger: (id: string | null) => void;
  currency: string;
  onAddLedger: (ledger: MarketLedger) => void;
  onUpdateLedger: (ledger: MarketLedger) => void;
  onDeleteLedger: (id: string) => void;
}

const QUICK_PRICE_CHIPS = [800, 850, 900, 950, 1000, 1100, 1200, 1350];

export const MarketView: React.FC<MarketViewProps> = ({
  ledgers,
  selectedLedgerId,
  onSelectLedger,
  currency,
  onAddLedger,
  onUpdateLedger,
  onDeleteLedger,
}) => {
  const activeLedger =
    ledgers.find((l) => l.id === selectedLedgerId) || ledgers[0] || null;

  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [editingLedger, setEditingLedger] = useState<MarketLedger | null>(null);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [editingBatch, setEditingBatch] = useState<MarketBatch | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeMetrics = activeLedger ? calculateMarketLedgerMetrics(activeLedger) : null;

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#141917]">شراء النعاج — دفاتر الأسواق</h2>
          <p className="text-xs text-[#5C635E] mt-0.5">
            حساب تكلفة النعاج مع الإيجار والرسوم للرأس والمصاريف الإضافية ومتوسط التكلفة الفعلي
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingLedger(null);
            setShowLedgerModal(true);
          }}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-sm font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>دفتر سوق جديد</span>
        </button>
      </div>

      {ledgers.length === 0 ? (
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-10 text-center space-y-3">
          <ShoppingBag className="w-10 h-10 text-[#8A918C] mx-auto" />
          <div className="text-base font-bold text-[#141917]">لا توجد دفاتر شراء أسواق</div>
          <p className="text-xs text-[#5C635E]">
            أنشئ دفتر سوق لتسجيل مشتريات النعاج مع الإيجار والرسوم وحساب المتوسط النهائي للرأس.
          </p>
          <button
            type="button"
            onClick={() => setShowLedgerModal(true)}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F523B] text-white text-xs font-semibold cursor-pointer"
          >
            إنشاء أول دفتر سوق
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Ledgers Selector List */}
          <div className="lg:col-span-4 space-y-2.5">
            {ledgers.map((ledger) => {
              const m = calculateMarketLedgerMetrics(ledger);
              const isSelected = activeLedger?.id === ledger.id;
              return (
                <button
                  key={ledger.id}
                  type="button"
                  onClick={() => onSelectLedger(ledger.id)}
                  className={`w-full text-right p-4 rounded-2xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F523B] text-white border-[#0F523B]'
                      : 'bg-white text-[#141917] border-[#E6E2DA] hover:border-[#0F523B]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{ledger.name}</div>
                      <div
                        className={`text-xs truncate mt-0.5 ${
                          isSelected ? 'text-white/80' : 'text-[#5C635E]'
                        }`}
                      >
                        {ledger.marketName}
                      </div>
                    </div>
                    <span className="text-xs font-bold tabular-nums shrink-0">
                      {m.totalSheep} رأس
                    </span>
                  </div>
                  <div
                    className={`mt-3 pt-2.5 border-t flex items-center justify-between text-xs ${
                      isSelected ? 'border-white/20 text-white/90' : 'border-[#F1EFE9] text-[#5C635E]'
                    }`}
                  >
                    <span>المتوسط: {formatMoney(m.avgCostPerSheep, currency, true)}</span>
                    <span className="font-bold tabular-nums">{formatMoney(m.finalTotal, currency)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Ledger Detail Panel */}
          {activeLedger && activeMetrics && (
            <div className="lg:col-span-8 space-y-5">
              <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[#141917]">{activeLedger.name}</h3>
                    <div className="text-xs text-[#5C635E] mt-1 flex flex-wrap items-center gap-2">
                      <span>السوق: {activeLedger.marketName}</span>
                      {activeLedger.phone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Phone className="w-3.5 h-3.5" />
                            {activeLedger.phone}
                          </span>
                        </>
                      )}
                      {activeLedger.notes && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{activeLedger.notes}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBatch(null);
                        setShowBatchModal(true);
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة دفعة شراء</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowShareModal(true)}
                      className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-xs font-semibold text-[#141917] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 text-[#0F523B]" />
                      <span>مشاركة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLedger(activeLedger);
                        setShowLedgerModal(true);
                      }}
                      aria-label={`تعديل ${activeLedger.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-[#5C635E] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(activeLedger.id)}
                      aria-label={`حذف ${activeLedger.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {confirmDeleteId === activeLedger.id && (
                  <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#B91C1C]">
                      تأكيد حذف دفتر {activeLedger.name}؟
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#E6E2DA] text-xs font-semibold cursor-pointer"
                      >
                        تراجع
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteLedger(activeLedger.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                      >
                        حذف الدفتر
                      </button>
                    </div>
                  </div>
                )}

                {/* Summary Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-[#F1EFE9]">
                  <div className="p-3 rounded-xl bg-[#F8F7F4]">
                    <div className="text-[11px] text-[#5C635E]">إجمالي النعاج المشتراة</div>
                    <div className="text-base font-bold text-[#141917] tabular-nums mt-0.5">
                      {activeMetrics.totalSheep} رأس
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F8F7F4]">
                    <div className="text-[11px] text-[#5C635E]">تكلفة النعاج الأساسية</div>
                    <div className="text-base font-bold text-[#141917] tabular-nums mt-0.5">
                      {formatMoney(activeMetrics.totalSheepCost, currency)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F8F7F4]">
                    <div className="text-[11px] text-[#5C635E]">الإيجار + الرسوم</div>
                    <div className="text-base font-bold text-[#141917] tabular-nums mt-0.5">
                      {formatMoney(activeMetrics.totalRent + activeMetrics.totalFees, currency)}
                    </div>
                    <div className="text-[10px] text-[#5C635E] tabular-nums">
                      إيجار {formatMoney(activeMetrics.totalRent, currency)} · رسوم {formatMoney(activeMetrics.totalFees, currency)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F8F7F4]">
                    <div className="text-[11px] text-[#5C635E]">المصاريف الإضافية</div>
                    <div className="text-base font-bold text-[#141917] tabular-nums mt-0.5">
                      {formatMoney(activeMetrics.totalAdditionalExpenses, currency)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#EBF7F1] border border-[#0F523B]/20">
                    <div className="text-[11px] text-[#0F523B] font-semibold">
                      المبلغ النهائي شامل الرسوم والإيجار
                    </div>
                    <div className="text-base font-bold text-[#0F523B] tabular-nums mt-0.5">
                      {formatMoney(activeMetrics.finalTotal, currency)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FEF9E7] border border-[#B68D40]/30">
                    <div className="text-[11px] text-[#A16207] font-semibold">
                      متوسط تكلفة النعجة الواحدة
                    </div>
                    <div className="text-base font-bold text-[#141917] tabular-nums mt-0.5">
                      {formatMoney(activeMetrics.avgCostPerSheep, currency, true)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Batches History */}
              <div className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E6E2DA] flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[#141917]">سجل دفعات الشراء</h4>
                  <span className="text-xs text-[#5C635E] tabular-nums">
                    {activeLedger.batches.length} دفعة
                  </span>
                </div>

                {activeLedger.batches.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#5C635E]">
                    لا توجد دفعات شراء مسجلة في هذا الدفتر بعد.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1EFE9]">
                    {activeLedger.batches
                      .slice()
                      .sort((a, b) => (a.date < b.date ? 1 : -1))
                      .map((batch) => {
                        const bm = calculateMarketBatchMetrics(batch);
                        return (
                          <div
                            key={batch.id}
                            className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#FAF9F6]"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="text-sm font-bold text-[#141917] flex flex-wrap items-center gap-1.5">
                                <span className="tabular-nums">{batch.quantity} نعجة</span>
                                <span aria-hidden="true" className="text-[#8A918C]">·</span>
                                <span className="tabular-nums text-[#0F523B]">
                                  سعر الرأس {formatMoney(batch.unitPrice, currency)}
                                </span>
                                {batch.sellerName && (
                                  <>
                                    <span aria-hidden="true" className="text-[#8A918C]">·</span>
                                    <span className="text-xs text-[#5C635E]">البائع: {batch.sellerName}</span>
                                  </>
                                )}
                              </div>
                              <div className="text-xs text-[#5C635E] flex flex-wrap items-center gap-1.5 tabular-nums">
                                <span>{formatArabicDate(batch.date)}</span>
                                <span aria-hidden="true">·</span>
                                <span>إيجار {batch.rentPerHead}/رأس</span>
                                <span aria-hidden="true">·</span>
                                <span>رسوم {batch.feesPerHead}/رأس</span>
                                {batch.additionalExpenses > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>مصاريف {formatMoney(batch.additionalExpenses, currency)}</span>
                                  </>
                                )}
                                {batch.note && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{batch.note}</span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <div className="text-left">
                                <div className="text-sm font-bold text-[#141917] tabular-nums">
                                  {formatMoney(bm.finalTotal, currency)}
                                </div>
                                <div className="text-[11px] text-[#5C635E] tabular-nums">
                                  متوسط {formatMoney(bm.avgCostPerSheep, currency, true)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBatch(batch);
                                  setShowBatchModal(true);
                                }}
                                aria-label={`تعديل دفعة ${batch.quantity} نعجة`}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-[#5C635E] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateLedger({
                                    ...activeLedger,
                                    batches: activeLedger.batches.filter((b) => b.id !== batch.id),
                                  })
                                }
                                aria-label={`حذف دفعة ${batch.quantity} نعجة`}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {showLedgerModal && (
        <MarketLedgerModal
          initialLedger={editingLedger || undefined}
          onClose={() => {
            setShowLedgerModal(false);
            setEditingLedger(null);
          }}
          onSave={(data) => {
            if (editingLedger) {
              onUpdateLedger({ ...editingLedger, ...data });
            } else {
              const newLedger: MarketLedger = {
                id: `mkt-${Date.now()}`,
                ...data,
                batches: [],
                createdAt: Date.now(),
              };
              onAddLedger(newLedger);
              onSelectLedger(newLedger.id);
            }
            setShowLedgerModal(false);
            setEditingLedger(null);
          }}
        />
      )}

      {showBatchModal && activeLedger && (
        <MarketBatchModal
          initialBatch={editingBatch || undefined}
          currency={currency}
          onClose={() => {
            setShowBatchModal(false);
            setEditingBatch(null);
          }}
          onSave={(batchData) => {
            if (editingBatch) {
              onUpdateLedger({
                ...activeLedger,
                batches: activeLedger.batches.map((b) =>
                  b.id === editingBatch.id ? { ...b, ...batchData } : b
                ),
              });
            } else {
              const newBatch: MarketBatch = {
                id: `batch-${Date.now()}`,
                ...batchData,
                createdAt: Date.now(),
              };
              onUpdateLedger({
                ...activeLedger,
                batches: [...activeLedger.batches, newBatch],
              });
            }
            setShowBatchModal(false);
            setEditingBatch(null);
          }}
        />
      )}

      {showShareModal && activeLedger && (
        <StatementShareModal
          title={`كشف ${activeLedger.name}`}
          statementText={buildMarketLedgerStatementText(activeLedger, currency)}
          phone={activeLedger.phone}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
};

const MarketLedgerModal: React.FC<{
  initialLedger?: MarketLedger;
  onSave: (data: { name: string; marketName: string; phone: string; notes: string }) => void;
  onClose: () => void;
}> = ({ initialLedger, onSave, onClose }) => {
  const [name, setName] = useState(initialLedger?.name ?? '');
  const [marketName, setMarketName] = useState(initialLedger?.marketName ?? '');
  const [phone, setPhone] = useState(initialLedger?.phone ?? '');
  const [notes, setNotes] = useState(initialLedger?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !marketName.trim()) {
      setError('يرجى إدخال اسم الدفتر واسم السوق.');
      return;
    }
    onSave({
      name: name.trim(),
      marketName: marketName.trim(),
      phone: phone.trim(),
      notes: notes.trim(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialLedger ? 'تعديل دفتر السوق' : 'إنشاء دفتر سوق جديد'}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[#E6E2DA] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E2DA]">
          <h2 className="text-base font-bold text-[#141917]">
            {initialLedger ? 'تعديل دفتر السوق' : 'فتح دفتر سوق جديد'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#F1EFE9] cursor-pointer"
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
            <label htmlFor="mkt-name" className="block text-xs font-semibold text-[#141917] mb-1.5">
              اسم الحساب / الدفتر
            </label>
            <input
              id="mkt-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً: مشتريات سوق الخميس"
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
            />
          </div>

          <div>
            <label htmlFor="mkt-market" className="block text-xs font-semibold text-[#141917] mb-1.5">
              اسم السوق
            </label>
            <input
              id="mkt-market"
              type="text"
              value={marketName}
              onChange={(e) => setMarketName(e.target.value)}
              placeholder="مثلاً: سوق الباحة المركزي"
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
            />
          </div>

          <div>
            <label htmlFor="mkt-phone" className="block text-xs font-semibold text-[#141917] mb-1.5">
              رقم الجوال (اختياري)
            </label>
            <input
              id="mkt-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="05XXXXXXXX"
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="mkt-notes" className="block text-xs font-semibold text-[#141917] mb-1.5">
              ملاحظات (اختياري)
            </label>
            <input
              id="mkt-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-[#E6E2DA]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E6E2DA] text-xs font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F523B] text-white text-xs font-semibold cursor-pointer"
            >
              {initialLedger ? 'حفظ التعديل' : 'إنشاء الدفتر'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const MarketBatchModal: React.FC<{
  initialBatch?: MarketBatch;
  currency: string;
  onSave: (data: Omit<MarketBatch, 'id' | 'createdAt'>) => void;
  onClose: () => void;
}> = ({ initialBatch, currency, onSave, onClose }) => {
  const [date, setDate] = useState(initialBatch?.date ?? getTodayIsoDate());
  const [quantity, setQuantity] = useState(initialBatch ? String(initialBatch.quantity) : '10');
  const [unitPrice, setUnitPrice] = useState(initialBatch ? String(initialBatch.unitPrice) : '950');
  const [rentPerHead, setRentPerHead] = useState(
    initialBatch ? String(initialBatch.rentPerHead) : '15'
  );
  const [feesPerHead, setFeesPerHead] = useState(
    initialBatch ? String(initialBatch.feesPerHead) : '10'
  );
  const [additionalExpenses, setAdditionalExpenses] = useState(
    initialBatch ? String(initialBatch.additionalExpenses) : '0'
  );
  const [sellerName, setSellerName] = useState(initialBatch?.sellerName ?? '');
  const [note, setNote] = useState(initialBatch?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  const qtyNum = Math.max(0, Number(quantity) || 0);
  const priceNum = Math.max(0, Number(unitPrice) || 0);
  const rentNum = Math.max(0, Number(rentPerHead) || 0);
  const feesNum = Math.max(0, Number(feesPerHead) || 0);
  const addNum = Math.max(0, Number(additionalExpenses) || 0);

  const preview = calculateMarketBatchMetrics({
    id: 'preview',
    date,
    quantity: qtyNum,
    unitPrice: priceNum,
    rentPerHead: rentNum,
    feesPerHead: feesNum,
    additionalExpenses: addNum,
    note,
    createdAt: 0,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (qtyNum <= 0 || priceNum <= 0) {
      setError('يرجى إدخال عدد النعاج وسعر الرأس بشكل صحيح.');
      return;
    }
    onSave({
      date,
      quantity: Math.round(qtyNum),
      unitPrice: priceNum,
      rentPerHead: rentNum,
      feesPerHead: feesNum,
      additionalExpenses: addNum,
      sellerName: sellerName.trim(),
      note: note.trim(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialBatch ? 'تعديل دفعة شراء' : 'إضافة دفعة شراء نعاج'}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#E6E2DA] max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E2DA]">
          <h2 className="text-base font-bold text-[#141917]">
            {initialBatch ? 'تعديل دفعة الشراء' : 'تسجيل شراء نعاج من السوق'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#F1EFE9] cursor-pointer"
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="batch-qty" className="block text-xs font-semibold text-[#141917] mb-1.5">
                عدد النعاج (رأس)
              </label>
              <input
                id="batch-qty"
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="batch-price" className="block text-xs font-semibold text-[#141917] mb-1.5">
                سعر الرأس ({currency})
              </label>
              <input
                id="batch-price"
                type="number"
                min="1"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>
          </div>

          {/* Quick Price Chips */}
          <div>
            <div className="text-[11px] font-semibold text-[#5C635E] mb-1.5">
              أسعار سريعة شائعة ({currency}/رأس):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PRICE_CHIPS.map((price) => (
                <button
                  key={price}
                  type="button"
                  onClick={() => setUnitPrice(String(price))}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold tabular-nums border cursor-pointer ${
                    Number(unitPrice) === price
                      ? 'bg-[#0F523B] text-white border-[#0F523B]'
                      : 'bg-[#F8F7F4] text-[#141917] border-[#E6E2DA] hover:bg-[#F1EFE9]'
                  }`}
                >
                  {price}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="batch-rent" className="block text-xs font-semibold text-[#141917] mb-1.5">
                الإيجار / رأس
              </label>
              <input
                id="batch-rent"
                type="number"
                min="0"
                step="0.5"
                value={rentPerHead}
                onChange={(e) => setRentPerHead(e.target.value)}
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="batch-fees" className="block text-xs font-semibold text-[#141917] mb-1.5">
                الرسوم / رأس
              </label>
              <input
                id="batch-fees"
                type="number"
                min="0"
                step="0.5"
                value={feesPerHead}
                onChange={(e) => setFeesPerHead(e.target.value)}
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="batch-extra" className="block text-xs font-semibold text-[#141917] mb-1.5">
                مصاريف إضافية
              </label>
              <input
                id="batch-extra"
                type="number"
                min="0"
                value={additionalExpenses}
                onChange={(e) => setAdditionalExpenses(e.target.value)}
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="batch-date" className="block text-xs font-semibold text-[#141917] mb-1.5">
                التاريخ
              </label>
              <input
                id="batch-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="batch-seller" className="block text-xs font-semibold text-[#141917] mb-1.5">
                البائع (اختياري)
              </label>
              <input
                id="batch-seller"
                type="text"
                value={sellerName}
                onChange={(e) => setSellerName(e.target.value)}
                placeholder="اسم البائع"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="batch-note" className="block text-xs font-semibold text-[#141917] mb-1.5">
              ملاحظات الدفعة
            </label>
            <input
              id="batch-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً: نعاج دفيع"
              className="w-full min-h-[40px] px-3 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
            />
          </div>

          {/* Live Calculation Preview */}
          <div className="p-3.5 rounded-xl bg-[#EBF7F1] border border-[#0F523B]/20 grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-[#5C635E]">المبلغ النهائي شامل الرسوم والإيجار:</span>
              <div className="font-bold text-sm text-[#0F523B] tabular-nums mt-0.5">
                {formatMoney(preview.finalTotal, currency)}
              </div>
            </div>
            <div>
              <span className="text-[#5C635E]">متوسط تكلفة الرأس شاملة:</span>
              <div className="font-bold text-sm text-[#141917] tabular-nums mt-0.5">
                {formatMoney(preview.avgCostPerSheep, currency, true)}
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-[#E6E2DA]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E6E2DA] text-xs font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F523B] text-white text-xs font-semibold cursor-pointer"
            >
              {initialBatch ? 'حفظ التعديل' : 'تسجيل الدفعة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
