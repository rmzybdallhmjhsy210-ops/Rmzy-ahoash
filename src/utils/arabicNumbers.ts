import { normalizeArabic } from '../data/arabicDictionary';

const ARABIC_INDIC_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '٫': '.',
  '٬': '',
};

export function toWesternDigits(input: string): string {
  return input.replace(/[٠-٩٫٬]/g, (ch) => ARABIC_INDIC_MAP[ch] ?? ch);
}

const ONES_WORDS: Record<string, number> = {
  'صفر': 0,
  'واحد': 1,
  'واحده': 1,
  'احد': 1,
  'اثنان': 2,
  'اثنين': 2,
  'ثنتين': 2,
  'اثنتين': 2,
  'ثلاث': 3,
  'ثلاثه': 3,
  'اربع': 4,
  'اربعه': 4,
  'خمس': 5,
  'خمسه': 5,
  'ست': 6,
  'سته': 6,
  'سبع': 7,
  'سبعه': 7,
  'ثمان': 8,
  'ثماني': 8,
  'ثمانيه': 8,
  'تسع': 9,
  'تسعه': 9,
  'عشر': 10,
  'عشره': 10,
  'احدي عشر': 11,
  'احد عشر': 11,
  'اثنا عشر': 12,
  'اثني عشر': 12,
  'اطنعش': 12,
  'ثلاثه عشر': 13,
  'اربعه عشر': 14,
  'خمسه عشر': 15,
  'سته عشر': 16,
  'سبعه عشر': 17,
  'ثمانيه عشر': 18,
  'تسعه عشر': 19,
};

const TENS_WORDS: Record<string, number> = {
  'عشرون': 20,
  'عشرين': 20,
  'ثلاثون': 30,
  'ثلاثين': 30,
  'اربعون': 40,
  'اربعين': 40,
  'خمسون': 50,
  'خمسين': 50,
  'ستون': 60,
  'ستين': 60,
  'سبعون': 70,
  'سبعين': 70,
  'ثمانون': 80,
  'ثمانين': 80,
  'تسعون': 90,
  'تسعين': 90,
};

const HUNDREDS_WORDS: Record<string, number> = {
  'مئه': 100,
  'مائه': 100,
  'ميه': 100,
  'مئتين': 200,
  'مائتين': 200,
  'ميتين': 200,
  'ثلاثمئه': 300,
  'ثلاثمائه': 300,
  'ثلاثميه': 300,
  'اربعمئه': 400,
  'اربعميه': 400,
  'خمسمئه': 500,
  'خمسمائه': 500,
  'خمسميه': 500,
  'ستمئه': 600,
  'ستميه': 600,
  'سبعمئه': 700,
  'سبعميه': 700,
  'ثمانمئه': 800,
  'ثمانميه': 800,
  'تسعمئه': 900,
  'تسعميه': 900,
};

const SCALE_WORDS: Record<string, number> = {
  'الف': 1000,
  'الاف': 1000,
  'الفين': 2000,
  'مليون': 1_000_000,
  'ملايين': 1_000_000,
  'مليونين': 2_000_000,
};

const FRACTION_WORDS: Record<string, number> = {
  'نص': 0.5,
  'نصف': 0.5,
  'ربع': 0.25,
  'ثلاث ارباع': 0.75,
};

export interface ExtractedNumber {
  value: number;
  raw: string;
  startIndex: number;
  endIndex: number;
}

/**
 * Normalizes numbers and colloquial Arabic multipliers inside text and extracts numeric tokens in order.
 * Supports:
 * - "50 ألف" -> 50000
 * - "25 الف ونص" -> 25500
 * - "ألفين" -> 2000
 * - "خمسة وعشرين ألف" -> 25000
 * - "مليون ونص" -> 1500000
 * - "20,500" or "٢٠٥٠٠" -> 20500
 */
