import { DebtAccount, MarketLedger, Pen } from '../types/accounting';
import {
  calculateDebtAccountMetrics,
  calculateMarketLedgerMetrics,
  calculatePenMetrics,
} from './calculations';

export function formatMoney(amount: number, currency: string = 'ريال', showDecimals: boolean = false): string {
  const rounded = showDecimals ? amount : Math.round(amount * 100) / 100;
  const isNegative = rounded < -0.004;
  const absVal = Math.abs(rounded);
  const hasFraction = Math.abs(absVal % 1) > 0.005;
  const formatted = absVal.toLocaleString('en-US', {
    minimumFractionDigits: showDecimals || hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  });
  const numericPart = isNegative ? `\u2066-${formatted}\u2069` : formatted;
  return `${numericPart} ${currency}`;
}

export function formatNumber(num: number, maxDecimals: number = 2): string {
  const rounded = Math.round(num * Math.pow(10, maxDecimals)) / Math.pow(10, maxDecimals);
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

export function formatArabicDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function buildPenStatementText(pen: Pen, currency: string): string {
  const m = calculatePenMetrics(pen);
  const lines: string[] = [
    `كشف حساب حوش: ${pen.name}`,
    `المربي: ${pen.breederName} (نسبة ${pen.breederSharePercent}%)`,
    `تاريخ البداية: ${formatArabicDate(m.effectiveStartDate)} | المدة: ${m.elapsedDays} / ${pen.durationDays} يوم`,
    `الحالة: ${m.isReadyForSale ? 'جاهز للبيع / التصفية' : `متبقي ${m.remainingDays} يوم`}`,
    `────────────────────`,
    `القطيع: مشترى ${m.purchasedCount} | مباع ${m.soldCount} | نافق ${m.deadCount} | حي حالياً ${m.liveCount}`,
    `رأس المال: ${formatMoney(m.totalCapital, currency)}`,
    `تكلفة القطيع: ${formatMoney(m.purchaseCost, currency)}`,
    `إجمالي المصروفات: ${formatMoney(m.totalExpenses, currency)}`,
    `إجمالي المبيعات: ${formatMoney(m.totalSales, currency)}`,
    `رصيد رأس المال المتبقي: ${formatMoney(m.capitalBalance, currency)}`,
    `متوسط تكلفة النعجة الحية: ${formatMoney(m.unitSheepCost, currency, true)}`,
    `صافي الربح / الخسارة: ${formatMoney(m.netProfitLoss, currency)}`,
    `────────────────────`,
    `توزيع الأرباح المتوقع / الفعلي:`,
    `- نصيب المربي (${pen.breederName}): ${formatMoney(m.breederProfit, currency)}`,
    ...m.partnerDistributions.map(
      (p) =>
        `- ${p.name}: رأس مال ${formatMoney(p.contributedCapital, currency)} + ربح/خسارة ${formatMoney(p.profitOrLossAmount, currency)} = المستحق ${formatMoney(p.totalDue, currency)}`
    ),
  ];
  return lines.join('\n');
}

export function buildMarketLedgerStatementText(ledger: MarketLedger, currency: string): string {
  const m = calculateMarketLedgerMetrics(ledger);
  const lines: string[] = [
    `كشف مشتريات سوق: ${ledger.name}`,
    `السوق: ${ledger.marketName}${ledger.phone ? ` | جوال: ${ledger.phone}` : ''}`,
    `────────────────────`,
    `إجمالي النعاج المشتراة: ${m.totalSheep} رأس`,
    `تكلفة النعاج الأساسية: ${formatMoney(m.totalSheepCost, currency)}`,
    `إجمالي الإيجار: ${formatMoney(m.totalRent, currency)}`,
    `إجمالي الرسوم: ${formatMoney(m.totalFees, currency)}`,
    `المصاريف الإضافية: ${formatMoney(m.totalAdditionalExpenses, currency)}`,
    `المبلغ النهائي شامل الرسوم والإيجار: ${formatMoney(m.finalTotal, currency)}`,
    `متوسط تكلفة الرأس الواحد: ${formatMoney(m.avgCostPerSheep, currency, true)}`,
  ];
  return lines.join('\n');
}

export function buildDebtStatementText(account: DebtAccount, currency: string): string {
  const m = calculateDebtAccountMetrics(account);
  const lines: string[] = [
    `كشف حساب: ${account.personName}`,
    account.phone ? `الجوال: ${account.phone}` : '',
    `────────────────────`,
    `إجمالي ما له / أعطيته: ${formatMoney(m.totalGiven, currency)}`,
    `إجمالي ما سدد / استلمته: ${formatMoney(m.totalReceived, currency)}`,
    `الحالة: ${m.statusLabel}`,
    `الرصيد الصافي: ${formatMoney(m.absBalance, currency)}`,
    `────────────────────`,
    `آخر الحركات:`,
    ...account.transactions
      .slice(-8)
      .reverse()
      .map(
        (tx) =>
          `• ${formatArabicDate(tx.date)} | ${tx.type === 'given' ? 'عليه (سلفة/صرف)' : 'له (سداد/دفعة)'}: ${formatMoney(tx.amount, currency)}${tx.note ? ` — ${tx.note}` : ''}`
      ),
  ].filter(Boolean);
  return lines.join('\n');
}
