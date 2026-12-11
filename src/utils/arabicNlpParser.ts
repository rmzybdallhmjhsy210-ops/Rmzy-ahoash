import {
  BUILTIN_DICTIONARY,
  DICTIONARY_LOOKUP_MAP,
  normalizeArabic,
  STOPWORDS_SET,
} from '../data/arabicDictionary';
import { DictActionRole, LearnedWord, PenMovementType } from '../types/accounting';
import { extractNumbersFromArabic, toWesternDigits } from './arabicNumbers';

export type ParsedClauseIntent =
  | 'create_pen'
  | 'create_market'
  | 'create_debt'
  | 'pen_capital'
  | 'pen_purchase'
  | 'pen_expense'
  | 'pen_sale'
  | 'pen_mortality'
  | 'market_ledger'
  | 'debt_given'
  | 'debt_received'
  | 'edit_entity'
  | 'edit_movement'
  | 'delete_entity'
  | 'delete_movement'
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
  targetEntityKind?: 'pen' | 'market' | 'debt';
  targetMovementType?: PenMovementType;
  isLatestTarget?: boolean;
  editField?: 'amount' | 'name' | 'duration' | 'breeder_share' | 'breeder_name' | 'quantity';
  newName?: string;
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

const BOUNDARY_STOP_WORDS = new Set(
  [
    'المربي', 'مربي', 'الراعي', 'راعي', 'المالك', 'مالك', 'الممول', 'ممول',
    'الشريك', 'شريك', 'برأس', 'براس', 'راس', 'رأس', 'تمويل', 'بمبلغ', 'مبلغ',
    'بقيمة', 'بقيمه', 'لمدة', 'لمده', 'مدة', 'مده', 'نسبة', 'نسبه', 'بنسبة',
    'بنسبه', 'بسعر', 'بكم', 'شراء', 'اشتريت', 'شريت', 'شرينا', 'بيع', 'بعت',
    'بعنا', 'مصاريف', 'مصروف', 'صرف', 'صرفت', 'موت', 'مات', 'ماتت', 'نفوق',
    'سلفة', 'سلفه', 'سلفت', 'دين', 'عهدة', 'عهده', 'دفعة', 'دفعه',
    'إلى', 'الى', 'ثم', 'بعدها', 'بعدين', 'كذلك', 'بـ', 'يوم', 'أيام', 'ايام',
  ].map(normalizeArabic)
);

const GENERIC_WRAPPER_WORDS = new Set(
  [
    'حوش', 'الحوش', 'مراح', 'المراح', 'زريبة', 'زريبه', 'الزريبه', 'حظيرة', 'حظيره', 'الحظيره',
    'حساب', 'الحساب', 'دفتر', 'الدفتر', 'سجل', 'السجل', 'شخص', 'الشخص',
    'عملية', 'عمليه', 'العملية', 'العمليه', 'حركة', 'حركه', 'الحركة', 'الحركه',
    'معاملة', 'معامله', 'المعاملة', 'المعامله', 'جديد', 'جديده', 'جديدة',
    'قم', 'الاخير', 'الأخير', 'الاخيرة', 'الأخيرة', 'اخر', 'آخر',
    'مبلغ', 'قيمة', 'قيمه', 'اسم', 'باسم', 'بإسم', 'أسم', 'لـ', 'لي', 'من', 'في', 'عن', 'على',
  ].map(normalizeArabic)
);

const ACTION_OR_ROLE_STOP_REGEX =
  /(?:المربي|مربي|الراعي|راعي|المالك|مالك|الممول|ممول|الشريك|شريك|برأس|براس|راس\s*مال|رأس\s*مال|تمويل|بمبلغ|بقيمة|بقيمه|ثم|وشراء|ومصاريف|وموت|ونفوق|وبعت|وسدد|بـ|ب\s+\d|لمدة|لمده|مدة|مده|بنسبة|نسبة|في\s+سوق|من\s+حوش|لحوش|في\s+حوش|على\s+حوش|إلى|الى)/;

function getRoleWordsSet(learnedWords: LearnedWord[], role: DictActionRole): Set<string> {
  const words = new Set<string>();
  for (const entry of BUILTIN_DICTIONARY) {
    if (entry.category === role && !entry.normalized.includes(' ')) {
      words.add(entry.normalized);
    }
  }
  for (const lw of learnedWords) {
    if (lw.category === role) {
      for (const part of lw.normalized.split(/\s+/)) {
        if (part) words.add(part);
      }
    }
  }
  return words;
}

