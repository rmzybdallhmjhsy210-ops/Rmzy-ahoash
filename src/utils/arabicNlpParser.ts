import {
  BUILTIN_DICTIONARY,
  DICTIONARY_LOOKUP_MAP,
  normalizeArabic,
  STOPWORDS_SET,
} from '../data/arabicDictionary';
import { LearnedWord } from '../types/accounting';
import { extractNumbersFromArabic, toWesternDigits } from './arabicNumbers';

export type ParsedClauseIntent =
  | 'create_pen'
  | 'pen_capital'
  | 'pen_purchase'
  | 'pen_expense'
  | 'pen_sale'
  | 'pen_mortality'
  | 'market_ledger'
  | 'debt_given'
  | 'debt_received'
  | 'inquiry'
  | 'unknown';

export interface ParsedClause {
  rawText: string;
  intent: ParsedClauseIntent;
  penName?: string;
  breederName?: string;
  ownerName?: string;
  durationDays?: number;
  breederSharePercent?: number;
  marketLedgerName?: string;
  marketName?: string;
  personName?: string;
  amount?: number;
  quantity?: number;
  unitPrice?: number;
  rentPerHead?: number;
  feesPerHead?: number;
  additionalExpenses?: number;
  unknownWords: string[];
  note: string;
}

export interface ParsedCommandResult {
  clauses: ParsedClause[];
  unknownWords: string[];
  globalPenName?: string;
  globalMarketName?: string;
  globalPersonName?: string;
}

const NUMBER_WORDS_IGNORE = new Set(
  [
    'صفر', 'واحد', 'واحده', 'احد', 'اثنان', 'اثنين', 'ثنتين', 'اثنتين',
    'ثلاث', 'ثلاثه', 'اربع', 'اربعه', 'خمس', 'خمسه', 'ست', 'سته', 'سبع', 'سبعه',
    'ثمان', 'ثماني', 'ثمانيه', 'تسع', 'تسعه', 'عشر', 'عشره',
    'عشرون', 'عشرين', 'ثلاثون', 'ثلاثين', 'اربعون', 'اربعين',
    'خمسون', 'خمسين', 'ستون', 'ستين', 'سبعون', 'سبعين', 'ثمانون', 'ثمانين',
    'تسعون', 'تسعين', 'مئه', 'مائه', 'ميه', 'مئتين', 'مائتين', 'ميتين',
    'الف', 'الاف', 'الفين', 'مليون', 'ملايين', 'مليونين', 'نص', 'نصف', 'ربع', 'ونص',
  ].map(normalizeArabic)
);

const ACTION_OR_ROLE_STOP_REGEX =
  /(?:المربي|المالك|الممول|الشريك|برأس|براس|بمبلغ|بقيمة|بقيمه|ثم|وشراء|ومصاريف|وموت|ونفوق|وبعت|وسدد|بـ|ب\s+\d|لمدة|لمده|مدة|مده|في\s+سوق|من\s+حوش|لحوش|في\s+حوش|على\s+حوش)/;

function cleanEntityPhrase(raw: string): string {
  return raw
    .replace(/^(?:ال)?(?:مربي|مالك|ممول|شريك|حوش|دفتر|سوق|الأخ|الاخ)\s+/i, '')
    .replace(/[,،.;:!?]+$/g, '')
    .trim();
}

function splitCompoundInput(input: string): string[] {
  const normalizedSeparators = toWesternDigits(input)
    .replace(/[\n\r]+/g, ' ثم ')
    .replace(/[،؛]/g, ' ثم ');

  // Split on explicit sequence connectors: "ثم", "بعدها", "بعدين", or " و " followed by an action verb/noun
  const actionStartPattern =
    /\s+(?:ثم|بعدها|بعدين|كذلك)\s+|\s+و\s*(?=(?:شراء|اشتريت|شريت|مصاريف|مصروف|صرف|صرفت|موت|مات|ماتت|نفوق|بيع|بعت|بعنا|تمويل|راسمال|راس\s*مال|سلف|سلفت|اعطيت|عطيت|سدد|استلمت|الايجار|الإيجار|الرسوم|المصاريف))/g;

  const rawParts = normalizedSeparators
    .split(actionStartPattern)
    .map((p) => p.trim())
    .filter(Boolean);

  return rawParts.length > 0 ? rawParts : [input.trim()];
}

