import { normalizeArabic } from '../data/arabicDictionary';
import {
  AppDataState,
  ChatActionBadge,
  DebtAccount,
  LearnedWord,
  MarketLedger,
  Pen,
  PenMovementType,
} from '../types/accounting';
import {
  parseArabicCommand,
  ParsedClause,
  stripEntityPrefix,
} from './arabicNlpParser';
import {
  calculateDebtAccountMetrics,
  calculateMarketLedgerMetrics,
  calculatePenMetrics,
  getTodayIsoDate,
} from './calculations';
import { formatMoney } from './formatters';

let lastTimestamp = 0;

function nextTimestamp(): number {
  const now = Date.now();
  lastTimestamp = now > lastTimestamp ? now : lastTimestamp + 1;
  return lastTimestamp;
}

function pickLatestByCreatedAt<T extends { createdAt: number }>(items: T[]): T | undefined {
  let latest: T | undefined;
  for (const item of items) {
    if (!latest || item.createdAt >= latest.createdAt) {
      latest = item;
    }
  }
  return latest;
}

function createId(prefix: string): string {
  return `${prefix}-${nextTimestamp()}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface ChatExecutionOutput {
  nextState: AppDataState;
  replyText: string;
  badges: ChatActionBadge[];
  unknownWords: string[];
}

const MOVEMENT_TYPE_LABELS: Record<PenMovementType, string> = {
  capital: 'رأس مال / تمويل',
  purchase: 'شراء نعاج',
  expense: 'مصروفات',
  sale: 'بيع نعاج',
  mortality: 'موت / نفوق',
};

function findPenByName(pens: Pen[], name?: string, allowFuzzy: boolean = true): Pen | undefined {
  if (!name) return undefined;
  const target = normalizeArabic(name);
  const strippedTarget = stripEntityPrefix(name);

  // 1. Exact or stripped exact match
  const exact = pens.find((p) => {
    const np = normalizeArabic(p.name);
    const sp = stripEntityPrefix(p.name);
    return np === target || (sp && strippedTarget && sp === strippedTarget);
  });
  if (exact || !allowFuzzy) return exact;

  // 2. Token-level containment
  const targetTokens = strippedTarget.split(/\s+/).filter(Boolean);
  if (targetTokens.length === 0) return undefined;
  return pens.find((p) => {
    const pTokens = stripEntityPrefix(p.name).split(/\s+/).filter(Boolean);
    return targetTokens.every((t) => pTokens.includes(t));
  });
}

function findMarketByName(
  ledgers: MarketLedger[],
  name?: string,
  allowFuzzy: boolean = true
): MarketLedger | undefined {
  if (!name) return undefined;
  const target = normalizeArabic(name);
  const strippedTarget = stripEntityPrefix(name);

  const exact = ledgers.find((l) => {
    const nl = normalizeArabic(l.name);
    const nm = normalizeArabic(l.marketName);
    const sl = stripEntityPrefix(l.name);
    return nl === target || nm === target || (sl && strippedTarget && sl === strippedTarget);
  });
  if (exact || !allowFuzzy) return exact;

  const targetTokens = strippedTarget.split(/\s+/).filter(Boolean);
  if (targetTokens.length === 0) return undefined;
  return ledgers.find((l) => {
    const lTokens = `${stripEntityPrefix(l.name)} ${normalizeArabic(l.marketName)}`
      .split(/\s+/)
      .filter(Boolean);
    return targetTokens.every((t) => lTokens.includes(t));
  });
}

function findDebtByName(
  accounts: DebtAccount[],
  name?: string,
  allowFuzzy: boolean = true
): DebtAccount | undefined {
  if (!name) return undefined;
  const target = normalizeArabic(name);
  const strippedTarget = stripEntityPrefix(name);

  const exact = accounts.find((a) => {
    const na = normalizeArabic(a.personName);
    return na === target || na === strippedTarget;
  });
  if (exact || !allowFuzzy) return exact;

  const targetTokens = strippedTarget.split(/\s+/).filter(Boolean);
  if (targetTokens.length === 0) return undefined;
  return accounts.find((a) => {
    const aTokens = normalizeArabic(a.personName).split(/\s+/).filter(Boolean);
    return targetTokens.every((t) => aTokens.includes(t));
  });
}

function formatPenDisplayName(rawName: string): string {
  const cleaned = rawName.trim();
  if (!cleaned) return 'حوش جديد';
  return normalizeArabic(cleaned).startsWith('حوش') ? cleaned : `حوش ${cleaned}`;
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

  const nextPens = state.pens.map((p) => ({
    ...p,
    partners: [...p.partners],
    movements: [...p.movements],
  }));
  const nextMarkets = state.marketLedgers.map((m) => ({
    ...m,
    batches: [...m.batches],
  }));
  const nextDebts = state.debtAccounts.map((d) => ({
    ...d,
    transactions: [...d.transactions],
  }));

  const currency = state.settings.currency || 'ريال';
  const replyLines: string[] = [];
  const badges: ChatActionBadge[] = [];
  const touchedPenIds = new Set<string>();
  const touchedMarketIds = new Set<string>();
  const touchedDebtIds = new Set<string>();

  const hasUnresolvedUnknownClause = parsed.clauses.some(
    (c) => c.intent === 'unknown' && c.unknownWords.length > 0
  );

  if (hasUnresolvedUnknownClause && parsed.unknownWords.length > 0) {
    const wordsList = parsed.unknownWords.map((w) => `«${w}»`).join('، ');
    return {
      nextState: state,
      replyText: `لاحظت مصطلحاً جديداً غير مسجّل في القاموس المحلي: ${wordsList}.\nاختر الدور أو الفعل المناسب له أدناه ليتم حفظه في قاموس التعلّم الذاتي وتنفيذ الأمر فوراً.`,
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
      'لم أتمكن من تحديد العملية بدقة. جرّب مثلاً:\n• "أنشئ حوش جديد باسم رمزي" أو "افتح حساب باسم عبدالله"\n• "عدّل مبلغ آخر حركة إلى 50000"\n• "احذف عملية شراء النعاج من حساب فتيني"\n• "أعطيت أبو عبدالله سلفة 2000"'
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
  // 0A. Delete Entity (Pen, Market Ledger, or Debt Account)
  if (clause.intent === 'delete_entity') {
    const lookupName = clause.penName || clause.marketLedgerName || clause.personName;
    if (!lookupName) {
      replyLines.push('⚠️ يرجى تحديد اسم الحوش أو الدفتر أو الحساب المراد حذفه.');
      return;
    }

    if (clause.targetEntityKind === 'pen' || (!clause.targetEntityKind && findPenByName(nextPens, lookupName))) {
      const pen = findPenByName(nextPens, lookupName);
      if (pen) {
        const idx = nextPens.findIndex((p) => p.id === pen.id);
        if (idx !== -1) nextPens.splice(idx, 1);
        touchedPenIds.delete(pen.id);
        replyLines.push(`🗑️ تم حذف ${pen.name} بالكامل وتحديث جميع الأرصدة الإجمالية.`);
        return;
      }
    }

    if (clause.targetEntityKind === 'market' || (!clause.targetEntityKind && findMarketByName(nextMarkets, lookupName))) {
      const ledger = findMarketByName(nextMarkets, lookupName);
      if (ledger) {
        const idx = nextMarkets.findIndex((m) => m.id === ledger.id);
        if (idx !== -1) nextMarkets.splice(idx, 1);
        replyLines.push(`🗑️ تم حذف دفتر السوق "${ledger.name}" بالكامل.`);
        return;
      }
    }

    if (clause.targetEntityKind === 'debt' || findDebtByName(nextDebts, lookupName)) {
      const debt = findDebtByName(nextDebts, lookupName);
      if (debt) {
        const idx = nextDebts.findIndex((d) => d.id === debt.id);
        if (idx !== -1) nextDebts.splice(idx, 1);
        replyLines.push(`🗑️ تم حذف حساب "${debt.personName}" بالكامل وتحديث صافي الديون.`);
        return;
      }
    }

    replyLines.push(`⚠️ لم أجد حساباً أو حوشاً مطابقاً لاسم «${lookupName}».`);
    return;
  }

  // 0B. Delete Movement ("احذف عملية شراء النعاج من حساب فتيني" أو "احذف آخر حركة في حوش رمزي")
  if (clause.intent === 'delete_movement') {
    const lookupName = clause.penName || clause.marketLedgerName || clause.personName;
    const pen = lookupName
      ? findPenByName(nextPens, lookupName)
      : nextPens.length === 1
      ? nextPens[0]
      : undefined;

    if (pen) {
      let candidates = pen.movements;
      if (clause.targetMovementType) {
        candidates = candidates.filter((m) => m.type === clause.targetMovementType);
      }
      if (candidates.length === 0) {
        replyLines.push(`⚠️ لا توجد حركة مطابقة لحذفها في ${pen.name}.`);
        return;
      }
      const targetMv = pickLatestByCreatedAt(candidates)!;
      pen.movements = pen.movements.filter((m) => m.id !== targetMv.id);
      touchedPenIds.add(pen.id);
      replyLines.push(
        `🗑️ تم حذف حركة «${MOVEMENT_TYPE_LABELS[targetMv.type]}»${targetMv.amount > 0 ? ` (${formatMoney(targetMv.amount, currency)})` : ''} من ${pen.name} وإعادة الحساب فوراً.`
      );
      badges.push({ label: `فتح ${pen.name}`, targetTab: 'pens', targetId: pen.id });
      return;
    }

    const market = lookupName ? findMarketByName(nextMarkets, lookupName) : undefined;
    if (market) {
      if (market.batches.length === 0) {
        replyLines.push(`⚠️ لا توجد دفعات شراء لحذفها في ${market.name}.`);
        return;
      }
      const targetBatch = pickLatestByCreatedAt(market.batches)!;
      market.batches = market.batches.filter((b) => b.id !== targetBatch.id);
      const lm = calculateMarketLedgerMetrics(market);
      replyLines.push(
        `🗑️ تم حذف دفعة ${targetBatch.quantity} نعجة من ${market.name}. الإجمالي الآن: ${formatMoney(lm.finalTotal, currency)}.`
      );
      badges.push({ label: `فتح ${market.name}`, targetTab: 'market', targetId: market.id });
      return;
    }

    const debt = lookupName ? findDebtByName(nextDebts, lookupName) : undefined;
    if (debt) {
      if (debt.transactions.length === 0) {
        replyLines.push(`⚠️ لا توجد معاملات لحذفها في حساب ${debt.personName}.`);
        return;
      }
      const targetTx = pickLatestByCreatedAt(debt.transactions)!;
      debt.transactions = debt.transactions.filter((t) => t.id !== targetTx.id);
      const dm = calculateDebtAccountMetrics(debt);
      replyLines.push(
        `🗑️ تم حذف معاملة (${formatMoney(targetTx.amount, currency)}) من حساب ${debt.personName}. الصافي الآن: ${dm.statusLabel} (${formatMoney(dm.absBalance, currency)}).`
      );
      badges.push({ label: `حساب ${debt.personName}`, targetTab: 'debts', targetId: debt.id });
      return;
    }

    // If no entity name given, delete globally latest movement across pens
    if (!lookupName) {
      let bestPen: Pen | undefined;
      let bestMvCreated = -1;
      let bestMvId = '';
      for (let i = nextPens.length - 1; i >= 0; i--) {
        const p = nextPens[i];
        for (const mv of p.movements) {
          if (clause.targetMovementType && mv.type !== clause.targetMovementType) continue;
          if (mv.createdAt >= bestMvCreated) {
            bestMvCreated = mv.createdAt;
            bestPen = p;
            bestMvId = mv.id;
          }
        }
      }
      if (bestPen && bestMvId) {
        const removed = bestPen.movements.find((m) => m.id === bestMvId)!;
        bestPen.movements = bestPen.movements.filter((m) => m.id !== bestMvId);
        touchedPenIds.add(bestPen.id);
        replyLines.push(
          `🗑️ تم حذف آخر حركة (${MOVEMENT_TYPE_LABELS[removed.type]}) من ${bestPen.name}.`
        );
        badges.push({ label: `فتح ${bestPen.name}`, targetTab: 'pens', targetId: bestPen.id });
        return;
      }
    }

    replyLines.push(`⚠️ لم أجد الحساب أو الحركة المطلوب حذفها في: "${clause.rawText}"`);
    return;
  }

  // 0C. Edit Entity (Pen/Market/Debt name, duration, breeder share, breeder name)
  if (clause.intent === 'edit_entity') {
    const lookupName = clause.penName || clause.marketLedgerName || clause.personName;
    const pen = lookupName ? findPenByName(nextPens, lookupName) : nextPens[0];

    if (pen && (!clause.targetEntityKind || clause.targetEntityKind === 'pen')) {
      if (clause.editField === 'name' && clause.newName) {
        const oldName = pen.name;
        pen.name = formatPenDisplayName(clause.newName);
        touchedPenIds.add(pen.id);
        replyLines.push(`✏️ تم تعديل اسم ${oldName} إلى ${pen.name}.`);
      } else if (clause.editField === 'duration' && clause.durationDays) {
        pen.durationDays = clause.durationDays;
        touchedPenIds.add(pen.id);
        replyLines.push(`✏️ تم تعديل مدة دورة ${pen.name} إلى ${pen.durationDays} يوم.`);
      } else if (clause.editField === 'breeder_share' && clause.breederSharePercent !== undefined) {
        pen.breederSharePercent = clause.breederSharePercent;
        touchedPenIds.add(pen.id);
        replyLines.push(`✏️ تم تعديل نسبة المربي في ${pen.name} إلى ${pen.breederSharePercent}%.`);
      } else if (clause.editField === 'breeder_name' && clause.newName) {
        pen.breederName = clause.newName;
        touchedPenIds.add(pen.id);
        replyLines.push(`✏️ تم تعديل اسم المربي في ${pen.name} إلى ${pen.breederName}.`);
      } else {
        replyLines.push(`⚠️ لم أتمكن من تحديد القيمة الجديدة لتعديل ${pen.name}.`);
        return;
      }
      badges.push({ label: `فتح ${pen.name}`, targetTab: 'pens', targetId: pen.id });
      return;
    }

    const debt = lookupName ? findDebtByName(nextDebts, lookupName) : undefined;
    if (debt && clause.editField === 'name' && clause.newName) {
      const oldName = debt.personName;
      debt.personName = clause.newName;
      replyLines.push(`✏️ تم تعديل اسم الحساب من «${oldName}» إلى «${debt.personName}».`);
      badges.push({ label: `حساب ${debt.personName}`, targetTab: 'debts', targetId: debt.id });
      return;
    }

    const market = lookupName ? findMarketByName(nextMarkets, lookupName) : undefined;
    if (market && clause.editField === 'name' && clause.newName) {
      const oldName = market.name;
      market.name = clause.newName;
      replyLines.push(`✏️ تم تعديل اسم الدفتر من «${oldName}» إلى «${market.name}».`);
      badges.push({ label: `فتح ${market.name}`, targetTab: 'market', targetId: market.id });
      return;
    }

    replyLines.push(`⚠️ لم أجد الحساب المطلوب تعديله: "${clause.rawText}"`);
    return;
  }

  // 0D. Edit Movement ("عدّل مبلغ آخر حركة إلى 50000" / "عدّل مبلغ آخر حركة في حوش رمزي إلى 50000")
  if (clause.intent === 'edit_movement') {
    const newVal = clause.editField === 'quantity' ? clause.quantity : clause.amount;
    if (newVal === undefined || newVal < 0) {
      replyLines.push(`⚠️ يرجى تحديد المبلغ أو العدد الجديد للتعديل: "${clause.rawText}"`);
      return;
    }

    const lookupName = clause.penName || clause.marketLedgerName || clause.personName;
    if (lookupName) {
      const pen = findPenByName(nextPens, lookupName);
      if (pen) {
        let candidates = pen.movements;
        if (clause.targetMovementType) {
          candidates = candidates.filter((m) => m.type === clause.targetMovementType);
        }
        if (candidates.length === 0) {
          replyLines.push(`⚠️ لا توجد حركات لتعديلها في ${pen.name}.`);
          return;
        }
        const targetMv = pickLatestByCreatedAt(candidates)!;
        if (clause.editField === 'quantity') {
          targetMv.quantity = Math.max(1, Math.round(newVal));
          if (targetMv.amount > 0) targetMv.unitPrice = targetMv.amount / targetMv.quantity;
        } else {
          targetMv.amount = newVal;
          if (targetMv.quantity > 0) targetMv.unitPrice = newVal / targetMv.quantity;
        }
        touchedPenIds.add(pen.id);
        replyLines.push(
          `✏️ تم تعديل ${MOVEMENT_TYPE_LABELS[targetMv.type]} في ${pen.name} إلى ${
            clause.editField === 'quantity'
              ? `${targetMv.quantity} رأس`
              : formatMoney(targetMv.amount, currency)
          } وإعادة حساب الأرصدة فوراً.`
        );
        badges.push({ label: `فتح ${pen.name}`, targetTab: 'pens', targetId: pen.id });
        return;
      }

      const debt = findDebtByName(nextDebts, lookupName);
      if (debt && debt.transactions.length > 0) {
        const targetTx = pickLatestByCreatedAt(debt.transactions)!;
        targetTx.amount = newVal;
        const dm = calculateDebtAccountMetrics(debt);
        replyLines.push(
          `✏️ تم تعديل آخر معاملة في حساب ${debt.personName} إلى ${formatMoney(newVal, currency)}. الصافي الآن: ${dm.statusLabel} (${formatMoney(dm.absBalance, currency)}).`
        );
        badges.push({ label: `حساب ${debt.personName}`, targetTab: 'debts', targetId: debt.id });
        return;
      }
    }

    // No explicit entity: locate globally latest movement across Pens & Debts by createdAt
    let latestKind: 'pen' | 'debt' | null = null;
    let latestCreatedAt = -1;
    let latestPen: Pen | undefined;
    let latestMvId = '';
    let latestDebt: DebtAccount | undefined;
    let latestTxId = '';

    for (let i = nextPens.length - 1; i >= 0; i--) {
      const p = nextPens[i];
      for (const mv of p.movements) {
        if (clause.targetMovementType && mv.type !== clause.targetMovementType) continue;
        if (mv.createdAt >= latestCreatedAt) {
          latestCreatedAt = mv.createdAt;
          latestKind = 'pen';
          latestPen = p;
          latestMvId = mv.id;
        }
      }
    }
    if (!clause.targetMovementType) {
      for (let i = nextDebts.length - 1; i >= 0; i--) {
        const d = nextDebts[i];
        for (const tx of d.transactions) {
          if (tx.createdAt >= latestCreatedAt) {
            latestCreatedAt = tx.createdAt;
            latestKind = 'debt';
            latestDebt = d;
            latestTxId = tx.id;
          }
        }
      }
    }

    if (latestKind === 'pen' && latestPen) {
      const targetMv = latestPen.movements.find((m) => m.id === latestMvId)!;
      if (clause.editField === 'quantity') {
        targetMv.quantity = Math.max(1, Math.round(newVal));
        if (targetMv.amount > 0) targetMv.unitPrice = targetMv.amount / targetMv.quantity;
      } else {
        targetMv.amount = newVal;
        if (targetMv.quantity > 0) targetMv.unitPrice = newVal / targetMv.quantity;
      }
      touchedPenIds.add(latestPen.id);
      replyLines.push(
        `✏️ تم تعديل مبلغ آخر حركة (${MOVEMENT_TYPE_LABELS[targetMv.type]}) في ${latestPen.name} إلى ${
          clause.editField === 'quantity'
            ? `${targetMv.quantity} رأس`
            : formatMoney(targetMv.amount, currency)
        }.`
      );
      badges.push({ label: `فتح ${latestPen.name}`, targetTab: 'pens', targetId: latestPen.id });
      return;
    }

    if (latestKind === 'debt' && latestDebt) {
      const targetTx = latestDebt.transactions.find((t) => t.id === latestTxId)!;
      targetTx.amount = newVal;
      const dm = calculateDebtAccountMetrics(latestDebt);
      replyLines.push(
        `✏️ تم تعديل مبلغ آخر معاملة في حساب ${latestDebt.personName} إلى ${formatMoney(newVal, currency)}. الصافي الآن: ${dm.statusLabel} (${formatMoney(dm.absBalance, currency)}).`
      );
      badges.push({ label: `حساب ${latestDebt.personName}`, targetTab: 'debts', targetId: latestDebt.id });
      return;
    }

    replyLines.push('⚠️ لم أجد حركة سابقة لتعديلها.');
    return;
  }

  // 1. Inquiry
  if (clause.intent === 'inquiry') {
    const pen = findPenByName(nextPens, clause.penName) || (!clause.personName && !clause.marketLedgerName && nextPens.length === 1 ? nextPens[0] : undefined);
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
    const formattedPenName = formatPenDisplayName(rawPenName);
    let pen = findPenByName(nextPens, formattedPenName, false);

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
        createdAt: nextTimestamp(),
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
          createdAt: nextTimestamp(),
        });
      }

      nextPens.unshift(pen);
      touchedPenIds.add(pen.id);
      replyLines.push(
        `✅ تم إنشاء ${pen.name} بنجاح (المربي: ${breederName}، المالك/الممول: ${ownerName}، المدة: ${durationDays} يوم)${clause.amount ? ` برأس مال ${formatMoney(clause.amount, currency)}` : ''}.`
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
          createdAt: nextTimestamp(),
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

  // 2B. Create Market Ledger (without batches)
  if (clause.intent === 'create_market') {
    const ledgerName = clause.marketLedgerName || clause.marketName || `دفتر سوق ${nextMarkets.length + 1}`;
    let ledger = findMarketByName(nextMarkets, ledgerName, false);
    if (!ledger) {
      ledger = {
        id: createId('mkt'),
        name: ledgerName,
        marketName: clause.marketName || ledgerName,
        batches: [],
        createdAt: nextTimestamp(),
      };
      nextMarkets.unshift(ledger);
      replyLines.push(`✅ تم فتح دفتر سوق جديد باسم "${ledger.name}".`);
    } else {
      replyLines.push(`ℹ️ دفتر السوق "${ledger.name}" موجود مسبقاً.`);
    }
    badges.push({ label: `فتح ${ledger.name}`, targetTab: 'market', targetId: ledger.id });
    return;
  }

  // 2C. Create Debt Account ("افتح حساب باسم عبدالله")
  if (clause.intent === 'create_debt') {
    const pName = clause.personName;
    if (!pName) {
      replyLines.push('⚠️ يرجى تحديد اسم الشخص لفتح الحساب.');
      return;
    }
    let account = findDebtByName(nextDebts, pName, false);
    if (!account) {
      account = {
        id: createId('debt'),
        personName: pName,
        transactions: [],
        createdAt: nextTimestamp(),
      };
      nextDebts.unshift(account);
      replyLines.push(`✅ تم فتح حساب شخصي جديد باسم "${account.personName}".`);
    } else {
      replyLines.push(`ℹ️ حساب "${account.personName}" مفتوح مسبقاً.`);
    }
    badges.push({ label: `حساب ${account.personName}`, targetTab: 'debts', targetId: account.id });
    return;
  }

  // 3. Pen Movements
  if (
    clause.intent === 'pen_capital' ||
    clause.intent === 'pen_purchase' ||
    clause.intent === 'pen_expense' ||
    clause.intent === 'pen_sale' ||
    clause.intent === 'pen_mortality'
  ) {
    let pen = findPenByName(nextPens, clause.penName);
    if (!pen && clause.penName) {
      const formattedPenName = formatPenDisplayName(clause.penName);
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
        createdAt: nextTimestamp(),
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
        createdAt: nextTimestamp(),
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
        createdAt: nextTimestamp(),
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
        createdAt: nextTimestamp(),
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
        createdAt: nextTimestamp(),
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
        createdAt: nextTimestamp(),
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
    const ledgerName =
      clause.marketLedgerName ||
      (clause.marketName ? `مشتريات ${clause.marketName}` : `دفتر سوق ${nextMarkets.length + 1}`);
    let ledger = findMarketByName(nextMarkets, ledgerName) || findMarketByName(nextMarkets, clause.marketName);

    if (!ledger) {
      ledger = {
        id: createId('mkt'),
        name: ledgerName,
        marketName: clause.marketName || ledgerName,
        batches: [],
        createdAt: nextTimestamp(),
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
        createdAt: nextTimestamp(),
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
        createdAt: nextTimestamp(),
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
      createdAt: nextTimestamp(),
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
    ? state.learnedWords.map((lw) => (lw.normalized === norm ? { ...lw, category } : lw))
    : [
        {
          id: createId('lw'),
          word: word.trim(),
          normalized: norm,
          category,
          createdAt: nextTimestamp(),
        },
        ...state.learnedWords,
      ];

  const updatedState: AppDataState = {
    ...state,
    learnedWords: nextLearnedWords,
  };

  return executeChatCommand(updatedState, originalInput, todayIso);
}