export function stripEntityPrefix(name: string): string {
  return normalizeArabic(name)
    .replace(/^(?:حوش|الحوش|مراح|المراح|زريبه|الزريبه|حظيره|الحظيره|حساب|الحساب|دفتر|الدفتر|سجل|السجل|مشتريات)\s+/g, '')
    .trim();
}

function matchExistingEntityName(
  candidate: string,
  existingNames: string[],
  allowTokenSubset: boolean
): string | undefined {
  const normCand = normalizeArabic(candidate);
  const baseCand = stripEntityPrefix(candidate);
  if (!baseCand) return undefined;

  // 1. Exact full or stripped match (highest precision — avoids "عبدالله" matching "عبده")
  for (const existing of existingNames) {
    const normEx = normalizeArabic(existing);
    const baseEx = stripEntityPrefix(existing);
    if (normEx === normCand || (baseEx && baseEx === baseCand)) {
      return existing;
    }
  }

  // 2. Whole-word token match if allowed (e.g. "أبو عبدالله" -> "أبو عبدالله المري")
  if (allowTokenSubset && baseCand.length >= 2) {
    const candTokens = baseCand.split(/\s+/).filter(Boolean);
    for (const existing of existingNames) {
      const exTokens = stripEntityPrefix(existing).split(/\s+/).filter(Boolean);
      if (
        candTokens.length > 0 &&
        candTokens.every((t) => exTokens.includes(t))
      ) {
        return existing;
      }
    }
  }

  return undefined;
}

function cleanTokensList(
  tokens: string[],
  stripSet: Set<string>,
  kind: 'pen' | 'market' | 'debt' | 'generic',
  maxWords: number = 3
): string | undefined {
  const collected: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i].replace(/[,،.;:!?]+/g, '').trim();
    if (!raw) continue;
    const norm = normalizeArabic(raw);

    // Stop if number or boundary stop word
    if (/\d|[٠-٩]/.test(raw) || NUMBER_WORDS_IGNORE.has(norm)) {
      break;
    }
    if (BOUNDARY_STOP_WORDS.has(norm)) {
      break;
    }
    if (norm === 'و' && i + 1 < tokens.length) {
      const nextNorm = normalizeArabic(tokens[i + 1]);
      if (BOUNDARY_STOP_WORDS.has(nextNorm) || stripSet.has(nextNorm)) {
        break;
      }
    }

    // Check if leading filler/command/preposition/wrapper should be skipped before first real name token
    if (collected.length === 0) {
      const bareForPrep =
        norm.length > 2 && ['ل', 'ب', 'و', 'ف'].includes(norm[0]) && stripSet.has(norm.slice(1))
          ? norm.slice(1)
          : norm;

      if (kind === 'market' && (norm === 'سوق' || norm === 'السوق')) {
        collected.push(raw);
        continue;
      }

      if (stripSet.has(norm) || stripSet.has(bareForPrep)) {
        continue;
      }

      // Strip single leading preposition 'ل' if attached to an existing/clean name like 'لرمزي'
      if (raw.startsWith('ل') && raw.length >= 4 && !raw.startsWith('لا')) {
        // Only strip 'ل' when not a common name starting with ل like 'ليلى'
        // Wait: better to leave 'ل' unless preceded by nothing and user wrote 'لرمزي'
      }
    } else {
      // After collecting at least 1 name token, stop if we hit a filler/command/verb
      if (stripSet.has(norm)) {
        break;
      }
    }

    collected.push(raw);
    if (collected.length >= maxWords) break;
  }

  const joined = collected.join(' ').trim();
  return joined.length >= 2 ? joined : undefined;
}

