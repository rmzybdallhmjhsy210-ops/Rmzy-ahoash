import React, { useState } from 'react';
import { ArrowLeft, Edit3, Plus, Search, Trash2, Warehouse } from 'lucide-react';
import { AppSettings, Pen, PenMovement } from '../types/accounting';
import { calculatePenMetrics, getTodayIsoDate } from '../utils/calculations';
import { formatMoney } from '../utils/formatters';
import { ConfirmDeleteModal } from './LuxuryModal';
import { PenDetailView } from './PenDetailView';
import { PenFormModal } from './PenModals';

interface PensViewProps {
  pens: Pen[];
  selectedPenId: string | null;
  onSelectPen: (penId: string | null) => void;
  settings: AppSettings;
  onAddPen: (pen: Pen) => void;
  onUpdatePen: (pen: Pen) => void;
  onDeletePen: (penId: string) => void;
}

export const PensView: React.FC<PensViewProps> = ({
  pens,
  selectedPenId,
  onSelectPen,
  settings,
  onAddPen,
  onUpdatePen,
  onDeletePen,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'active'>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingPen, setEditingPen] = useState<Pen | null>(null);
  const [deletingPen, setDeletingPen] = useState<Pen | null>(null);

  const selectedPen = pens.find((p) => p.id === selectedPenId) || null;

  if (selectedPen) {
    return (
      <PenDetailView
        pen={selectedPen}
        currency={settings.currency}
        onBack={() => onSelectPen(null)}
        onUpdatePen={onUpdatePen}
        onDeletePen={(id) => {
          onDeletePen(id);
          onSelectPen(null);
        }}
      />
    );
  }

  const filteredPens = pens.filter((pen) => {
    const m = calculatePenMetrics(pen);
    const matchesSearch =
      !search.trim() ||
      pen.name.includes(search.trim()) ||
      pen.breederName.includes(search.trim()) ||
      pen.partners.some((pt) => pt.name.includes(search.trim()));
    const matchesFilter =
      statusFilter === 'all' ||
      (statusFilter === 'ready' && m.isReadyForSale) ||
      (statusFilter === 'active' && !m.isReadyForSale);
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#141917]">الأحواش ودورات التربية</h2>
          <p className="text-xs text-[#5C635E] mt-0.5">
            متابعة رأس المال، تكلفة النعجة الواحدة، المدة، وتوزيع الأرباح بين المربي والممولين
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-sm font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>حوش جديد</span>
        </button>
      </div>

      {/* Search & Segmented Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#8A918C] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="بحث في الأحواش"
            placeholder="ابحث باسم الحوش أو المربي أو الشريك..."
            className="w-full min-h-[42px] pr-10 pl-4 rounded-xl border border-[#E6E2DA] bg-white text-sm focus:outline-none focus:border-[#0F523B]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F1EFE9] rounded-xl">
          {(
            [
              { id: 'all', label: 'الكل' },
              { id: 'ready', label: 'جاهز للبيع' },
              { id: 'active', label: 'قيد التربية' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white text-[#141917] shadow-2xs'
                  : 'text-[#5C635E] hover:text-[#141917]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pens Grid */}
      {filteredPens.length === 0 ? (
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-10 text-center space-y-3">
          <Warehouse className="w-10 h-10 text-[#8A918C] mx-auto" />
          <div className="text-base font-bold text-[#141917]">لا توجد أحواش مطابقة</div>
          <p className="text-xs text-[#5C635E]">
            يمكنك فتح حوش جديد يدوياً أو كتابة أمر مثل "افتح حوش التلال..." في المحادثة الذكية.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F523B] text-white text-xs font-semibold cursor-pointer"
          >
            فتح أول حوش
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPens.map((pen) => {
            const m = calculatePenMetrics(pen);
            const pct = Math.min(100, Math.round((m.elapsedDays / Math.max(1, pen.durationDays)) * 100));
            return (
              <div
                key={pen.id}
                className="bg-white border border-[#E6E2DA] rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[#0F523B]/40 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-[#141917]">{pen.name}</h3>
                      <div className="text-xs text-[#5C635E] mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span>المربي: {pen.breederName}</span>
                        <span aria-hidden="true">·</span>
                        <span>الشركاء: {pen.partners.map((p) => p.name).join('، ')}</span>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold whitespace-nowrap ${
                        m.isReadyForSale ? 'text-[#13734C]' : 'text-[#A16207]'
                      }`}
                    >
                      {m.isReadyForSale ? 'جاهز للبيع/التصفية' : `متبقي ${m.remainingDays} يوم`}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[#5C635E]">
                      <span>المدة المنقضية</span>
                      <span className="tabular-nums">
                        {m.elapsedDays} / {pen.durationDays} يوم
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#F1EFE9] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          m.isReadyForSale ? 'bg-[#13734C]' : 'bg-[#B68D40]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#F1EFE9] text-xs">
                    <div>
                      <div className="text-[#5C635E]">النعاج الحية</div>
                      <div className="font-bold text-[#141917] tabular-nums mt-0.5">
                        {m.liveCount} رأس
                      </div>
                    </div>
                    <div>
                      <div className="text-[#5C635E]">رصيد رأس المال</div>
                      <div className="font-bold text-[#0F523B] tabular-nums mt-0.5">
                        {formatMoney(m.capitalBalance, settings.currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#5C635E]">سعر النعجة الواحدة</div>
                      <div className="font-bold text-[#141917] tabular-nums mt-0.5">
                        {formatMoney(m.unitSheepCost, settings.currency, true)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#5C635E]">صافي الربح / الخسارة</div>
                      <div
                        className={`font-bold tabular-nums mt-0.5 ${
                          m.netProfitLoss >= 0 ? 'text-[#13734C]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {formatMoney(m.netProfitLoss, settings.currency)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectPen(pen.id)}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#F8F7F4] hover:bg-[#0F523B] hover:text-white text-[#141917] border border-[#E6E2DA] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>فتح كشف الحوش والحركات</span>
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingPen(pen)}
                    aria-label={`تعديل ${pen.name}`}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-[#5C635E] cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingPen(pen)}
                    aria-label={`حذف ${pen.name}`}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(showCreateModal || editingPen) && (
        <PenFormModal
          initialPen={editingPen || undefined}
          defaultCycleDays={editingPen?.durationDays ?? settings.defaultCycleDays}
          defaultBreederSharePercent={editingPen?.breederSharePercent ?? settings.defaultBreederSharePercent}
          currency={settings.currency}
          onClose={() => {
            setShowCreateModal(false);
            setEditingPen(null);
          }}
          onSave={(data) => {
            if (editingPen) {
              onUpdatePen({
                ...editingPen,
                name: data.name,
                breederName: data.breederName,
                breederSharePercent: data.breederSharePercent,
                durationDays: data.durationDays,
                startDate: data.startDate,
                notes: data.notes,
                partners: data.partners,
              });
              setEditingPen(null);
            } else {
              const initialMovements: PenMovement[] = [];
              const today = getTodayIsoDate();
              for (const p of data.partners) {
                const cap = data.initialCapitals[p.id] || 0;
                if (cap > 0) {
                  initialMovements.push({
                    id: `mv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    type: 'capital',
                    date: data.startDate || today,
                    amount: cap,
                    quantity: 0,
                    note: `رأس مال افتتاحي — ${p.name}`,
                    partnerId: p.id,
                    createdAt: Date.now(),
                  });
                }
              }
              const newPen: Pen = {
                id: `pen-${Date.now()}`,
                name: data.name,
                breederName: data.breederName,
                breederSharePercent: data.breederSharePercent,
                partners: data.partners,
                durationDays: data.durationDays,
                startDate: data.startDate,
                notes: data.notes,
                movements: initialMovements,
                createdAt: Date.now(),
              };
              onAddPen(newPen);
              setShowCreateModal(false);
              onSelectPen(newPen.id);
            }
          }}
        />
      )}

      {deletingPen && (
        <ConfirmDeleteModal
          title={`حذف ${deletingPen.name}`}
          message={`هل أنت متأكد من حذف «${deletingPen.name}» نهائياً مع كافة حركاته وتوزيع أرباحه؟ لا يمكن التراجع عن هذا الإجراء.`}
          confirmLabel="حذف الحوش نهائياً"
          onConfirm={() => onDeletePen(deletingPen.id)}
          onClose={() => setDeletingPen(null)}
        />
      )}
    </div>
  );
};