function extractEntityAfterKeyword(text: string, pattern: RegExp): string | undefined {
  const match = text.match(pattern);
  if (!match || !match[1]) return undefined;
  let captured = match[1].trim();
  const stopMatch = captured.match(ACTION_OR_ROLE_STOP_REGEX);
  if (stopMatch && stopMatch.index !== undefined && stopMatch.index > 0) {
    captured = captured.slice(0, stopMatch.index).trim();
  }
  // Remove trailing single 'و'
  captured = captured.replace(/\s+و$/g, '').trim();
  return captured.length >= 2 ? captured : undefined;
}

function lookupWordCategory(
  rawWord: string,
  learnedWords: LearnedWord[]
): string | null {
  const norm = normalizeArabic(rawWord);
  if (!norm) return null;

  // Strip single-char prepositions like ب / ل / و / ف if the stem is in dictionary
  const candidates = [norm];
  if (norm.length > 3 && ['ب', 'ل', 'و', 'ف', 'ك'].includes(norm[0])) {
    candidates.push(norm.slice(1));
  }
  if (norm.length > 4 && norm.startsWith('ال')) {
    candidates.push(norm.slice(2));
  }

  for (const c of candidates) {
    const learned = learnedWords.find((lw) => lw.normalized === c);
    if (learned) return learned.category;
    const builtin = DICTIONARY_LOOKUP_MAP.get(c);
    if (builtin) return builtin.category;
  }
  return null;
}

function detectUnknownWords(
  clauseText: string,
  learnedWords: LearnedWord[],
  knownNames: string[]
): string[] {
  const knownNameTokens = new Set<string>();
  for (const name of knownNames) {
    for (const part of name.split(/\s+/)) {
      const n = normalizeArabic(part);
      if (n) knownNameTokens.add(n);
    }
  }

  const tokens = clauseText.match(/[\u0600-\u06FF]{3,}/g) ?? [];
  const unknowns: string[] = [];
  const seen = new Set<string>();

  for (const tok of tokens) {
    const norm = normalizeArabic(tok);
    if (!norm || seen.has(norm)) continue;
    if (STOPWORDS_SET.has(norm) || NUMBER_WORDS_IGNORE.has(norm)) continue;
    if (knownNameTokens.has(norm)) continue;

    // Strip leading و / ب / ل for name or dictionary check
    const stripped = norm.length > 3 && ['و', 'ب', 'ل', 'ف'].includes(norm[0]) ? norm.slice(1) : norm;
    if (STOPWORDS_SET.has(stripped) || NUMBER_WORDS_IGNORE.has(stripped) || knownNameTokens.has(stripped)) {
      continue;
    }

    const cat = lookupWordCategory(tok, learnedWords);
    if (!cat) {
      // Check if any built-in multi-word phrase contains this token
      const inMultiWord = BUILTIN_DICTIONARY.some(
        (e) => e.normalized.includes(' ') && e.normalized.split(' ').includes(norm)
      );
      if (!inMultiWord) {
        seen.add(norm);
        unknowns.push(tok);
      }
    }
  }

  return unknowns;
}