function buildDynamicStripSet(learnedWords: LearnedWord[]): {
  nameMarkers: Set<string>;
  ignoreFillers: Set<string>;
  createWords: Set<string>;
  editWords: Set<string>;
  deleteWords: Set<string>;
  fullStripSet: Set<string>;
} {
  const nameMarkers = getRoleWordsSet(learnedWords, 'name_marker');
  ['باسم', 'بإسم', 'اسم', 'أسم', 'اسمه', 'اسمها', 'تسميه', 'مسمي', 'يدعي', 'تسمي'].forEach((w) =>
    nameMarkers.add(normalizeArabic(w))
  );

  const ignoreFillers = getRoleWordsSet(learnedWords, 'ignore_filler');
  const createWords = getRoleWordsSet(learnedWords, 'create_open');
  const editWords = getRoleWordsSet(learnedWords, 'edit');
  const deleteWords = getRoleWordsSet(learnedWords, 'delete');

  const fullStripSet = new Set<string>([
    ...STOPWORDS_SET,
    ...GENERIC_WRAPPER_WORDS,
    ...nameMarkers,
    ...ignoreFillers,
    ...createWords,
    ...editWords,
    ...deleteWords,
  ]);

  return {
    nameMarkers,
    ignoreFillers,
    createWords,
    editWords,
    deleteWords,
    fullStripSet,
  };
}

function extractNameViaMarkersOrAnchor(
  text: string,
  kind: 'pen' | 'market' | 'debt' | 'generic',
  learnedWords: LearnedWord[],
  anchorRegex?: RegExp
): string | undefined {
  const { nameMarkers, fullStripSet } = buildDynamicStripSet(learnedWords);
  const tokens = text.split(/\s+/).filter(Boolean);

  // 1. Check explicit name marker ("باسم X", "اسم X", or user-learned name_marker)
  for (let i = 0; i < tokens.length; i++) {
    const cleanTok = tokens[i].replace(/[,،.;:!?]+/g, '');
    const norm = normalizeArabic(cleanTok);
    const bareB = norm.length > 2 && norm.startsWith('ب') ? norm.slice(1) : norm;

    if (nameMarkers.has(norm) || nameMarkers.has(bareB)) {
      const afterMarker = tokens.slice(i + 1);
      const extracted = cleanTokensList(afterMarker, fullStripSet, kind);
      if (extracted) return extracted;
    }
  }

  // 2. Fallback to keyword anchor
  if (anchorRegex) {
    const m = text.match(anchorRegex);
    if (m && m[1]) {
      let segment = m[1].trim();
      const stopMatch = segment.match(ACTION_OR_ROLE_STOP_REGEX);
      if (stopMatch && stopMatch.index !== undefined && stopMatch.index > 0) {
        segment = segment.slice(0, stopMatch.index).trim();
      }
      const segTokens = segment.split(/\s+/).filter(Boolean);
      const extracted = cleanTokensList(segTokens, fullStripSet, kind);
      if (extracted) return extracted;
    }
  }

  return undefined;
}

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

  const actionStartPattern =
    /\s+(?:ثم|بعدها|بعدين|كذلك)\s+|\s+و\s*(?=(?:شراء|اشتريت|شريت|مصاريف|مصروف|صرف|صرفت|موت|مات|ماتت|نفوق|بيع|بعت|بعنا|تمويل|راسمال|راس\s*مال|سلف|سلفت|اعطيت|عطيت|سدد|استلمت|الايجار|الإيجار|الرسوم|احذف|حذف|عدل|عدّل|تعديل|افتح|انشئ))/g;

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
  captured = captured.replace(/\s+و$/g, '').trim();
  return captured.length >= 2 ? captured : undefined;
}

