import React, { useState } from 'react';
import {
  ArrowRight,
  Edit3,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { Pen, PenMovement, PenMovementType } from '../types/accounting';
import { calculatePenMetrics } from '../utils/calculations';
import {
  buildPenStatementText,
  formatArabicDate,
  formatMoney,
} from '../utils/formatters';
import { MovementFormModal, PenFormModal } from './PenModals';
import { StatementShareModal } from './StatementShareModal';

interface PenDetailViewProps {
  pen: Pen;
  currency: string;
  onBack: () => void;
  onUpdatePen: (updatedPen: Pen) => void;
  onDeletePen: (penId: string) => void;
}

type LogFilter = 'all' | 'purchase' | 'sale' | 'mortality' | 'expense_capital';

const MOVEMENT_LABELS: Record<PenMovementType, string> = {
  capital: 'رأس مال / تمويل',
  purchase: 'شراء نعاج',
  expense: 'مصروفات',
  sale: 'بيع نعاج',
  mortality: 'موت / نفوق',
};

export const PenDetailView: React.FC<PenDetailViewProps> = ({
  pen,
  currency,
  onBack,
  onUpdatePen,
  onDeletePen,
}) => {
  const [filter, setFilter] = useState<LogFilter>('all');
  const [showEditPenModal, setShowEditPenModal] = useState(false);
  const [showAddMovementModal, setShowAddMovementModal] = useState(false);
  const [editingMovement, setEditingMovement] = useState<PenMovement | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [confirmDeletePen, setConfirmDeletePen] = useState(false);

  const metrics = calculatePenMetrics(pen);

  const filteredMovements = pen.movements
    .filter((mv) => {
      if (filter === 'all') return true;
      if (filter === 'expense_capital') return mv.type === 'expense' || mv.type === 'capital';
      return mv.type === filter;
    })
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));

  const handleSaveMovement = (data: Omit<PenMovement, 'id' | 'createdAt'>) => {
    if (editingMovement) {
      const nextMovements = pen.movements.map((mv) =>
        mv.id === editingMovement.id ? { ...mv, ...data } : mv
      );
      onUpdatePen({ ...pen, movements: nextMovements });
      setEditingMovement(null);
    } else {
      const newMv: PenMovement = {
        ...data,
        id: `mv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      };
      const nextStartDate = !pen.startDate && data.type === 'purchase' ? data.date : pen.startDate;
      onUpdatePen({
        ...pen,
        startDate: nextStartDate,
        movements: [...pen.movements, newMv],
      });
      setShowAddMovementModal(false);
    }
  };

  const handleDeleteMovement = (mvId: string) => {
    onUpdatePen({
      ...pen,
      movements: pen.movements.filter((m) => m.id !== mvId),
    });
  };

  const progressPct = Math.min(100, Math.round((metrics.elapsedDays / Math.max(1, pen.durationDays)) * 100));

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Top Action Header */}
      <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="العودة إلى قائمة الأحواش"
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] hover:bg-[#F1EFE9] text-[#141917] cursor-pointer shrink-0"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-xl font-bold text-[#141917]">{pen.name}</h2>
              <div className="text-xs text-[#5C635E] mt-1 flex flex-wrap items-center gap-1.5">
                <span>المربي: {pen.breederName} ({pen.breederSharePercent}%)</span>
                <span aria-hidden="true">·</span>
                <span>تاريخ البداية: {formatArabicDate(metrics.effectiveStartDate)}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-semibold ${
                    metrics.isReadyForSale ? 'text-[#13734C]' : 'text-[#A16207]'
                  }`}
                >
                  {metrics.isReadyForSale
                    ? 'جاهز للبيع / التصفية'
                    : `متبقي ${metrics.remainingDays} يوم`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddMovementModal(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة حركة</span>
            </button>
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-xs font-semibold text-[#141917] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#0F523B]" />
              <span>كشف ومشاركة</span>
            </button>
            <button
              type="button"
              onClick={() => setShowEditPenModal(true)}
              aria-label={`تعديل ${pen.name}`}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-xs font-semibold text-[#141917] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>تعديل</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeletePen(true)}
              aria-label={`حذف ${pen.name}`}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {confirmDeletePen && (
          <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[#B91C1C]">
              هل أنت متأكد من حذف {pen.name} نهائياً بكل حركاته؟
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePen(false)}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-white border border-[#E6E2DA] text-xs font-semibold cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={() => onDeletePen(pen.id)}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        )}

        {/* Breeding Cycle Duration Bar */}
        <div className="pt-1 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#5C635E]">
            <span>تقدم دورة التربية</span>
            <span className="tabular-nums font-semibold text-[#141917]">
              {metrics.elapsedDays} / {pen.durationDays} يوم ({progressPct}%)
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#F1EFE9] overflow-hidden">
            <div
              className={`h-full rounded-full ${
                metrics.isReadyForSale ? 'bg-[#13734C]' : 'bg-[#B68D40]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* 8 Exact Financial & Flock KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4">
          <div className="text-xs text-[#5C635E]">رأس المال</div>
          <div className="text-base sm:text-lg font-bold text-[#141917] tabular-nums mt-1">
            {formatMoney(metrics.totalCapital, currency)}
          </div>
        </div>
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4">
          <div className="text-xs text-[#5C635E]">رصيد رأس المال</div>
          <div
            className={`text-base sm:text-lg font-bold tabular-nums mt-1 ${
              metrics.capitalBalance >= 0 ? 'text-[#0F523B]' : 'text-[#B91C1C]'
            }`}
          >
            {formatMoney(metrics.capitalBalance, currency)}
          </div>
        </div>
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4">
          <div className="text-xs text-[#5C635E]">تكلفة القطيع (الشراء)</div>
          <div className="text-base sm:text-lg font-bold text-[#141917] tabular-nums mt-1">
            {formatMoney(metrics.purchaseCost, currency)}
          </div>
        </div>
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4">
          <div className="text-xs text-[#5C635E]">إجمالي المصروفات</div>
          <div className="text-base sm:text-lg font-bold text-[#141917] tabular-nums mt-1">
            {formatMoney(metrics.totalExpenses, currency)}
          </div>
        </div>
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4">
          <div className="text-xs text-[#5C635E]">النعاج الحية</div>
          <div className="text-base sm:text-lg font-bold text-[#0F523B] tabular-nums mt-1">
            {metrics.liveCount} رأس
          </div>
          <div className="text-[11px] text-[#5C635E] mt-0.5 tabular-nums">
            اشترى {metrics.purchasedCount} · باع {metrics.soldCount} · نافق {metrics.deadCount}
          </div>
        </div>
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4">
          <div className="text-xs text-[#5C635E]">سعر النعجة الواحدة</div>
          <div className="text-base sm:text-lg font-bold text-[#141917] tabular-nums mt-1">
            {formatMoney(metrics.unitSheepCost, currency, true)}
          </div>
          <div className="text-[11px] text-[#5C635E] mt-0.5">التكلفة ÷ الحية</div>
        </div>
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4">
          <div className="text-xs text-[#5C635E]">إجمالي المبيعات</div>
          <div className="text-base sm:text-lg font-bold text-[#13734C] tabular-nums mt-1">
            {formatMoney(metrics.totalSales, currency)}
          </div>
        </div>
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4">
          <div className="text-xs text-[#5C635E]">صافي الربح / الخسارة</div>
          <div
            className={`text-base sm:text-lg font-bold tabular-nums mt-1 ${
              metrics.netProfitLoss >= 0 ? 'text-[#13734C]' : 'text-[#B91C1C]'
            }`}
          >
            {formatMoney(metrics.netProfitLoss, currency)}
          </div>
          <div className="text-[11px] text-[#5C635E] mt-0.5">المبيعات - إجمالي التكاليف</div>
        </div>
      </div>

      {/* Profit Distribution Statement */}
      <section aria-label="كشف توزيع الأرباح" className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6E2DA] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#141917]">كشف توزيع الأرباح</h3>
            <p className="text-xs text-[#5C635E]">
              نصيب المربي ({pen.breederSharePercent}%) ونصيب الممولين ({100 - pen.breederSharePercent}%) مع رأس مال كل شريك
            </p>
          </div>
          <span
            className={`text-xs font-bold tabular-nums ${
              metrics.netProfitLoss >= 0 ? 'text-[#13734C]' : 'text-[#B91C1C]'
            }`}
          >
            الصافي: {formatMoney(metrics.netProfitLoss, currency)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead className="bg-[#FAF9F6] border-b border-[#E6E2DA] text-xs text-[#5C635E]">
              <tr>
                <th className="py-3 px-4 font-semibold">الطرف / الشريك</th>
                <th className="py-3 px-4 font-semibold">الدور</th>
                <th className="py-3 px-4 font-semibold">رأس المال المدفوع</th>
                <th className="py-3 px-4 font-semibold">نسبة الربح</th>
                <th className="py-3 px-4 font-semibold">حصة الربح / الخسارة</th>
                <th className="py-3 px-4 font-semibold">المستحق الإجمالي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFE9]">
              <tr className="hover:bg-[#FAF9F6]">
                <td className="py-3 px-4 font-semibold text-[#141917]">{pen.breederName}</td>
                <td className="py-3 px-4 text-[#5C635E] text-xs">المربي</td>
                <td className="py-3 px-4 tabular-nums text-[#5C635E]">—</td>
                <td className="py-3 px-4 tabular-nums font-medium">{pen.breederSharePercent}%</td>
                <td className="py-3 px-4 tabular-nums font-semibold text-[#13734C]">
                  {formatMoney(metrics.breederProfit, currency)}
                </td>
                <td className="py-3 px-4 tabular-nums font-bold text-[#141917]">
                  {formatMoney(metrics.breederProfit, currency)}
                </td>
              </tr>
              {metrics.partnerDistributions.map((p) => (
                <tr key={p.partnerId} className="hover:bg-[#FAF9F6]">
                  <td className="py-3 px-4 font-semibold text-[#141917]">{p.name}</td>
                  <td className="py-3 px-4 text-[#5C635E] text-xs">مالك / ممول</td>
                  <td className="py-3 px-4 tabular-nums">{formatMoney(p.contributedCapital, currency)}</td>
                  <td className="py-3 px-4 tabular-nums font-medium">
                    {Math.round(p.effectiveProfitPercent * 10) / 10}%
                  </td>
                  <td
                    className={`py-3 px-4 tabular-nums font-semibold ${
                      p.profitOrLossAmount >= 0 ? 'text-[#13734C]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {formatMoney(p.profitOrLossAmount, currency)}
                  </td>
                  <td className="py-3 px-4 tabular-nums font-bold text-[#0F523B]">
                    {formatMoney(p.totalDue, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Filterable Movement Log */}
      <section aria-label="سجل الحركات" className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6E2DA] flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#141917]">سجل الحركات</h3>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1EFE9] rounded-xl">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'purchase', label: 'شراء' },
                { id: 'sale', label: 'بيع' },
                { id: 'mortality', label: 'موت' },
                { id: 'expense_capital', label: 'مصروفات/تمويل' },
              ] as { id: LogFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-[#141917] shadow-2xs'
                    : 'text-[#5C635E] hover:text-[#141917]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredMovements.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#5C635E]">
            لا توجد حركات مطابقة لهذا الفلتر.
          </div>
        ) : (
          <div className="divide-y divide-[#F1EFE9]">
            {filteredMovements.map((mv) => (
              <div
                key={mv.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#FAF9F6]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#141917]">
                    <span>{MOVEMENT_LABELS[mv.type]}</span>
                    {mv.quantity > 0 && (
                      <>
                        <span aria-hidden="true" className="text-[#8A918C]">·</span>
                        <span className="tabular-nums text-[#0F523B]">{mv.quantity} رأس</span>
                      </>
                    )}
                  </div>
                  <div className="text-xs text-[#5C635E] flex items-center gap-1.5">
                    <span className="tabular-nums">{formatArabicDate(mv.date)}</span>
                    {mv.note && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-md">{mv.note}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      mv.type === 'sale' || mv.type === 'capital'
                        ? 'text-[#13734C]'
                        : mv.type === 'mortality'
                        ? 'text-[#B91C1C]'
                        : 'text-[#141917]'
                    }`}
                  >
                    {mv.type === 'mortality'
                      ? `-${mv.quantity} رأس`
                      : formatMoney(mv.amount, currency)}
                  </span>

                  <button
                    type="button"
                    onClick={() => setEditingMovement(mv)}
                    aria-label={`تعديل حركة ${mv.note || MOVEMENT_LABELS[mv.type]}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-[#5C635E] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteMovement(mv.id)}
                    aria-label={`حذف حركة ${mv.note || MOVEMENT_LABELS[mv.type]}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {showEditPenModal && (
        <PenFormModal
          initialPen={pen}
          defaultCycleDays={pen.durationDays}
          defaultBreederSharePercent={pen.breederSharePercent}
          currency={currency}
          onClose={() => setShowEditPenModal(false)}
          onSave={(data) => {
            onUpdatePen({
              ...pen,
              name: data.name,
              breederName: data.breederName,
              breederSharePercent: data.breederSharePercent,
              durationDays: data.durationDays,
              startDate: data.startDate,
              notes: data.notes,
              partners: data.partners,
            });
            setShowEditPenModal(false);
          }}
        />
      )}

      {(showAddMovementModal || editingMovement) && (
        <MovementFormModal
          pen={pen}
          initialMovement={editingMovement || undefined}
          currency={currency}
          onClose={() => {
            setShowAddMovementModal(false);
            setEditingMovement(null);
          }}
          onSave={handleSaveMovement}
        />
      )}

      {showShareModal && (
        <StatementShareModal
          title={`كشف حساب ${pen.name}`}
          statementText={buildPenStatementText(pen, currency)}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
};
