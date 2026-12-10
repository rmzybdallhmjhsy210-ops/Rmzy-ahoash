import React, { useState } from 'react';
import { Edit3, Phone, Plus, Search, Share2, Trash2, Users, X } from 'lucide-react';
import { DebtAccount, DebtTransaction, DebtTxType } from '../types/accounting';
import {
  calculateDebtAccountMetrics,
  DebtStatus,
  getTodayIsoDate,
} from '../utils/calculations';
import {
  buildDebtStatementText,
  formatArabicDate,
  formatMoney,
} from '../utils/formatters';
import { StatementShareModal } from './StatementShareModal';

interface DebtsViewProps {
  accounts: DebtAccount[];
  selectedAccountId: string | null;
  onSelectAccount: (id: string | null) => void;
  currency: string;
  onAddAccount: (account: DebtAccount) => void;
  onUpdateAccount: (account: DebtAccount) => void;
  onDeleteAccount: (id: string) => void;
}

export const DebtsView: React.FC<DebtsViewProps> = ({
  accounts,
  selectedAccountId,
  onSelectAccount,
  currency,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DebtStatus>('all');
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<DebtAccount | null>(null);
  const [showTxModal, setShowTxModal] = useState(false);
  const [editingTx, setEditingTx] = useState<DebtTransaction | null>(null);
  const [defaultTxType, setDefaultTxType] = useState<DebtTxType>('given');
  const [showShareModal, setShowShareModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  let totalOwedToMe = 0;
  let totalIOwe = 0;
  for (const acc of accounts) {
    const m = calculateDebtAccountMetrics(acc);
    if (m.netBalance > 0) totalOwedToMe += m.netBalance;
    else if (m.netBalance < 0) totalIOwe += Math.abs(m.netBalance);
  }

  const filteredAccounts = accounts.filter((acc) => {
    const m = calculateDebtAccountMetrics(acc);
    const matchesSearch =
      !search.trim() ||
      acc.personName.includes(search.trim()) ||
      (acc.phone && acc.phone.includes(search.trim()));
    const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const activeAccount =
    filteredAccounts.find((a) => a.id === selectedAccountId) ||
    accounts.find((a) => a.id === selectedAccountId) ||
    filteredAccounts[0] ||
    null;

  const activeMetrics = activeAccount ? calculateDebtAccountMetrics(activeAccount) : null;

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#141917]">الديون وحسابات الأشخاص</h2>
          <p className="text-xs text-[#5C635E] mt-0.5">
            متابعة الذمم المالية (لي عندهم / لهم عندي / خالص) مع سجل كامل وكشف حساب فوري
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingAccount(null);
            setShowAccountModal(true);
          }}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-sm font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>حساب شخص جديد</span>
        </button>
      </div>

      {/* Top Debt KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4">
          <div className="text-xs text-[#5C635E]">إجمالي لي عندهم</div>
          <div className="text-lg font-bold text-[#13734C] tabular-nums mt-1">
            {formatMoney(totalOwedToMe, currency)}
          </div>
        </div>
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4">
          <div className="text-xs text-[#5C635E]">إجمالي لهم عندي</div>
          <div className="text-lg font-bold text-[#B91C1C] tabular-nums mt-1">
            {formatMoney(totalIOwe, currency)}
          </div>
        </div>
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-4">
          <div className="text-xs text-[#5C635E]">صافي موقف الديون</div>
          <div
            className={`text-lg font-bold tabular-nums mt-1 ${
              totalOwedToMe - totalIOwe >= 0 ? 'text-[#0F523B]' : 'text-[#B91C1C]'
            }`}
          >
            {formatMoney(totalOwedToMe - totalIOwe, currency)}
          </div>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#8A918C] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="بحث في حسابات الديون"
            placeholder="ابحث باسم الشخص أو الجوال..."
            className="w-full min-h-[42px] pr-10 pl-4 rounded-xl border border-[#E6E2DA] bg-white text-sm focus:outline-none focus:border-[#0F523B]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1EFE9] rounded-xl">
          {(
            [
              { id: 'all', label: 'الكل' },
              { id: 'owed_to_me', label: 'لي عندهم' },
              { id: 'i_owe', label: 'لهم عندي' },
              { id: 'settled', label: 'خالص' },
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

      {filteredAccounts.length === 0 ? (
        <div className="bg-white border border-[#E6E2DA] rounded-2xl p-10 text-center space-y-3">
          <Users className="w-10 h-10 text-[#8A918C] mx-auto" />
          <div className="text-base font-bold text-[#141917]">لا توجد حسابات مطابقة</div>
          <p className="text-xs text-[#5C635E]">
            يمكنك فتح حساب دين من هنا أو عبر المحادثة الذكية مثل: "أعطيت خالد سلفة 1500".
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Accounts List */}
          <div className="lg:col-span-5 space-y-2.5">
            {filteredAccounts.map((acc) => {
              const m = calculateDebtAccountMetrics(acc);
              const isSelected = activeAccount?.id === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onSelectAccount(acc.id)}
                  className={`w-full text-right p-4 rounded-2xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F523B] text-white border-[#0F523B]'
                      : 'bg-white text-[#141917] border-[#E6E2DA] hover:border-[#0F523B]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{acc.personName}</div>
                      <div
                        className={`text-xs mt-0.5 ${
                          isSelected ? 'text-white/80' : 'text-[#5C635E]'
                        }`}
                      >
                        {m.statusLabel} · {acc.transactions.length} حركات
                      </div>
                    </div>
                    <div
                      className={`text-sm font-bold tabular-nums shrink-0 ${
                        isSelected
                          ? 'text-white'
                          : m.status === 'owed_to_me'
                          ? 'text-[#13734C]'
                          : m.status === 'i_owe'
                          ? 'text-[#B91C1C]'
                          : 'text-[#5C635E]'
                      }`}
                    >
                      {formatMoney(m.absBalance, currency)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Account History Panel */}
          {activeAccount && activeMetrics && (
            <div className="lg:col-span-7 space-y-4">
              <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[#141917]">{activeAccount.personName}</h3>
                    <div className="text-xs text-[#5C635E] mt-1 flex flex-wrap items-center gap-2">
                      <span
                        className={`font-bold ${
                          activeMetrics.status === 'owed_to_me'
                            ? 'text-[#13734C]'
                            : activeMetrics.status === 'i_owe'
                            ? 'text-[#B91C1C]'
                            : 'text-[#5C635E]'
                        }`}
                      >
                        {activeMetrics.statusLabel}: {formatMoney(activeMetrics.absBalance, currency)}
                      </span>
                      {activeAccount.phone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Phone className="w-3.5 h-3.5" />
                            {activeAccount.phone}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowShareModal(true)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#0F523B]" />
                      <span>كشف حساب</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAccount(activeAccount);
                        setShowAccountModal(true);
                      }}
                      aria-label={`تعديل حساب ${activeAccount.personName}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-[#5C635E] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(activeAccount.id)}
                      aria-label={`حذف حساب ${activeAccount.personName}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {confirmDeleteId === activeAccount.id && (
                  <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#B91C1C]">
                      تأكيد حذف حساب {activeAccount.personName}؟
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
                          onDeleteAccount(activeAccount.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                      >
                        حذف الحساب
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#F1EFE9]">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTx(null);
                      setDefaultTxType('given');
                      setShowTxModal(true);
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F523B] hover:bg-[#0B3F2D] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>أعطيت / سلفة (عليه)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTx(null);
                      setDefaultTxType('received');
                      setShowTxModal(true);
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-[#0F523B] bg-[#EBF7F1] hover:bg-[#D7EFE3] text-[#0F523B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>استلمت / سداد (له)</span>
                  </button>
                </div>
              </div>

              {/* Transactions List */}
              <div className="bg-white border border-[#E6E2DA] rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E6E2DA] flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[#141917]">سجل المعاملات</h4>
                  <div className="text-xs text-[#5C635E] tabular-nums">
                    له: {formatMoney(activeMetrics.totalReceived, currency)} · عليه:{' '}
                    {formatMoney(activeMetrics.totalGiven, currency)}
                  </div>
                </div>

                {activeAccount.transactions.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#5C635E]">
                    لا توجد معاملات مسجلة لهذا الحساب بعد.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1EFE9]">
                    {activeAccount.transactions
                      .slice()
                      .sort((a, b) => (a.date < b.date ? 1 : -1))
                      .map((tx) => (
                        <div
                          key={tx.id}
                          className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#FAF9F6]"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="text-sm font-semibold text-[#141917]">
                              {tx.type === 'given' ? 'أعطيت / سلفة (عليه)' : 'استلمت / سداد (له)'}
                            </div>
                            <div className="text-xs text-[#5C635E] flex items-center gap-1.5">
                              <span className="tabular-nums">{formatArabicDate(tx.date)}</span>
                              {tx.note && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate max-w-xs">{tx.note}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span
                              className={`text-sm font-bold tabular-nums ${
                                tx.type === 'given' ? 'text-[#13734C]' : 'text-[#B91C1C]'
                              }`}
                            >
                              {formatMoney(tx.amount, currency)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTx(tx);
                                setShowTxModal(true);
                              }}
                              aria-label={`تعديل معاملة ${tx.note || tx.amount}`}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#F1EFE9] text-[#5C635E] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAccount({
                                  ...activeAccount,
                                  transactions: activeAccount.transactions.filter(
                                    (t) => t.id !== tx.id
                                  ),
                                })
                              }
                              aria-label={`حذف معاملة ${tx.note || tx.amount}`}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {showAccountModal && (
        <DebtAccountModal
          initialAccount={editingAccount || undefined}
          onClose={() => {
            setShowAccountModal(false);
            setEditingAccount(null);
          }}
          onSave={(data) => {
            if (editingAccount) {
              onUpdateAccount({ ...editingAccount, ...data });
            } else {
              const newAcc: DebtAccount = {
                id: `debt-${Date.now()}`,
                ...data,
                transactions: [],
                createdAt: Date.now(),
              };
              onAddAccount(newAcc);
              onSelectAccount(newAcc.id);
            }
            setShowAccountModal(false);
            setEditingAccount(null);
          }}
        />
      )}

      {showTxModal && activeAccount && (
        <DebtTxModal
          initialTx={editingTx || undefined}
          defaultType={defaultTxType}
          currency={currency}
          onClose={() => {
            setShowTxModal(false);
            setEditingTx(null);
          }}
          onSave={(txData) => {
            if (editingTx) {
              onUpdateAccount({
                ...activeAccount,
                transactions: activeAccount.transactions.map((t) =>
                  t.id === editingTx.id ? { ...t, ...txData } : t
                ),
              });
            } else {
              onUpdateAccount({
                ...activeAccount,
                transactions: [
                  ...activeAccount.transactions,
                  {
                    id: `dtx-${Date.now()}`,
                    ...txData,
                    createdAt: Date.now(),
                  },
                ],
              });
            }
            setShowTxModal(false);
            setEditingTx(null);
          }}
        />
      )}

      {showShareModal && activeAccount && (
        <StatementShareModal
          title={`كشف حساب ${activeAccount.personName}`}
          statementText={buildDebtStatementText(activeAccount, currency)}
          phone={activeAccount.phone}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
};

const DebtAccountModal: React.FC<{
  initialAccount?: DebtAccount;
  onSave: (data: { personName: string; phone: string; notes: string }) => void;
  onClose: () => void;
}> = ({ initialAccount, onSave, onClose }) => {
  const [personName, setPersonName] = useState(initialAccount?.personName ?? '');
  const [phone, setPhone] = useState(initialAccount?.phone ?? '');
  const [notes, setNotes] = useState(initialAccount?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim()) {
      setError('يرجى إدخال اسم الشخص أو الجهة.');
      return;
    }
    onSave({ personName: personName.trim(), phone: phone.trim(), notes: notes.trim() });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialAccount ? 'تعديل حساب الدين' : 'فتح حساب دين جديد'}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[#E6E2DA] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E2DA]">
          <h2 className="text-base font-bold text-[#141917]">
            {initialAccount ? 'تعديل بيانات الحساب' : 'إضافة حساب شخص / جهة'}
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
            <label htmlFor="debt-person" className="block text-xs font-semibold text-[#141917] mb-1.5">
              اسم الشخص أو المؤسسة
            </label>
            <input
              id="debt-person"
              type="text"
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="مثلاً: أبو عبدالله المري"
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
            />
          </div>
          <div>
            <label htmlFor="debt-phone" className="block text-xs font-semibold text-[#141917] mb-1.5">
              رقم الجوال (اختياري)
            </label>
            <input
              id="debt-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="05XXXXXXXX"
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="debt-notes" className="block text-xs font-semibold text-[#141917] mb-1.5">
              ملاحظات (اختياري)
            </label>
            <input
              id="debt-notes"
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
              {initialAccount ? 'حفظ' : 'إنشاء الحساب'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const DebtTxModal: React.FC<{
  initialTx?: DebtTransaction;
  defaultType: DebtTxType;
  currency: string;
  onSave: (data: Omit<DebtTransaction, 'id' | 'createdAt'>) => void;
  onClose: () => void;
}> = ({ initialTx, defaultType, currency, onSave, onClose }) => {
  const [type, setType] = useState<DebtTxType>(initialTx?.type ?? defaultType);
  const [amount, setAmount] = useState(initialTx ? String(initialTx.amount) : '');
  const [date, setDate] = useState(initialTx?.date ?? getTodayIsoDate());
  const [note, setNote] = useState(initialTx?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount) || 0;
    if (amt <= 0) {
      setError('يرجى إدخال مبلغ صحيح أكبر من صفر.');
      return;
    }
    onSave({
      type,
      amount: amt,
      date,
      note: note.trim(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialTx ? 'تعديل معاملة دين' : 'تسجيل معاملة دين'}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[#E6E2DA] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E2DA]">
          <h2 className="text-base font-bold text-[#141917]">
            {initialTx ? 'تعديل المعاملة' : 'تسجيل معاملة مالية'}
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
            <label htmlFor="dtx-type" className="block text-xs font-semibold text-[#141917] mb-1.5">
              نوع المعاملة
            </label>
            <select
              id="dtx-type"
              value={type}
              onChange={(e) => setType(e.target.value as DebtTxType)}
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm"
            >
              <option value="given">أعطيت / سلفة / بضاعة بالآجل (عليه)</option>
              <option value="received">استلمت / سداد / له عندي (له)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="dtx-amount" className="block text-xs font-semibold text-[#141917] mb-1.5">
                المبلغ ({currency})
              </label>
              <input
                id="dtx-amount"
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="dtx-date" className="block text-xs font-semibold text-[#141917] mb-1.5">
                التاريخ
              </label>
              <input
                id="dtx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#F8F7F4] text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="dtx-note" className="block text-xs font-semibold text-[#141917] mb-1.5">
              البيان / الملاحظة
            </label>
            <input
              id="dtx-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً: دفعة تحويل بنكي"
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
              {initialTx ? 'حفظ التعديل' : 'تسجيل المعاملة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