function lookupWordCategory(
  rawWord: string,
  learnedWords: LearnedWord[]
): string | null {
  const norm = normalizeArabic(rawWord);
  if (!norm) return null;

  const candidates = [norm];
  if (norm.length > 2 && ['ب', 'ل', 'و', 'ف', 'ك'].includes(norm[0])) {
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

  const tokens = clauseText.match(/[\u0600-\u06FF]{2,}/g) ?? [];
  const unknowns: string[] = [];
  const seen = new Set<string>();

  for (const tok of tokens) {
    const norm = normalizeArabic(tok);
    if (!norm || seen.has(norm) || norm.length < 2) continue;
    if (STOPWORDS_SET.has(norm) || NUMBER_WORDS_IGNORE.has(norm)) continue;
    if (knownNameTokens.has(norm)) continue;

    const stripped =
      norm.length > 2 && ['و', 'ب', 'ل', 'ف'].includes(norm[0]) ? norm.slice(1) : norm;
    if (
      STOPWORDS_SET.has(stripped) ||
      NUMBER_WORDS_IGNORE.has(stripped) ||
      knownNameTokens.has(stripped)
    ) {
      continue;
    }

    // Ignore 2-letter prepositions/pronouns
    if (norm.length <= 2 && !lookupWordCategory(tok, learnedWords)) continue;

    const cat = lookupWordCategory(tok, learnedWords);
    if (!cat) {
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

function detectTargetMovementType(normClause: string): PenMovementType | undefined {
  if (/(?:شراء|اشتريت|شريت|نعاج|نعجه|غنم)/.test(normClause) && !/(?:بيع|بعت)/.test(normClause)) {
    return 'purchase';
  }
  if (/(?:بيع|بعت|مبيعات)/.test(normClause)) {
    return 'sale';
  }
  if (/(?:مصروف|مصاريف|علف|شعير|برسيم|نقل|علاج|رسوم|ايجار)/.test(normClause)) {
    return 'expense';
  }
  if (/(?:موت|نفوق|مات|هلك)/.test(normClause)) {
    return 'mortality';
  }
  if (/(?:راس\s*مال|راسمال|تمويل|ايداع)/.test(normClause)) {
    return 'capital';
  }
  return undefined;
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
  const { nameMarkers, createWords, editWords, deleteWords, fullStripSet } =
    buildDynamicStripSet(learnedWords);

  let globalPenName: string | undefined;
  let globalMarketName: string | undefined;
  let globalPersonName: string | undefined;

  // Pre-scan known pen/market/person names across whole input using whole-word matching
  const normInput = normalizeArabic(input);
  const inputTokens = normInput.split(/\s+/).filter(Boolean);
  for (const pName of existingContext.penNames) {
    const base = stripEntityPrefix(pName);
    if (normInput.includes(normalizeArabic(pName)) || (base && inputTokens.includes(base))) {
      globalPenName = pName;
      break;
    }
  }
  for (const mName of existingContext.marketNames) {
    const base = stripEntityPrefix(mName);
    if (normInput.includes(normalizeArabic(mName)) || (base && inputTokens.includes(base))) {
      globalMarketName = mName;
      break;
    }
  }
  for (const perName of existingContext.personNames) {
    const perTokens = normalizeArabic(perName).split(/\s+/).filter(Boolean);
    if (
      normInput.includes(normalizeArabic(perName)) ||
      (perTokens.length > 0 && perTokens.every((t) => inputTokens.includes(t)))
    ) {
      globalPersonName = perName;
      break;
    }
  }

  for (const clauseText of rawClauses) {
    const normClause = normalizeArabic(clauseText);
    const numbers = extractNumbersFromArabic(clauseText);
    const clauseTokens = normClause.split(/\s+/).filter(Boolean);

    // Classify tokens via dictionary + learned words
    const categoryHits = new Map<string, number>();
    for (const tok of clauseTokens) {
      const cat = lookupWordCategory(tok, learnedWords);
      if (cat) {
        categoryHits.set(cat, (categoryHits.get(cat) ?? 0) + 1);
      }
    }
    for (const entry of BUILTIN_DICTIONARY) {
      if (entry.normalized.includes(' ') && normClause.includes(entry.normalized)) {
        categoryHits.set(entry.category, (categoryHits.get(entry.category) ?? 0) + 2);
      }
    }

    const hasCreateVerb =
      categoryHits.has('create_open') ||
      clauseTokens.some((t) => createWords.has(t));
    const hasEditVerb =
      categoryHits.has('edit') ||
      clauseTokens.some((t) => editWords.has(t)) ||
      /(?:عدل|تعديل|غير|تغيير|صحح|حدث|بدل)/.test(normClause);
    const hasDeleteVerb =
      categoryHits.has('delete') ||
      clauseTokens.some((t) => deleteWords.has(t)) ||
      /(?:احذف|حذف|امسح|مسح|شطب|ازل|ازاله|الغي|الغاء|شيل)/.test(normClause);

    const mentionsPenNoun = /(?:حوش|الحوش|مراح|المراح|زريبه|الزريبه|حظيره|الحظيره)/.test(normClause);
    const mentionsMarketNoun = /(?:دفتر\s*سوق|حساب\s*سوق|سجل\s*سوق|دفتر\s*نعاج|دفتر|في\s+سوق|سوق\s+)/.test(
      normClause
    );
    const mentionsAccountNoun = /(?:حساب|الحساب|شخص|ذمه|سلفه|دين)/.test(normClause);
    const isLatestTarget = /(?:اخر\s*حركه|اخر\s*عمليه|اخر\s*معامله|الحركه\s*الاخيره|الاخيره)/.test(
      normClause
    );

    // Extract clean names BEFORE setting intent
    let penName: string | undefined;
    let marketLedgerName: string | undefined;
    let marketName: string | undefined;
    let personName: string | undefined;
    let newName: string | undefined;

    // For edit clauses with "إلى ...", split into target side (before إلى) and value side (after إلى)
    const intoSplit = clauseText.split(/\s+(?:إلى|الى|ليصبح|لتصبح)\s+/);
    const targetSideText = intoSplit.length > 1 ? intoSplit[0] : clauseText;
    const valueSideText = intoSplit.length > 1 ? intoSplit.slice(1).join(' إلى ').trim() : '';

    if (mentionsPenNoun) {
      const extracted = extractNameViaMarkersOrAnchor(
        targetSideText,
        'pen',
        learnedWords,
        /(?:حوش|الحوش|مراح|المراح|زريبة|زريبه|حظيرة|حظيره)\s+([^\d،,\n]+)/
      );
      if (extracted) {
        const matched = matchExistingEntityName(
          extracted,
          existingContext.penNames,
          !hasCreateVerb
        );
        penName = matched || extracted;
        globalPenName = penName;
      }
    }

    if (mentionsMarketNoun && !mentionsPenNoun) {
      marketLedgerName = extractNameViaMarkersOrAnchor(
        targetSideText,
        'market',
        learnedWords,
        /(?:دفتر\s*سوق|دفتر|حساب\s*سوق|سجل\s*سوق)\s+([^\d،,\n]+)/
      );
      marketName = extractEntityAfterKeyword(
        targetSideText,
        /(?:في\s+سوق|سوق)\s+([^\d،,\n]+?)(?=\s+(?:شراء|اشتريت|بسعر|ثم|و|$))/
      );
      if (marketLedgerName) {
        const matchedM = matchExistingEntityName(
          marketLedgerName,
          existingContext.marketNames,
          !hasCreateVerb
        );
        marketLedgerName = matchedM || marketLedgerName;
        globalMarketName = marketLedgerName;
      } else if (marketName && !globalMarketName) {
        const matchedMarket = matchExistingEntityName(
          marketName,
          existingContext.marketNames,
          true
        );
        if (matchedMarket) globalMarketName = matchedMarket;
      }
    }

    if (!mentionsPenNoun && !mentionsMarketNoun) {
      // Check if an account/person name is mentioned via marker or anchor ("افتح حساب باسم عبدالله", "احذف عملية شراء النعاج من حساب فتيني", "احذف حساب خالد الدوسري", "أعطيت خالد سلفة 1500")
      const extractedPerson = extractNameViaMarkersOrAnchor(
        targetSideText,
        'debt',
        learnedWords,
        /(?:حساب\s*شخص|حساب|الحساب|اعطيت|أعطيت|عطيت|سلفت|أقرضت|اقرضت|حولت\s*لـ?|دفعت\s*لـ?|سدد|استلمت\s*من|قبضت\s*من|رجعلي|رجع\s*لي|ديون|كم\s*باقي\s*على|كم\s*باقي\s*عند)\s+([^\d،,\n]+)/
      );
      if (extractedPerson) {
        // Could "حساب فتيني" actually refer to an existing Pen named "حوش فتيني"?
        const matchedPenFromAccount = matchExistingEntityName(
          extractedPerson,
          existingContext.penNames,
          true
        );
        const matchedMarketFromAccount = matchExistingEntityName(
          extractedPerson,
          existingContext.marketNames,
          true
        );
        const matchedDebt = matchExistingEntityName(
          extractedPerson,
          existingContext.personNames,
          !hasCreateVerb
        );

        if ((hasDeleteVerb || hasEditVerb) && matchedPenFromAccount && !matchedDebt) {
          penName = matchedPenFromAccount;
          globalPenName = penName;
        } else if ((hasDeleteVerb || hasEditVerb) && matchedMarketFromAccount && !matchedDebt) {
          marketLedgerName = matchedMarketFromAccount;
          globalMarketName = marketLedgerName;
        } else {
          personName = matchedDebt || extractedPerson;
          globalPersonName = personName;
        }
      }
    }

    const breederName = extractEntityAfterKeyword(
      clauseText,
      /(?:المربي|مربي|الراعي|راعي)\s+([^\d،,\n]+?)(?=\s+(?:و?\s*المالك|و?\s*الممول|و?\s*الشريك|برأس|براس|بنسبة|بنسبه|لمدة|لمده|مدة|مده|ثم|$))/
    );

    const ownerName = extractEntityAfterKeyword(
      clauseText,
      /(?:المالك|مالك|الممول|ممول|الشريك|شريك)\s+([^\d،,\n]+?)(?=\s+(?:برأس|براس|راس\s*مال|رأس\s*مال|تمويل|لمدة|لمده|مدة|مده|ثم|$))/
    );

    // Determine exact intent
    let intent: ParsedClauseIntent = 'unknown';
    let targetEntityKind: 'pen' | 'market' | 'debt' | undefined;
    let targetMovementType: PenMovementType | undefined;
    let editField: ParsedClause['editField'];

    const isMarketEntry =
      mentionsMarketNoun &&
      !mentionsPenNoun &&
      (/(?:دفتر\s*سوق|سجل\s*سوق|دفتر\s*نعاج|في\s+سوق|الايجار|الإيجار|الرسوم)/.test(normClause) ||
        Boolean(marketLedgerName));

    if (hasDeleteVerb) {
      targetMovementType = detectTargetMovementType(normClause);
      const mentionsMovementWord =
        isLatestTarget ||
        Boolean(targetMovementType) ||
        /(?:عمليه|حركه|معامله|دفعه)/.test(normClause);

      if (mentionsMovementWord && (isLatestTarget || targetMovementType)) {
        intent = 'delete_movement';
      } else {
        intent = 'delete_entity';
        if (mentionsPenNoun || (penName && !personName && !marketLedgerName)) {
          targetEntityKind = 'pen';
        } else if (mentionsMarketNoun || (marketLedgerName && !personName)) {
          targetEntityKind = 'market';
        } else if (mentionsAccountNoun || personName) {
          targetEntityKind = 'debt';
        }
      }
    } else if (hasEditVerb) {
      const mentionsNameEdit = /(?:اسم|تسميه|مسمي)/.test(normClause) && Boolean(valueSideText);
      const mentionsDurationEdit = /(?:مده|لمده|ايام|فتره)/.test(normClause);
      const mentionsShareEdit = /(?:نسبه|بنسبه|حصه)/.test(normClause);
      const mentionsBreederEdit = /(?:مربي|المربي)/.test(normClause) && !mentionsShareEdit;
      const mentionsQuantityEdit = /(?:عدد|رؤوس|نعاج|كميه)/.test(normClause) && !/(?:مبلغ|سعر|قيمه)/.test(normClause);

      targetMovementType = detectTargetMovementType(normClause);

      if (mentionsNameEdit && valueSideText) {
        intent = 'edit_entity';
        editField = 'name';
        const valTokens = valueSideText.split(/\s+/).filter(Boolean);
        newName = cleanTokensList(
          valTokens,
          fullStripSet,
          mentionsPenNoun ? 'pen' : mentionsMarketNoun ? 'market' : 'debt'
        );
        if (mentionsPenNoun && newName && !newName.startsWith('حوش')) {
          newName = `حوش ${newName}`;
        }
        targetEntityKind = mentionsPenNoun ? 'pen' : mentionsMarketNoun ? 'market' : 'debt';
      } else if (mentionsDurationEdit) {
        intent = 'edit_entity';
        editField = 'duration';
        targetEntityKind = 'pen';
      } else if (mentionsShareEdit) {
        intent = 'edit_entity';
        editField = 'breeder_share';
        targetEntityKind = 'pen';
      } else if (mentionsBreederEdit && valueSideText) {
        intent = 'edit_entity';
        editField = 'breeder_name';
        targetEntityKind = 'pen';
        newName = cleanEntityPhrase(valueSideText);
      } else {
        intent = 'edit_movement';
        editField = mentionsQuantityEdit ? 'quantity' : 'amount';
      }
    } else if (
      categoryHits.has('inquiry') &&
      !hasCreateVerb &&
      !/(?:اشتريت|شراء|بعت|بيع|صرفت|مات|ماتت|نفوق|اعطيت|سلفت|سدد)/.test(normClause)
    ) {
      intent = 'inquiry';
    } else if (hasCreateVerb && mentionsPenNoun) {
      intent = 'create_pen';
    } else if (hasCreateVerb && mentionsMarketNoun) {
      intent = numbers.length > 0 ? 'market_ledger' : 'create_market';
    } else if (hasCreateVerb && mentionsAccountNoun && !mentionsPenNoun && !mentionsMarketNoun && numbers.length === 0) {
      intent = 'create_debt';
    } else if (isMarketEntry) {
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

    const durationMatch = toWesternDigits(clauseText).match(/(?:لمدة|لمده|مدة|مده|إلى|الى)\s*(\d+)\s*(?:يوم|ايام|أيام)/);
    if (durationMatch) {
      durationDays = parseInt(durationMatch[1], 10);
    } else {
      const dMatch2 = toWesternDigits(clauseText).match(/(?:لمدة|لمده|مدة|مده)\s*(\d+)/);
      if (dMatch2) durationDays = parseInt(dMatch2[1], 10);
    }

    const shareMatch = toWesternDigits(clauseText).match(/(?:نسبة|نسبه|بنسبة|بنسبه)\s*(?:المربي\s*)?(?:في\s+[\u0600-\u06FF\s]+)?(?:إلى|الى)?\s*(\d+)\s*%?/);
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
      const capSegment = clauseText.match(/(?:راس\s*مال|رأس\s*مال|راسمال|تمويل|بمبلغ)[^ثم،,]*/);
      if (capSegment) {
        const capNums = extractNumbersFromArabic(capSegment[0]);
        if (capNums.length > 0) amount = capNums[0].value;
      } else if (numbers.length > 0) {
        const candidates = numbers.filter((n) => n.value !== durationDays && n.value !== breederSharePercent);
        if (candidates.length > 0) amount = candidates[candidates.length - 1].value;
      }
    } else if (intent === 'edit_movement') {
      const valueNums = valueSideText ? extractNumbersFromArabic(valueSideText) : numbers;
      const targetNums = valueNums.length > 0 ? valueNums : numbers;
      if (targetNums.length > 0) {
        if (editField === 'quantity') {
          quantity = targetNums[targetNums.length - 1].value;
        } else {
          amount = targetNums[targetNums.length - 1].value;
        }
      }
    } else if (intent === 'edit_entity') {
      const valueNums = valueSideText ? extractNumbersFromArabic(valueSideText) : numbers;
      if (editField === 'duration' && valueNums.length > 0) {
        durationDays = Math.max(1, Math.round(valueNums[valueNums.length - 1].value));
      } else if (editField === 'breeder_share' && valueNums.length > 0) {
        breederSharePercent = Math.min(100, Math.max(0, valueNums[valueNums.length - 1].value));
      }
    } else if (intent === 'pen_purchase' || intent === 'pen_sale') {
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
    } else if (
      intent === 'pen_capital' ||
      intent === 'pen_expense' ||
      intent === 'debt_given' ||
      intent === 'debt_received'
    ) {
      if (numbers.length > 0) {
        amount = numbers[numbers.length - 1].value;
      }
    }

    // Also include any token immediately following a name marker in knownNamesForFilter when an entity name was resolved
    const markerCollectedNames: string[] = [];
    for (let i = 0; i < clauseTokens.length; i++) {
      const tok = clauseTokens[i];
      const bareB = tok.length > 2 && tok.startsWith('ب') ? tok.slice(1) : tok;
      if ((nameMarkers.has(tok) || nameMarkers.has(bareB)) && i + 1 < clauseTokens.length) {
        markerCollectedNames.push(clauseTokens[i + 1]);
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
      ...(newName ? [newName] : []),
      ...markerCollectedNames,
    ];

    const unknownWords = detectUnknownWords(clauseText, learnedWords, knownNamesForFilter);
    unknownWords.forEach((w) => allUnknownWords.add(w));

    parsedClauses.push({
      rawText: clauseText,
      intent,
      penName: penName || (!mentionsAccountNoun && !mentionsMarketNoun ? globalPenName : undefined),
      breederName,
      ownerName,
      durationDays,
      breederSharePercent,
      marketLedgerName: marketLedgerName || (!mentionsPenNoun && !mentionsAccountNoun ? globalMarketName : undefined),
      marketName,
      personName: personName || (!mentionsPenNoun && !mentionsMarketNoun ? globalPersonName : undefined),
      targetEntityKind,
      targetMovementType,
      isLatestTarget: isLatestTarget || undefined,
      editField,
      newName,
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