export function extractNumbersFromArabic(input: string): ExtractedNumber[] {
  const western = toWesternDigits(input);
  const results: ExtractedNumber[] = [];

  // Step 1: Match patterns like "50 ألف" / "1.5 مليون" / "50 الف ونص"
  // Token-based scan to handle both numeric+scale and Arabic word numbers accurately
  const tokenRegex = /(\d+(?:[.,]\d+)?(?:\s*(?:الف|ألف|آلاف|الاف|مليون|ملايين)(?:\s*و\s*(?:نص|نصف|ربع))?)?|[\u0600-\u06FF]+(?:\s+و\s*[\u0600-\u06FF]+)*)/g;
  // Instead of an overly broad regex for Arabic words, let's tokenize whitespace & punctuation cleanly
  const tokens: { raw: string; norm: string; start: number; end: number; num?: number }[] = [];
  const wordRe = /[\d٠-٩.,]+|[\u0600-\u06FF]+/g;
  let m: RegExpExecArray | null;
  while ((m = wordRe.exec(western)) !== null) {
    const raw = m[0];
    const cleanNumStr = raw.replace(/,/g, '');
    const numeric = /^\d+(?:\.\d+)?$/.test(cleanNumStr) ? parseFloat(cleanNumStr) : undefined;
    tokens.push({
      raw,
      norm: normalizeArabic(raw),
      start: m.index,
      end: m.index + raw.length,
      num: numeric,
    });
  }

  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    const next = tokens[i + 1];
    const next2 = tokens[i + 2];

    // Case A: Numeric digit token
    if (t.num !== undefined) {
      let value = t.num;
      let endIdx = t.end;
      let consumed = 1;

      if (next && (next.norm === 'الف' || next.norm === 'الاف')) {
        value *= 1000;
        endIdx = next.end;
        consumed = 2;

        // Check "ونص" / "و نص" / "وربع"
        if (tokens[i + 2] && tokens[i + 2].norm === 'ونص') {
          value += 500;
          endIdx = tokens[i + 2].end;
          consumed = 3;
        } else if (tokens[i + 2] && tokens[i + 2].norm === 'و' && tokens[i + 3] && FRACTION_WORDS[tokens[i + 3].norm]) {
          value += 1000 * FRACTION_WORDS[tokens[i + 3].norm];
          endIdx = tokens[i + 3].end;
          consumed = 4;
        }
      } else if (next && (next.norm === 'مليون' || next.norm === 'ملايين')) {
        value *= 1_000_000;
        endIdx = next.end;
        consumed = 2;
        if (tokens[i + 2] && tokens[i + 2].norm === 'ونص') {
          value += 500_000;
          endIdx = tokens[i + 2].end;
          consumed = 3;
        } else if (tokens[i + 2] && tokens[i + 2].norm === 'و' && tokens[i + 3] && FRACTION_WORDS[tokens[i + 3].norm]) {
          value += 1_000_000 * FRACTION_WORDS[tokens[i + 3].norm];
          endIdx = tokens[i + 3].end;
          consumed = 4;
        }
      } else if (next && (next.norm === 'ونص' || next.norm === 'ونصف')) {
        value += 0.5;
        endIdx = next.end;
        consumed = 2;
      }

      results.push({
        value,
        raw: western.slice(t.start, endIdx),
        startIndex: t.start,
        endIndex: endIdx,
      });
      i += consumed;
      continue;
    }

    // Case B: Arabic word number sequence
    const parsedSeq = tryParseArabicNumberWords(tokens, i);
    if (parsedSeq) {
      results.push({
        value: parsedSeq.value,
        raw: western.slice(t.start, parsedSeq.endIndex),
        startIndex: t.start,
        endIndex: parsedSeq.endIndex,
      });
      i += parsedSeq.consumed;
      continue;
    }

    // Check standalone "ونص" attached without space? Usually handled, skip single non-number
    if (t.norm === 'نص' && next && (next.norm === 'الف' || next.norm === 'مليون')) {
      const val = next.norm === 'الف' ? 500 : 500_000;
      results.push({
        value: val,
        raw: western.slice(t.start, next.end),
        startIndex: t.start,
        endIndex: next.end,
      });
      i += 2;
      continue;
    }

    // Also handle "ب2000" or "بـ2000" where Arabic letter 'ب' is glued to digits (already split by regex [\d]+ vs [\u0600-\u06FF]+)
    void next2;
    i++;
  }

  return results;
}

