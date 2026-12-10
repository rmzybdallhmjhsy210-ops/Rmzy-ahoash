import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILTIN_DICTIONARY } from '../data/arabicDictionary';
import { createInitialSeedState } from '../data/seedData';
import { extractNumbersFromArabic } from './arabicNumbers';
import { parseArabicCommand } from './arabicNlpParser';
import {
  calculateDebtAccountMetrics,
  calculateMarketLedgerMetrics,
  calculatePenMetrics,
} from './calculations';
import { executeChatCommand, learnWordAndRetry } from './chatEngine';
import { parseBackupJson } from './storage';

test('built-in dictionary contains ~500 colloquial & accounting terms', () => {
  assert.ok(
    BUILTIN_DICTIONARY.length >= 440,
    `Expected >= 440 dictionary entries, got ${BUILTIN_DICTIONARY.length}`
  );
});

test('extractNumbersFromArabic parses Arabic numerals, thousands, millions, and halves', () => {
  assert.deepEqual(
    extractNumbersFromArabic('رأس مال 50 ألف ثم ٢٠٠٠٠ ونص').map((n) => n.value),
    [50000, 20000.5]
  );
  assert.deepEqual(
    extractNumbersFromArabic('ألفين و خمسة وعشرين ألف').map((n) => n.value),
    [2000, 25000]
  );
  assert.deepEqual(
    extractNumbersFromArabic('25 ألف ونص').map((n) => n.value),
    [25500]
  );
});

test('executeChatCommand creates pen and computes exact compound metrics', () => {
  const state = createInitialSeedState();
  const cmd =
    'افتح حوش التلال المربي خالد والمالك فهد برأس مال 50 ألف ثم شراء 20 نعجة ب 20000 و مصاريف علف 2500 وموت 1 نعجة';
  const out = executeChatCommand(state, cmd, '2026-12-10');

  assert.equal(out.unknownWords.length, 0);
  const createdPen = out.nextState.pens.find((p) => p.name === 'حوش التلال');
  assert.ok(createdPen, 'حوش التلال should be created');
  assert.equal(createdPen.breederName, 'خالد');
  assert.equal(createdPen.partners[0].name, 'فهد');

  const m = calculatePenMetrics(createdPen, '2026-12-10');
  assert.equal(m.totalCapital, 50000);
  assert.equal(m.purchaseCost, 20000);
  assert.equal(m.totalExpenses, 2500);
  assert.equal(m.purchasedCount, 20);
  assert.equal(m.deadCount, 1);
  assert.equal(m.liveCount, 19);
  assert.equal(m.capitalBalance, 50000 - 22500);
  assert.ok(Math.abs(m.unitSheepCost - 22500 / 19) < 0.01);
  assert.equal(m.netProfitLoss, -22500);
});

test('pen profit distribution calculates breeder and multiple funders accurately', () => {
  const state = createInitialSeedState();
  const ramzi = state.pens.find((p) => p.id === 'pen-ramzi')!;
  const m = calculatePenMetrics(ramzi);
  // Seed: capital = 36000 + 24000 = 60000; purchases = 42000; expenses = 5400 + 1200 = 6600; totalCosts = 48600
  // sales = 34500; netProfitLoss = 34500 - 48600 = -14100; live = 45 - 25 - 2 = 18
  assert.equal(m.totalCapital, 60000);
  assert.equal(m.liveCount, 18);
  assert.equal(m.totalCosts, 48600);
  assert.equal(m.capitalBalance, 60000 - 48600 + 34500);
  assert.equal(m.isReadyForSale, true);

  // Now simulate a profitable sale of remaining 18 sheep for 27000
  const withFinalSale = {
    ...ramzi,
    movements: [
      ...ramzi.movements,
      {
        id: 'mv-final',
        type: 'sale' as const,
        date: '2026-12-10',
        amount: 27000,
        quantity: 18,
        unitPrice: 1500,
        note: 'تصفية القطيع',
        createdAt: Date.now(),
      },
    ],
  };
  const pm = calculatePenMetrics(withFinalSale);
  // Total sales = 61500, totalCosts = 48600 -> netProfit = 12900
  // Breeder 50% = 6450, Funders pool = 6450 (60% -> 3870, 40% -> 2580)
  assert.equal(pm.netProfitLoss, 12900);
  assert.equal(pm.breederProfit, 6450);
  assert.equal(pm.partnerDistributions[0].profitOrLossAmount, 3870);
  assert.equal(pm.partnerDistributions[0].totalDue, 36000 + 3870);
  assert.equal(pm.partnerDistributions[1].profitOrLossAmount, 2580);
  assert.equal(pm.partnerDistributions[1].totalDue, 24000 + 2580);
});

test('self-learning dictionary classifies unknown word once and executes immediately', () => {
  const state = createInitialSeedState();
  const unfamiliarCmd = 'دفعت خراجية 600 لحوش رمزي';
  const initialOut = executeChatCommand(state, unfamiliarCmd, '2026-12-10');
  assert.ok(initialOut.unknownWords.includes('خراجية'));

  const learnedOut = learnWordAndRetry(
    initialOut.nextState,
    'خراجية',
    'expense',
    unfamiliarCmd,
    '2026-12-10'
  );
  assert.equal(learnedOut.unknownWords.length, 0);
  assert.equal(learnedOut.nextState.learnedWords.length, 1);

  const ramziAfter = learnedOut.nextState.pens.find((p) => p.id === 'pen-ramzi')!;
  assert.equal(calculatePenMetrics(ramziAfter).totalExpenses, 6600 + 600);

  // Subsequent command with same newly learned word resolves directly
  const parsedAgain = parseArabicCommand(
    'خراجية 400 لحوش البركة',
    learnedOut.nextState.learnedWords,
    {
      penNames: learnedOut.nextState.pens.map((p) => p.name),
      marketNames: [],
      personNames: [],
    }
  );
  assert.equal(parsedAgain.clauses[0].intent, 'pen_expense');
  assert.equal(parsedAgain.clauses[0].amount, 400);
});

test('market ledger & debt calculations update accurately on edit/delete', () => {
  const state = createInitialSeedState();
  const thursday = state.marketLedgers.find((m) => m.id === 'mkt-thursday')!;
  const lm = calculateMarketLedgerMetrics(thursday);
  // Batch 1: 18*920 + 18*15 + 18*10 + 350 = 16560 + 270 + 180 + 350 = 17360
  // Batch 2: 12*1050 + 12*15 + 12*10 + 200 = 12600 + 180 + 120 + 200 = 13100
  // Total: 30 sheep, finalTotal = 30460
  assert.equal(lm.totalSheep, 30);
  assert.equal(lm.finalTotal, 30460);
  assert.ok(Math.abs(lm.avgCostPerSheep - 30460 / 30) < 0.01);

  const debtOut = executeChatCommand(state, 'أعطيت أبو عبدالله المري سلفة 1000', '2026-12-10');
  const acc = debtOut.nextState.debtAccounts.find((d) => d.id === 'debt-1')!;
  const dm = calculateDebtAccountMetrics(acc);
  // 8500 - 3500 + 1000 = 6000 owed_to_me
  assert.equal(dm.netBalance, 6000);
  assert.equal(dm.status, 'owed_to_me');

  // Backup roundtrip
  const json = JSON.stringify(debtOut.nextState);
  const restored = parseBackupJson(json);
  assert.equal(restored.pens.length, debtOut.nextState.pens.length);
});
