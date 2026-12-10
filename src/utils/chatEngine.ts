import { normalizeArabic } from '../data/arabicDictionary';
import {
  AppDataState,
  ChatActionBadge,
  DebtAccount,
  LearnedWord,
  MarketLedger,
  Pen,
} from '../types/accounting';
import { parseArabicCommand, ParsedClause } from './arabicNlpParser';
import {
  calculateDebtAccountMetrics,
  calculateMarketLedgerMetrics,
  calculatePenMetrics,
  getTodayIsoDate,
} from './calculations';
import { formatMoney } from './formatters';

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface ChatExecutionOutput {
  nextState: AppDataState;
  replyText: string;
  badges: ChatActionBadge[];
  unknownWords: string[];
}

function findPenByName(pens: Pen[], name?: string): Pen | undefined {
  if (!name) return undefined;
  const target = normalizeArabic(name);
  return pens.find(
    (p) =>
      normalizeArabic(p.name) === target ||
      normalizeArabic(p.name).includes(target) ||
      target.includes(normalizeArabic(p.name))
  );
}

function findMarketByName(ledgers: MarketLedger[], name?: string): MarketLedger | undefined {
  if (!name) return undefined;
  const target = normalizeArabic(name);
  return ledgers.find(
    (l) =>
      normalizeArabic(l.name) === target ||
      normalizeArabic(l.marketName) === target ||
      normalizeArabic(l.name).includes(target) ||
      normalizeArabic(l.marketName).includes(target)
  );
}

function findDebtByName(accounts: DebtAccount[], name?: string): DebtAccount | undefined {
  if (!name) return undefined;
  const target = normalizeArabic(name);
  return accounts.find(
    (a) =>
      normalizeArabic(a.personName) === target ||
      normalizeArabic(a.personName).includes(target) ||
      target.includes(normalizeArabic(a.personName))
  );
}

export function executeChatCommand(
  state: AppDataState,
  userText: string,
  todayIso: string = getTodayIsoDate()
): ChatExecutionOutput {
  const parsed = parseArabicCommand(userText, state.learnedWords, {
    penNames: state.pens.map((p) => p.name),
    marketNames: state.marketLedgers.map((m) => m.name),
    personNames: state.debtAccounts.map((d) => d.personName),
  });

  // Clone mutable arrays shallowly
  const nextPens = state.pens.map((p) => ({ ...p, partners: [...p.partners], movements: [...p.movements] }));
  const nextMarkets = state.marketLedgers.map((m) => ({ ...m, batches: [...m.batches] }));
  const nextDebts = state.debtAccounts.map((d) => ({ ...d, transactions: [...d.transactions] }));

  const currency = state.settings.currency || 'ريال';
  const replyLines: string[] = [];
  const badges: ChatActionBadge[] = [];
  const touchedPenIds = new Set<string>();
  const touchedMarketIds = new Set<string>();
  const touchedDebtIds = new Set<string>();

  // If unknown words were found AND no clear action intent was resolved on those clauses, ask to learn first!
  const hasUnresolvedUnknownClause = parsed.clauses.some(
    (c) => c.intent === 'unknown' && c.unknownWords.length > 0
  );

  if (hasUnresolvedUnknownClause && parsed.unknownWords.length > 0) {
    const wordsList = parsed.unknownWords.map((w) => `«${w}»`).join('، ');
    return {
      nextState: state,
      replyText: `لاحظت مصطلحاً جديداً غير مسجّل في القاموس المحلي: ${wordsList}.\nاختر تصنيفه مرة واحدة أدناه وسأحفظه في قاموس التعلّم الذاتي وأنفذ العملية فوراً دون الحاجة لأي ذكاء خارجي.`,
      badges: [],
      unknownWords: parsed.unknownWords,
    };
  }

  for (const clause of parsed.clauses) {
    applySingleClause(
      clause,
      state,
      nextPens,
      nextMarkets,
      nextDebts,
      todayIso,
      currency,
      replyLines,
      badges,
      touchedPenIds,
      touchedMarketIds,
      touchedDebtIds
    );
  }

  // Add post-execution summary for any touched pen
  for (const penId of touchedPenIds) {
    const pen = nextPens.find((p) => p.id === penId);
    if (pen) {
      const m = calculatePenMetrics(pen, todayIso);
      replyLines.push(
        `📊 ملخص ${pen.name}: النعاج الحية ${m.liveCount} رأس · رصيد رأس المال ${formatMoney(m.capitalBalance, currency)} · تكلفة النعجة الواحدة ${formatMoney(m.unitSheepCost, currency, true)} · صافي الربح/الخسارة ${formatMoney(m.netProfitLoss, currency)}`
      );
    }
  }

  if (replyLines.length === 0) {
    replyLines.push(
      'لم أتمكن من تحديد العملية بدقة. جرّب مثلاً:\n• "افتح حوش التلال المربي خالد والمالك فهد برأس مال 50 ألف ثم شراء 20 نعجة ب 20000"\n• "أعطيت أبو عبدالله سلفة 2000"\n• "كم باقي في حوش رمزي"'
    );
  }

  return {
    nextState: {
      ...state,
      pens: nextPens,
      marketLedgers: nextMarkets,
      debtAccounts: nextDebts,
    },
    replyText: replyLines.join('\n'),
    badges,
    unknownWords: [],
  };
}