function stripLeadingWaw(norm: string): { stripped: string; hadWaw: boolean } {
  if (norm.startsWith('و') && norm.length > 2) {
    const candidate = norm.slice(1);
    if (
      candidate in ONES_WORDS ||
      candidate in TENS_WORDS ||
      candidate in HUNDREDS_WORDS ||
      candidate in SCALE_WORDS ||
      candidate in FRACTION_WORDS
    ) {
      return { stripped: candidate, hadWaw: true };
    }
  }
  return { stripped: norm, hadWaw: false };
}

function lookupSmallWord(norm: string): number | undefined {
  if (norm in ONES_WORDS) return ONES_WORDS[norm];
  if (norm in TENS_WORDS) return TENS_WORDS[norm];
  if (norm in HUNDREDS_WORDS) return HUNDREDS_WORDS[norm];
  return undefined;
}

function tryParseArabicNumberWords(
  tokens: { raw: string; norm: string; start: number; end: number }[],
  startIdx: number
): { value: number; consumed: number; endIndex: number } | null {
  let idx = startIdx;
  let total = 0;
  let currentGroup = 0;
  let matchedAny = false;
  let lastScale = 0;
  let lastEnd = tokens[startIdx].end;

  while (idx < tokens.length) {
    const tok = tokens[idx];
    // Ignore isolated 'و' between number words
    if (tok.norm === 'و' && matchedAny && idx + 1 < tokens.length) {
      const peek = tokens[idx + 1].norm;
      if (
        lookupSmallWord(peek) !== undefined ||
        peek in SCALE_WORDS ||
        peek in FRACTION_WORDS
      ) {
        // If we already matched a scale (e.g. ألفين) and the upcoming group leads into another scale >= lastScale, stop so they stay separate numbers
        if (lastScale > 0 && !(peek in FRACTION_WORDS)) {
          let lookahead = idx + 1;
          let hasEqualOrHigherScaleAhead = false;
          while (lookahead < tokens.length && lookahead <= idx + 5) {
            const lw = stripLeadingWaw(tokens[lookahead].norm).stripped;
            if (lw in SCALE_WORDS && SCALE_WORDS[lw] >= lastScale) {
              hasEqualOrHigherScaleAhead = true;
              break;
            }
            if (
              tokens[lookahead].norm !== 'و' &&
              lookupSmallWord(lw) === undefined &&
              !(lw in FRACTION_WORDS)
            ) {
              break;
            }
            lookahead++;
          }
          if (hasEqualOrHigherScaleAhead) {
            break;
          }
        }
        idx++;
        continue;
      }
    }

    const { stripped, hadWaw } = stripLeadingWaw(tok.norm);
    const word = matchedAny && hadWaw ? stripped : tok.norm;

    // Avoid treating leading 'و' at start of a phrase as part of a number unless preceded by number
    if (!matchedAny && tok.norm.startsWith('و') && !(tok.norm in ONES_WORDS) && !(tok.norm in SCALE_WORDS)) {
      break;
    }

    const small = lookupSmallWord(word);
    if (small !== undefined) {
      currentGroup += small;
      matchedAny = true;
      lastEnd = tok.end;
      idx++;
      continue;
    }

    if (word in SCALE_WORDS) {
      const scale = SCALE_WORDS[word];
      if (scale === 2000 || scale === 2_000_000) {
        total += scale;
        lastScale = scale / 2;
      } else {
        const mult = currentGroup > 0 ? currentGroup : 1;
        total += mult * scale;
        currentGroup = 0;
        lastScale = scale;
      }
      matchedAny = true;
      lastEnd = tok.end;
      idx++;
      continue;
    }

    if (matchedAny && word in FRACTION_WORDS) {
      const frac = FRACTION_WORDS[word];
      // If total is in thousands/millions, apply fraction to last scale
      if (total >= 1_000_000 && total % 1_000_000 === 0) {
        total += 1_000_000 * frac;
      } else if (total >= 1000 && total % 1000 === 0) {
        total += 1000 * frac;
      } else {
        currentGroup += frac;
      }
      lastEnd = tok.end;
      idx++;
      continue;
    }

    break;
  }

  if (!matchedAny) return null;
  return {
    value: total + currentGroup,
    consumed: idx - startIdx,
    endIndex: lastEnd,
  };
}
