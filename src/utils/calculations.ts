import {
  AppDataState,
  DebtAccount,
  MarketBatch,
  MarketLedger,
  Pen,
} from '../types/accounting';

export interface PartnerDistribution {
  partnerId: string;
  name: string;
  contributedCapital: number;
  poolSharePercent: number;
  effectiveProfitPercent: number;
  profitOrLossAmount: number;
  totalDue: number;
}

export interface PenMetrics {
  totalCapital: number;
  capitalBalance: number;
  purchasedCount: number;
  soldCount: number;
  deadCount: number;
  liveCount: number;
  purchaseCost: number;
  totalExpenses: number;
  totalCosts: number;
  totalSales: number;
  unitSheepCost: number;
  netProfitLoss: number;
  effectiveStartDate: string;
  elapsedDays: number;
  remainingDays: number;
  isReadyForSale: boolean;
  breederProfit: number;
  fundersProfitPool: number;
  partnerDistributions: PartnerDistribution[];
}

function parseIsoDateLocal(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function diffDaysBetween(startIso: string, endIso: string): number {
  const start = parseIsoDateLocal(startIso);
  const end = parseIsoDateLocal(endIso);
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / msPerDay));
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculatePenMetrics(pen: Pen, referenceDateIso: string = getTodayIsoDate()): PenMetrics {
  let capitalFromMovements = 0;
  let purchaseCost = 0;
  let totalExpenses = 0;
  let totalSales = 0;
  let purchasedCount = 0;
  let soldCount = 0;
  let deadCount = 0;
  let earliestPurchaseDate: string | null = null;

  const partnerMovementCapital = new Map<string, number>();
  let unassignedMovementCapital = 0;

  for (const mv of pen.movements) {
    switch (mv.type) {
      case 'capital':
        capitalFromMovements += mv.amount;
        if (mv.partnerId) {
          partnerMovementCapital.set(
            mv.partnerId,
            (partnerMovementCapital.get(mv.partnerId) ?? 0) + mv.amount
          );
        } else {
          unassignedMovementCapital += mv.amount;
        }
        break;
      case 'purchase':
        purchaseCost += mv.amount;
        purchasedCount += mv.quantity;
        if (!earliestPurchaseDate || mv.date < earliestPurchaseDate) {
          earliestPurchaseDate = mv.date;
        }
        break;
      case 'expense':
        totalExpenses += mv.amount;
        break;
      case 'sale':
        totalSales += mv.amount;
        soldCount += mv.quantity;
        break;
      case 'mortality':
        deadCount += mv.quantity;
        break;
    }
  }

  const basePartnersCapital = pen.partners.reduce((acc, p) => acc + p.capital, 0);
  const totalCapital = basePartnersCapital + capitalFromMovements;
  const totalCosts = purchaseCost + totalExpenses;
  const capitalBalance = totalCapital - totalCosts + totalSales;
  const liveCount = Math.max(0, purchasedCount - soldCount - deadCount);
  const unitSheepCost = liveCount > 0 ? totalCosts / liveCount : 0;
  const netProfitLoss = totalSales - totalCosts;

  const createdIso = new Date(pen.createdAt).toISOString().slice(0, 10);
  const effectiveStartDate = pen.startDate || earliestPurchaseDate || createdIso;
  const elapsedDays = diffDaysBetween(effectiveStartDate, referenceDateIso);
  const remainingDays = Math.max(0, pen.durationDays - elapsedDays);
  const isReadyForSale = elapsedDays >= pen.durationDays && liveCount > 0;

  // Profit distribution
  const breederPct = Math.min(100, Math.max(0, pen.breederSharePercent));
  const fundersPctTotal = 100 - breederPct;

  const breederProfit = netProfitLoss > 0 ? netProfitLoss * (breederPct / 100) : 0;
  const fundersProfitPool = netProfitLoss > 0 ? netProfitLoss - breederProfit : netProfitLoss;

  const partners = pen.partners.length > 0
    ? pen.partners
    : [
        {
          id: 'default-funder',
          name: 'المالك / الممول',
          capital: 0,
          profitSharePercent: 100,
        },
      ];

  const totalPartnerShareWeights = partners.reduce((acc, p) => acc + Math.max(0, p.profitSharePercent), 0);

  // First compute each partner's direct capital so we can allocate unassigned capital fairly
  const directCapitals = partners.map(
    (p) => p.capital + (partnerMovementCapital.get(p.id) ?? 0)
  );
  const totalDirectCapital = directCapitals.reduce((a, b) => a + b, 0);

  const partnerDistributions: PartnerDistribution[] = partners.map((p, idx) => {
    const shareWeight =
      totalPartnerShareWeights > 0
        ? Math.max(0, p.profitSharePercent) / totalPartnerShareWeights
        : 1 / partners.length;

    const capitalWeight =
      totalDirectCapital > 0 ? directCapitals[idx] / totalDirectCapital : shareWeight;

    const contributedCapital = directCapitals[idx] + unassignedMovementCapital * capitalWeight;

    // On profit: split by partner shareWeight; on loss: split by capital weight (standard partnership rule)
    const profitOrLossAmount =
      netProfitLoss >= 0
        ? fundersProfitPool * shareWeight
        : fundersProfitPool * capitalWeight;

    return {
      partnerId: p.id,
      name: p.name,
      contributedCapital,
      poolSharePercent: shareWeight * 100,
      effectiveProfitPercent: fundersPctTotal * shareWeight,
      profitOrLossAmount,
      totalDue: contributedCapital + profitOrLossAmount,
    };
  });

  return {
    totalCapital,
    capitalBalance,
    purchasedCount,
    soldCount,
    deadCount,
    liveCount,
    purchaseCost,
    totalExpenses,
    totalCosts,
    totalSales,
    unitSheepCost,
    netProfitLoss,
    effectiveStartDate,
    elapsedDays,
    remainingDays,
    isReadyForSale,
    breederProfit,
    fundersProfitPool,
    partnerDistributions,
  };
}