export function parseArabicCommand(
  input: string,
  learnedWords: LearnedWord[],
  existingContext: {
    penNames: string[];
    marketNames: string[];
    personNames: string[];
  }
): ParsedCommandResult {
  const rawClauses = splitCompoundInput(input);
  const parsedClauses: ParsedClause[] = [];
  const allUnknownWords = new Set<string>();

  let globalPenName: string | undefined;
  let globalMarketName: string | undefined;
  let globalPersonName: string | undefined;

  // Pre-scan known pen/market/person names across whole input
  const normInput = normalizeArabic(input);
  for (const pName of existingContext.penNames) {
    if (normInput.includes(normalizeArabic(pName))) {
      globalPenName = pName;
      break;
    }
  }
  for (const mName of existingContext.marketNames) {
    if (normInput.includes(normalizeArabic(mName))) {
      globalMarketName = mName;
      break;
    }
  }
  for (const perName of existingContext.personNames) {
    if (normInput.includes(normalizeArabic(perName))) {
      globalPersonName = perName;
      break;
    }
  }

  for (const clauseText of rawClauses) {
    const normClause = normalizeArabic(clauseText);
    const numbers = extractNumbersFromArabic(clauseText);

    // Extract explicit pen name: "حوش X"
    let penName = extractEntityAfterKeyword(
      clauseText,
      /(?:حوش|مراح|زريبة|زريبه)\s+([^\d،,\n]+?)(?=\s+(?:المربي|المالك|الممول|الشريك|برأس|براس|لمدة|لمده|مدة|مده|بمبلغ|ثم|و\s*(?:شراء|مصاريف|موت|بيع)|$))/
    );
    if (!penName) {
      const mPen = clauseText.match(/(?:حوش|مراح)\s+([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+)?)/);
      if (mPen && mPen[1]) {
        const candidate = cleanEntityPhrase(mPen[1]);
        if (candidate && !STOPWORDS_SET.has(normalizeArabic(candidate))) {
          penName = candidate;
        }
      }
    }
    if (penName) {
      // Check if an existing pen name matches prefix
      const matchedExisting = existingContext.penNames.find(
        (p) => normalizeArabic(p) === normalizeArabic(penName!) || normalizeArabic(penName!).includes(normalizeArabic(p))
      );
      if (matchedExisting) penName = matchedExisting;
      globalPenName = penName;
    }

    const breederName = extractEntityAfterKeyword(
      clauseText,
      /(?:المربي|مربي|الراعي|راعي)\s+([^\d،,\n]+?)(?=\s+(?:و?\s*المالك|و?\s*الممول|و?\s*الشريك|برأس|براس|بنسبة|بنسبه|لمدة|لمده|مدة|مده|ثم|$))/
    );

    const ownerName = extractEntityAfterKeyword(
      clauseText,
      /(?:المالك|مالك|الممول|ممول|الشريك|شريك)\s+([^\d،,\n]+?)(?=\s+(?:برأس|براس|راس\s*مال|رأس\s*مال|تمويل|لمدة|لمده|مدة|مده|ثم|$))/
    );

    // Market ledger extraction
    let marketLedgerName = extractEntityAfterKeyword(
      clauseText,
      /(?:دفتر\s*سوق|دفتر|حساب\s*سوق|سجل\s*سوق)\s+([^\d،,\n]+?)(?=\s+(?:في\s+سوق|سوق|شراء|اشتريت|بسعر|ثم|$))/
    );
    const marketName = extractEntityAfterKeyword(
      clauseText,
      /(?:في\s+سوق|سوق)\s+([^\d،,\n]+?)(?=\s+(?:شراء|اشتريت|بسعر|ثم|و|$))/
    );
    if (marketLedgerName) globalMarketName = marketLedgerName;
    else if (marketName && !globalMarketName) {
      const matchedMarket = existingContext.marketNames.find((m) =>
        normalizeArabic(m).includes(normalizeArabic(marketName))
      );
      if (matchedMarket) globalMarketName = matchedMarket;
    }

    // Person name extraction for debts ("اعطيت خالد", "سلفت ابو عبدالله", "سدد خالد")
    let personName = extractEntityAfterKeyword(
      clauseText,
      /(?:اعطيت|أعطيت|عطيت|سلفت|أقرضت|اقرضت|حولت\s*ل|دفعت\s*ل|سدد|استلمت\s*من|قبضت\s*من|رجعلي|رجع\s*لي|ديون|حساب|كم\s*باقي\s*على|كم\s*باقي\s*عند)\s+([^\d،,\n]+?)(?=\s+(?:سلفة|سلفه|دين|عهدة|عهده|دفعة|دفعه|بمبلغ|مبلغ|بقيمة|ثم|$))/
    );
    if (personName) {
      // Avoid confusing pen name or market name for person name
      const normP = normalizeArabic(personName);
      if (
        normP.startsWith('حوش') ||
        normP.startsWith('سوق') ||
        (globalPenName && normP.includes(normalizeArabic(globalPenName)))
      ) {
        personName = undefined;
      } else {
        const matchedExistingPerson = existingContext.personNames.find(
          (p) => normalizeArabic(p) === normP || normP.includes(normalizeArabic(p))
        );
        if (matchedExistingPerson) personName = matchedExistingPerson;
        globalPersonName = personName;
      }
    }

    // Classify intent using dictionary + learned words
    const tokens = clauseText.match(/[\u0600-\u06FF]+/g) ?? [];
    const categoryHits = new Map<string, number>();
    for (const tok of tokens) {
      const cat = lookupWordCategory(tok, learnedWords);
      if (cat) {
        categoryHits.set(cat, (categoryHits.get(cat) ?? 0) + 1);
      }
    }

    // Also check multi-word dictionary phrases
    for (const entry of BUILTIN_DICTIONARY) {
      if (entry.normalized.includes(' ') && normClause.includes(entry.normalized)) {
        categoryHits.set(entry.category, (categoryHits.get(entry.category) ?? 0) + 2);
      }
    }

    const isCreatePenVerb = /(?:افتح|فتح|انشئ|إنشاء|انشاء|اسس|تاسيس|تأسيس)\s+(?:حوش|مراح|زريبة|زريبه)/.test(
      normClause
    );
    const isMarketCreateOrEntry =
      /(?:دفتر\s*سوق|سجل\s*سوق|دفتر\s*نعاج|في\s+سوق|الايجار|الإيجار|الرسوم)/.test(normClause) &&
      !isCreatePenVerb;

    let intent: ParsedClauseIntent = 'unknown';

    if (categoryHits.has('inquiry') && !isCreatePenVerb && !/(?:اشتريت|شراء|بعت|بيع|صرفت|مات|ماتت|نفوق|اعطيت|سلفت|سدد)/.test(normClause)) {
      intent = 'inquiry';
    } else if (isCreatePenVerb) {
      intent = 'create_pen';
    } else if (isMarketCreateOrEntry) {
      intent = 'market_ledger';
    } else if (categoryHits.has('mortality') || /(?:موت|مات|ماتت|نفوق|نافق|هلك)/.test(normClause)) {
      intent = 'pen_mortality';
    } else if (
      /(?:سدد|استلمت|قبضت|رجع\s*لي|رجعلي|دفع\s*لي|وفى|اوفى)/.test(normClause) &&
      (personName || globalPersonName || categoryHits.has('advance')) &&
      !/(?:حوش|نعاج|نعجه|غنم|راس)/.test(normClause)
    ) {
      intent = 'debt_received';
    } else if (
      (categoryHits.has('advance') || /(?:اعطيت|عطيت|سلفت|سلفه|سلفة|اقرضت|عهدة|عهده|دين)/.test(normClause)) &&
      !/(?:حوش)/.test(normClause)
    ) {
      intent = 'debt_given';
    } else if (categoryHits.has('sale') || /(?:بعت|بيع|بعنا|انباع|مبيعات)/.test(normClause)) {
      intent = 'pen_sale';
    } else if (
      (categoryHits.has('purchase') || /(?:شراء|اشتريت|شريت|شرينا)/.test(normClause)) &&
      (categoryHits.has('sheep_term') || /(?:نعجه|نعاج|غنم|راس|رأس|خروف|طلي|رخل)/.test(normClause))
    ) {
      intent = 'pen_purchase';
    } else if (categoryHits.has('capital') || /(?:راس\s*مال|راسمال|تمويل|مولت|اودعت)/.test(normClause)) {
      intent = 'pen_capital';
    } else if (
      categoryHits.has('expense') ||
      /(?:مصاريف|مصروف|صرف|صرفت|علف|شعير|برسيم|نقل|علاج|بيطري|رسوم|ايجار)/.test(normClause)
    ) {
      intent = 'pen_expense';
    } else if (categoryHits.has('purchase')) {
      intent = 'pen_purchase';
    }

    // Extract quantities, amounts, unit prices, duration
    let amount: number | undefined;
    let quantity: number | undefined;
    let unitPrice: number | undefined;
    let durationDays: number | undefined;
    let breederSharePercent: number | undefined;
    let rentPerHead: number | undefined;
    let feesPerHead: number | undefined;
    let additionalExpenses: number | undefined;

    // Specific labeled numbers in market/pen clauses
    const durationMatch = toWesternDigits(clauseText).match(/(?:لمدة|لمده|مدة|مده)\s*(\d+)\s*(?:يوم|ايام|أيام)?/);
    if (durationMatch) {
      durationDays = parseInt(durationMatch[1], 10);
    }

    const shareMatch = toWesternDigits(clauseText).match(/(?:نسبة|نسبه|بنسبة|بنسبه)\s*(?:المربي\s*)?(\d+)\s*%?/);
    if (shareMatch) {
      breederSharePercent = parseInt(shareMatch[1], 10);
    }

    if (intent === 'market_ledger') {
      const qtyMatch = extractNumbersFromArabic(
        (clauseText.match(/(?:شراء|اشتريت|شريت|عدد)?\s*[\d٠-٩\u0600-\u06FF\s]{1,20}(?:نعجه|نعجة|نعاج|راس|رأس|غنم)/)?.[0]) || ''
      );
      if (qtyMatch.length > 0) quantity = qtyMatch[0].value;

      const unitMatch = extractNumbersFromArabic(
        (clauseText.match(/(?:بسعر|سعر|ب)\s*[\d٠-٩.,]+(?:\s*(?:الف|ألف))?/)?.[0]) || ''
      );
      if (unitMatch.length > 0) unitPrice = unitMatch[0].value;

      const rentMatch = toWesternDigits(clauseText).match(/(?:الايجار|الإيجار|ايجار|إيجار)\s*(\d+(?:\.\d+)?)/);
      if (rentMatch) rentPerHead = parseFloat(rentMatch[1]);

      const feesMatch = toWesternDigits(clauseText).match(/(?:الرسوم|رسوم)\s*(\d+(?:\.\d+)?)/);
      if (feesMatch) feesPerHead = parseFloat(feesMatch[1]);

      const expMatch = toWesternDigits(clauseText).match(/(?:المصاريف|مصاريف)\s*(\d+(?:\.\d+)?)/);
      if (expMatch) additionalExpenses = parseFloat(expMatch[1]);

      if (quantity && unitPrice) {
        amount = quantity * unitPrice;
      } else if (numbers.length >= 2 && !quantity) {
        quantity = numbers[0].value;
        unitPrice = numbers[1].value;
        amount = quantity * unitPrice;
      }
    } else if (intent === 'create_pen') {
      // Look for capital amount (ignoring duration days)
      const capSegment = clauseText.match(/(?:راس\s*مال|رأس\s*مال|راسمال|تمويل|بمبلغ)[^ثم،,]*/);
      if (capSegment) {
        const capNums = extractNumbersFromArabic(capSegment[0]);
        if (capNums.length > 0) amount = capNums[0].value;
      } else if (numbers.length > 0) {
        // Pick largest number that isn't durationDays
        const candidates = numbers.filter((n) => n.value !== durationDays && n.value !== breederSharePercent);
        if (candidates.length > 0) amount = candidates[candidates.length - 1].value;
      }
    } else if (intent === 'pen_purchase' || intent === 'pen_sale') {
      // Try extracting sheep quantity adjacent to sheep noun
      const qtyContext = clauseText.match(/([\d٠-٩]+|[\u0600-\u06FF]+)\s+(?:نعجه|نعجة|نعاج|راس|رأس|خروف|خرفان|طلي|طليان|رخل|رخال|غنم|شياه|شاه)/);
      if (qtyContext) {
        const qNums = extractNumbersFromArabic(qtyContext[0]);
        if (qNums.length > 0) quantity = qNums[0].value;
      } else if (/نعجتين|راسين|خروفين|طليين/.test(normClause)) {
        quantity = 2;
      }

      const hasUnitMarker = /(?:للراس|للرأس|للوحده|للوحدة|للواحده|للواحدة|بسعر|سعر\s*الراس|سعر\s*الواحده)/.test(normClause);
      const hasTotalMarker = /(?:اجمالي|إجمالي|بقيمة|بقيمه|بمبلغ|كامل|بإجمالي|باجمالي)/.test(normClause);

      if (numbers.length >= 2) {
        if (!quantity) quantity = numbers[0].value;
        const priceCandidate = numbers.find((n) => n.value !== quantity)?.value ?? numbers[1].value;
        if (hasUnitMarker && !hasTotalMarker) {
          unitPrice = priceCandidate;
          amount = (quantity || 1) * priceCandidate;
        } else if (!hasTotalMarker && quantity >= 4 && priceCandidate <= 2500) {
          unitPrice = priceCandidate;
          amount = quantity * priceCandidate;
        } else {
          amount = priceCandidate;
          unitPrice = quantity > 0 ? amount / quantity : amount;
        }
      } else if (numbers.length === 1) {
        if (quantity && numbers[0].value !== quantity) {
          const val = numbers[0].value;
          if (hasUnitMarker) {
            unitPrice = val;
            amount = quantity * val;
          } else {
            amount = val;
            unitPrice = quantity > 0 ? val / quantity : val;
          }
        } else {
          amount = numbers[0].value;
          quantity = quantity || 1;
          unitPrice = amount / quantity;
        }
      }
    } else if (intent === 'pen_mortality') {
      if (numbers.length > 0) {
        quantity = numbers[0].value;
      } else if (/نعجتين|راسين|خروفين/.test(normClause)) {
        quantity = 2;
      } else {
        quantity = 1;
      }
      amount = 0;
    } else if (intent === 'pen_capital' || intent === 'pen_expense' || intent === 'debt_given' || intent === 'debt_received') {
      if (numbers.length > 0) {
        amount = numbers[numbers.length - 1].value;
      }
    }

    const knownNamesForFilter = [
      ...existingContext.penNames,
      ...existingContext.marketNames,
      ...existingContext.personNames,
      ...(penName ? [penName] : []),
      ...(breederName ? [breederName] : []),
      ...(ownerName ? [ownerName] : []),
      ...(marketLedgerName ? [marketLedgerName] : []),
      ...(marketName ? [marketName] : []),
      ...(personName ? [personName] : []),
    ];

    const unknownWords = detectUnknownWords(clauseText, learnedWords, knownNamesForFilter);
    unknownWords.forEach((w) => allUnknownWords.add(w));

    parsedClauses.push({
      rawText: clauseText,
      intent,
      penName: penName || globalPenName,
      breederName,
      ownerName,
      durationDays,
      breederSharePercent,
      marketLedgerName: marketLedgerName || globalMarketName,
      marketName,
      personName: personName || globalPersonName,
      amount,
      quantity,
      unitPrice,
      rentPerHead,
      feesPerHead,
      additionalExpenses,
      unknownWords,
      note: clauseText.trim(),
    });
  }

  return {
    clauses: parsedClauses,
    unknownWords: Array.from(allUnknownWords),
    globalPenName,
    globalMarketName,
    globalPersonName,
  };
}