function applySingleClause(
  clause: ParsedClause,
  state: AppDataState,
  nextPens: Pen[],
  nextMarkets: MarketLedger[],
  nextDebts: DebtAccount[],
  todayIso: string,
  currency: string,
  replyLines: string[],
  badges: ChatActionBadge[],
  touchedPenIds: Set<string>,
  touchedMarketIds: Set<string>,
  touchedDebtIds: Set<string>
): void {
  // 1. Inquiry
  if (clause.intent === 'inquiry') {
    const pen = findPenByName(nextPens, clause.penName) || (nextPens.length === 1 ? nextPens[0] : undefined);
    const debt = findDebtByName(nextDebts, clause.personName);
    const market = findMarketByName(nextMarkets, clause.marketLedgerName || clause.marketName);

    if (debt && (!clause.penName || normalizeArabic(clause.rawText).includes('دين'))) {
      const m = calculateDebtAccountMetrics(debt);
      replyLines.push(
        `📒 حساب ${debt.personName}: إجمالي ما له/أعطيته ${formatMoney(m.totalGiven, currency)}، المسدّد ${formatMoney(m.totalReceived, currency)}، الحالة: ${m.statusLabel} بمبلغ ${formatMoney(m.absBalance, currency)}.`
      );
      badges.push({ label: `فتح حساب ${debt.personName}`, targetTab: 'debts', targetId: debt.id });
      return;
    }

    if (market && !clause.penName) {
      const m = calculateMarketLedgerMetrics(market);
      replyLines.push(
        `🛒 دفتر ${market.name} (${market.marketName}): ${m.totalSheep} نعجة، الإجمالي النهائي شامل الإيجار والرسوم ${formatMoney(m.finalTotal, currency)}، متوسط الرأس ${formatMoney(m.avgCostPerSheep, currency, true)}.`
      );
      badges.push({ label: `فتح ${market.name}`, targetTab: 'market', targetId: market.id });
      return;
    }

    if (pen) {
      const m = calculatePenMetrics(pen, todayIso);
      replyLines.push(
        `🐑 كشف ${pen.name} (المربي: ${pen.breederName}):\n• رأس المال: ${formatMoney(m.totalCapital, currency)} | المتبقي منه: ${formatMoney(m.capitalBalance, currency)}\n• القطيع الحي: ${m.liveCount} من أصل ${m.purchasedCount} (مباع ${m.soldCount}، نافق ${m.deadCount})\n• إجمالي التكاليف: ${formatMoney(m.totalCosts, currency)} | المبيعات: ${formatMoney(m.totalSales, currency)}\n• سعر النعجة الواحدة: ${formatMoney(m.unitSheepCost, currency, true)} | صافي الربح/الخسارة: ${formatMoney(m.netProfitLoss, currency)}`
      );
      badges.push({ label: `عرض ${pen.name}`, targetTab: 'pens', targetId: pen.id });
      return;
    }

    // Global summary inquiry
    const totalDebtOwedToMe = nextDebts.reduce((acc, d) => {
      const m = calculateDebtAccountMetrics(d);
      return acc + (m.netBalance > 0 ? m.netBalance : 0);
    }, 0);
    const totalDebtIOwe = nextDebts.reduce((acc, d) => {
      const m = calculateDebtAccountMetrics(d);
      return acc + (m.netBalance < 0 ? Math.abs(m.netBalance) : 0);
    }, 0);
    replyLines.push(
      `📌 الملخص العام: لديك ${nextPens.length} أحواش، و${nextMarkets.length} دفاتر سوق، وإجمالي الديون التي لك ${formatMoney(totalDebtOwedToMe, currency)} والتي عليك ${formatMoney(totalDebtIOwe, currency)}.`
    );
    return;
  }

  // 2. Create Pen
  if (clause.intent === 'create_pen') {
    const rawPenName = clause.penName || `حوش ${nextPens.length + 1}`;
    const formattedPenName = rawPenName.startsWith('حوش') ? rawPenName : `حوش ${rawPenName}`;
    let pen = findPenByName(nextPens, formattedPenName);

    if (!pen) {
      const partnerId = createId('partner');
      const ownerName = clause.ownerName || 'المالك';
      const breederName = clause.breederName || 'المربي';
      const durationDays = clause.durationDays || state.settings.defaultCycleDays || 60;
      const breederSharePercent =
        clause.breederSharePercent !== undefined
          ? clause.breederSharePercent
          : state.settings.defaultBreederSharePercent || 50;

      pen = {
        id: createId('pen'),
        name: formattedPenName,
        breederName,
        breederSharePercent,
        partners: [
          {
            id: partnerId,
            name: ownerName,
            capital: 0,
            profitSharePercent: 100,
          },
        ],
        durationDays,
        startDate: null,
        movements: [],
        createdAt: Date.now(),
      };

      if (clause.amount && clause.amount > 0) {
        pen.movements.push({
          id: createId('mv'),
          type: 'capital',
          date: todayIso,
          amount: clause.amount,
          quantity: 0,
          note: `رأس مال افتتاحي — ${ownerName}`,
          partnerId,
          createdAt: Date.now(),
        });
      }

      nextPens.unshift(pen);
      touchedPenIds.add(pen.id);
      replyLines.push(
        `✅ تم إنشاء ${pen.name} (المربي: ${breederName}، المالك/الممول: ${ownerName}، المدة: ${durationDays} يوم)${clause.amount ? ` برأس مال ${formatMoney(clause.amount, currency)}` : ''}.`
      );
      badges.push({ label: `فتح ${pen.name}`, targetTab: 'pens', targetId: pen.id });
    } else {
      if (clause.amount && clause.amount > 0) {
        pen.movements.push({
          id: createId('mv'),
          type: 'capital',
          date: todayIso,
          amount: clause.amount,
          quantity: 0,
          note: clause.note,
          partnerId: pen.partners[0]?.id,
          createdAt: Date.now(),
        });
        replyLines.push(`✅ تم تزويد رأس مال ${pen.name} بمبلغ ${formatMoney(clause.amount, currency)}.`);
      } else {
        replyLines.push(`ℹ️ الحساب ${pen.name} مفتوح مسبقاً وتم تجهيزه لإضافة الحركات.`);
      }
      touchedPenIds.add(pen.id);
      badges.push({ label: `فتح ${pen.name}`, targetTab: 'pens', targetId: pen.id });
    }
    return;
  }

  // 3. Pen Movements (capital, purchase, expense, sale, mortality)
  if (
    clause.intent === 'pen_capital' ||
    clause.intent === 'pen_purchase' ||
    clause.intent === 'pen_expense' ||
    clause.intent === 'pen_sale' ||
    clause.intent === 'pen_mortality'
  ) {
    let pen = findPenByName(nextPens, clause.penName);
    if (!pen && clause.penName) {
      // Auto-create pen in background if named explicitly
      const formattedPenName = clause.penName.startsWith('حوش') ? clause.penName : `حوش ${clause.penName}`;
      const partnerId = createId('partner');
      pen = {
        id: createId('pen'),
        name: formattedPenName,
        breederName: clause.breederName || 'المربي',
        breederSharePercent: state.settings.defaultBreederSharePercent || 50,
        partners: [{ id: partnerId, name: clause.ownerName || 'المالك', capital: 0, profitSharePercent: 100 }],
        durationDays: state.settings.defaultCycleDays || 60,
        startDate: null,
        movements: [],
        createdAt: Date.now(),
      };
      nextPens.unshift(pen);
      replyLines.push(`✅ تم فتح ${pen.name} تلقائياً.`);
    } else if (!pen && nextPens.length === 1) {
      pen = nextPens[0];
    }

    if (!pen) {
      replyLines.push(`⚠️ يرجى تحديد اسم الحوش لهذه الحركة (مثلاً: "في حوش رمزي"): ${clause.rawText}`);
      return;
    }

    if (clause.intent === 'pen_capital') {
      const amt = clause.amount || 0;
      if (amt <= 0) {
        replyLines.push(`⚠️ لم أجد مبلغ التمويل في: "${clause.rawText}"`);
        return;
      }
      pen.movements.push({
        id: createId('mv'),
        type: 'capital',
        date: todayIso,
        amount: amt,
        quantity: 0,
        note: clause.note,
        partnerId: pen.partners[0]?.id,
        createdAt: Date.now(),
      });
      replyLines.push(`✅ تم إضافة تمويل/رأس مال ${formatMoney(amt, currency)} لحساب ${pen.name}.`);
    } else if (clause.intent === 'pen_purchase') {
      const qty = clause.quantity || 1;
      const amt = clause.amount || 0;
      if (!pen.startDate) {
        pen.startDate = todayIso;
      }
      pen.movements.push({
        id: createId('mv'),
        type: 'purchase',
        date: todayIso,
        amount: amt,
        quantity: qty,
        unitPrice: qty > 0 ? amt / qty : amt,
        note: clause.note,
        createdAt: Date.now(),
      });
      replyLines.push(
        `✅ تم تسجيل شراء ${qty} رأس في ${pen.name} بمبلغ ${formatMoney(amt, currency)}${qty > 0 ? ` (${formatMoney(amt / qty, currency, true)}/رأس)` : ''}.`
      );
    } else if (clause.intent === 'pen_expense') {
      const amt = clause.amount || 0;
      if (amt <= 0) {
        replyLines.push(`⚠️ لم أجد مبلغ المصروف في: "${clause.rawText}"`);
        return;
      }
      pen.movements.push({
        id: createId('mv'),
        type: 'expense',
        date: todayIso,
        amount: amt,
        quantity: 0,
        note: clause.note,
        createdAt: Date.now(),
      });
      replyLines.push(`✅ تم خصم مصروف ${formatMoney(amt, currency)} على ${pen.name}.`);
    } else if (clause.intent === 'pen_sale') {
      const qty = clause.quantity || 1;
      const amt = clause.amount || 0;
      pen.movements.push({
        id: createId('mv'),
        type: 'sale',
        date: todayIso,
        amount: amt,
        quantity: qty,
        unitPrice: qty > 0 ? amt / qty : amt,
        note: clause.note,
        createdAt: Date.now(),
      });
      replyLines.push(`✅ تم تسجيل بيع ${qty} رأس من ${pen.name} بمبلغ ${formatMoney(amt, currency)}.`);
    } else if (clause.intent === 'pen_mortality') {
      const qty = clause.quantity || 1;
      pen.movements.push({
        id: createId('mv'),
        type: 'mortality',
        date: todayIso,
        amount: 0,
        quantity: qty,
        note: clause.note,
        createdAt: Date.now(),
      });
      replyLines.push(`✅ تم تسجيل نفوق/موت ${qty} رأس في ${pen.name} وتحديث متوسط سعر النعجة الحية.`);
    }

    touchedPenIds.add(pen.id);
    if (!badges.some((b) => b.targetId === pen!.id)) {
      badges.push({ label: `فتح ${pen.name}`, targetTab: 'pens', targetId: pen.id });
    }
    return;
  }

  // 4. Market Ledger
  if (clause.intent === 'market_ledger') {
    const ledgerName = clause.marketLedgerName || (clause.marketName ? `مشتريات ${clause.marketName}` : `دفتر سوق ${nextMarkets.length + 1}`);
    let ledger = findMarketByName(nextMarkets, ledgerName) || findMarketByName(nextMarkets, clause.marketName);

    if (!ledger) {
      ledger = {
        id: createId('mkt'),
        name: ledgerName,
        marketName: clause.marketName || ledgerName,
        batches: [],
        createdAt: Date.now(),
      };
      nextMarkets.unshift(ledger);
      replyLines.push(`✅ تم إنشاء دفتر سوق "${ledger.name}".`);
    }

    if (clause.quantity && clause.unitPrice) {
      ledger.batches.push({
        id: createId('batch'),
        date: todayIso,
        quantity: clause.quantity,
        unitPrice: clause.unitPrice,
        rentPerHead: clause.rentPerHead || 0,
        feesPerHead: clause.feesPerHead || 0,
        additionalExpenses: clause.additionalExpenses || 0,
        note: clause.note,
        createdAt: Date.now(),
      });
      const lm = calculateMarketLedgerMetrics(ledger);
      replyLines.push(
        `✅ تم تسجيل شراء ${clause.quantity} رأس بسعر ${formatMoney(clause.unitPrice, currency)} في ${ledger.name}. المبلغ النهائي شامل الإيجار والرسوم: ${formatMoney(lm.finalTotal, currency)} (متوسط الرأس ${formatMoney(lm.avgCostPerSheep, currency, true)}).`
      );
    }

    touchedMarketIds.add(ledger.id);
    if (!badges.some((b) => b.targetId === ledger!.id)) {
      badges.push({ label: `فتح ${ledger.name}`, targetTab: 'market', targetId: ledger.id });
    }
    return;
  }

  // 5. Debts & Advances
  if (clause.intent === 'debt_given' || clause.intent === 'debt_received') {
    const pName = clause.personName;
    if (!pName) {
      replyLines.push(`⚠️ يرجى ذكر اسم الشخص لهذه الحركة المالية: "${clause.rawText}"`);
      return;
    }
    const amt = clause.amount || 0;
    if (amt <= 0) {
      replyLines.push(`⚠️ لم أجد المبلغ في: "${clause.rawText}"`);
      return;
    }

    let account = findDebtByName(nextDebts, pName);
    if (!account) {
      account = {
        id: createId('debt'),
        personName: pName,
        transactions: [],
        createdAt: Date.now(),
      };
      nextDebts.unshift(account);
      replyLines.push(`✅ تم فتح حساب دين جديد باسم "${pName}".`);
    }

    account.transactions.push({
      id: createId('dtx'),
      type: clause.intent === 'debt_given' ? 'given' : 'received',
      date: todayIso,
      amount: amt,
      note: clause.note,
      createdAt: Date.now(),
    });

    const dm = calculateDebtAccountMetrics(account);
    replyLines.push(
      `✅ تم تسجيل ${clause.intent === 'debt_given' ? 'صرف/سلفة' : 'استلام/سداد'} ${formatMoney(amt, currency)} لحساب ${account.personName}. الصافي الآن: ${dm.statusLabel} (${formatMoney(dm.absBalance, currency)}).`
    );

    touchedDebtIds.add(account.id);
    if (!badges.some((b) => b.targetId === account!.id)) {
      badges.push({ label: `حساب ${account.personName}`, targetTab: 'debts', targetId: account.id });
    }
  }
}

export function learnWordAndRetry(
  state: AppDataState,
  word: string,
  category: LearnedWord['category'],
  originalInput: string,
  todayIso: string = getTodayIsoDate()
): ChatExecutionOutput {
  const norm = normalizeArabic(word);
  const existing = state.learnedWords.some((lw) => lw.normalized === norm);
  const nextLearnedWords: LearnedWord[] = existing
    ? state.learnedWords
    : [
        {
          id: createId('lw'),
          word: word.trim(),
          normalized: norm,
          category,
          createdAt: Date.now(),
        },
        ...state.learnedWords,
      ];

  const updatedState: AppDataState = {
    ...state,
    learnedWords: nextLearnedWords,
  };

  return executeChatCommand(updatedState, originalInput, todayIso);
}