export interface MarketBatchMetrics {
  sheepCost: number;
  rentCost: number;
  feesCost: number;
  additionalExpenses: number;
  finalTotal: number;
  avgCostPerSheep: number;
}

export function calculateMarketBatchMetrics(batch: MarketBatch): MarketBatchMetrics {
  const sheepCost = batch.quantity * batch.unitPrice;
  const rentCost = batch.quantity * batch.rentPerHead;
  const feesCost = batch.quantity * batch.feesPerHead;
  const additionalExpenses = batch.additionalExpenses;
  const finalTotal = sheepCost + rentCost + feesCost + additionalExpenses;
  const avgCostPerSheep = batch.quantity > 0 ? finalTotal / batch.quantity : 0;

  return {
    sheepCost,
    rentCost,
    feesCost,
    additionalExpenses,
    finalTotal,
    avgCostPerSheep,
  };
}

export interface MarketLedgerMetrics {
  totalSheep: number;
  totalSheepCost: number;
  totalRent: number;
  totalFees: number;
  totalAdditionalExpenses: number;
  finalTotal: number;
  avgCostPerSheep: number;
  avgRentPerHead: number;
  avgFeesPerHead: number;
}

export function calculateMarketLedgerMetrics(ledger: MarketLedger): MarketLedgerMetrics {
  let totalSheep = 0;
  let totalSheepCost = 0;
  let totalRent = 0;
  let totalFees = 0;
  let totalAdditionalExpenses = 0;

  for (const batch of ledger.batches) {
    totalSheep += batch.quantity;
    totalSheepCost += batch.quantity * batch.unitPrice;
    totalRent += batch.quantity * batch.rentPerHead;
    totalFees += batch.quantity * batch.feesPerHead;
    totalAdditionalExpenses += batch.additionalExpenses;
  }

  const finalTotal = totalSheepCost + totalRent + totalFees + totalAdditionalExpenses;
  const avgCostPerSheep = totalSheep > 0 ? finalTotal / totalSheep : 0;

  return {
    totalSheep,
    totalSheepCost,
    totalRent,
    totalFees,
    totalAdditionalExpenses,
    finalTotal,
    avgCostPerSheep,
    avgRentPerHead: totalSheep > 0 ? totalRent / totalSheep : 0,
    avgFeesPerHead: totalSheep > 0 ? totalFees / totalSheep : 0,
  };
}

export type DebtStatus = 'owed_to_me' | 'i_owe' | 'settled';

export interface DebtAccountMetrics {
  totalGiven: number;
  totalReceived: number;
  netBalance: number; // positive = لي عندهم, negative = لهم عندي
  absBalance: number;
  status: DebtStatus;
  statusLabel: string;
}

export function calculateDebtAccountMetrics(account: DebtAccount): DebtAccountMetrics {
  let totalGiven = 0;
  let totalReceived = 0;

  for (const tx of account.transactions) {
    if (tx.type === 'given') {
      totalGiven += tx.amount;
    } else {
      totalReceived += tx.amount;
    }
  }

  const netBalance = totalGiven - totalReceived;
  const absBalance = Math.abs(netBalance);
  let status: DebtStatus = 'settled';
  let statusLabel = 'خالص';

  if (netBalance > 0.001) {
    status = 'owed_to_me';
    statusLabel = 'لي عندهم';
  } else if (netBalance < -0.001) {
    status = 'i_owe';
    statusLabel = 'لهم عندي';
  }

  return {
    totalGiven,
    totalReceived,
    netBalance,
    absBalance,
    status,
    statusLabel,
  };
}

export interface GlobalDashboardSummary {
  totalPens: number;
  readyPensCount: number;
  totalLiveSheep: number;
  totalPensCapital: number;
  totalPensCapitalBalance: number;
  totalPensNetProfit: number;
  totalMarketSpent: number;
  totalMarketSheep: number;
  totalOwedToMe: number;
  totalIOwe: number;
  netDebtPosition: number;
}

export function calculateGlobalSummary(state: AppDataState, refDate?: string): GlobalDashboardSummary {
  let readyPensCount = 0;
  let totalLiveSheep = 0;
  let totalPensCapital = 0;
  let totalPensCapitalBalance = 0;
  let totalPensNetProfit = 0;

  for (const pen of state.pens) {
    const m = calculatePenMetrics(pen, refDate);
    if (m.isReadyForSale) readyPensCount++;
    totalLiveSheep += m.liveCount;
    totalPensCapital += m.totalCapital;
    totalPensCapitalBalance += m.capitalBalance;
    totalPensNetProfit += m.netProfitLoss;
  }

  let totalMarketSpent = 0;
  let totalMarketSheep = 0;
  for (const ledger of state.marketLedgers) {
    const m = calculateMarketLedgerMetrics(ledger);
    totalMarketSpent += m.finalTotal;
    totalMarketSheep += m.totalSheep;
  }

  let totalOwedToMe = 0;
  let totalIOwe = 0;
  for (const acc of state.debtAccounts) {
    const m = calculateDebtAccountMetrics(acc);
    if (m.netBalance > 0) totalOwedToMe += m.netBalance;
    else if (m.netBalance < 0) totalIOwe += Math.abs(m.netBalance);
  }

  return {
    totalPens: state.pens.length,
    readyPensCount,
    totalLiveSheep,
    totalPensCapital,
    totalPensCapitalBalance,
    totalPensNetProfit,
    totalMarketSpent,
    totalMarketSheep,
    totalOwedToMe,
    totalIOwe,
    netDebtPosition: totalOwedToMe - totalIOwe,
  };
}
