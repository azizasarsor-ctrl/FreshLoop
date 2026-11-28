/**
 * Turns raw OCR text from a supermarket receipt into candidate items.
 * The output is only a suggestion: the user reviews, fixes and approves
 * every line before anything enters the inventory (section 5).
 */
export interface ParsedLine {
  name: string;
  quantity: number;
  unit?: 'unit' | 'kg';
  price?: number;
  /** Low when the line looked unusual (e.g. no price); the review screen highlights it. */
  confidence: 'high' | 'low';
  raw: string;
}

const SKIP = [
  'סה"כ', 'סהכ', 'סה״כ', 'מע"מ', 'מעמ', 'מע״מ', 'הנחה', 'הנחת', 'מבצע', 'עודף', 'מזומן', 'אשראי',
  'כרטיס', 'תשלום', 'לתשלום', 'קופה', 'קופאי', 'ח.פ', 'ע.מ', 'עוסק', 'טלפון', 'טל:', 'טל.', 'תאריך',
  'שעה', 'חשבונית', 'קבלה', 'סניף', 'מספר', 'פריטים', 'תודה', 'שוברים', 'נקודות', 'מועדון',
  'total', 'subtotal', 'vat', 'tax', 'cash', 'change', 'visa', 'mastercard', 'discount', 'thank',
  'פיקדון', 'פקדון', 'שקית',
];

const PRICE_RE = /-?\d{1,4}[.,]\d{2}(?!\d)/g;
/** Same pattern without the global flag, safe for .test() (no lastIndex state). */
const HAS_PRICE = /-?\d{1,4}[.,]\d{2}(?!\d)/;
const QTY_TIMES_RE = /(\d+(?:[.,]\d+)?)\s*(?:יח['׳]?|ק"?ג|ק״ג|kg)?\s*[xX×*]\s*(\d{1,4}[.,]\d{2})/;
const WEIGHT_RE = /(\d+[.,]\d{3})\s*(?:ק"?ג|ק״ג|kg)/i;

const num = (s: string) => Number(s.replace(',', '.'));

function isSkipped(line: string): boolean {
  const l = line.toLowerCase();
  return SKIP.some((k) => l.includes(k.toLowerCase()));
}

function cleanName(s: string): string {
  return s
    .replace(PRICE_RE, ' ')
    .replace(QTY_TIMES_RE, ' ')
    .replace(WEIGHT_RE, ' ')
    .replace(/\b\d{7,14}\b/g, ' ') // barcodes
    .replace(/[|=_*#~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lines that are only quantity details ("2 X 5.90") belong to the item above them. */
function isQtyOnly(line: string): boolean {
  return (QTY_TIMES_RE.test(line) || WEIGHT_RE.test(line)) && cleanName(line).replace(/[^\p{L}]/gu, '').length < 2;
}

export function parseReceipt(text: string): ParsedLine[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: ParsedLine[] = [];
  // Lines before the first priced line are the receipt header (store name, branch, address).
  const firstPriced = lines.findIndex((l) => !isSkipped(l) && HAS_PRICE.test(l));

  for (const raw of lines.slice(Math.max(firstPriced, 0))) {
    if (isSkipped(raw)) continue;
    const prices = raw.match(PRICE_RE) ?? [];
    const lastPrice = prices.length ? num(prices[prices.length - 1]) : undefined;
    if (lastPrice !== undefined && lastPrice < 0) continue; // discount lines

    const times = raw.match(QTY_TIMES_RE);
    const weight = raw.match(WEIGHT_RE);

    if (isQtyOnly(raw) && out.length) {
      const prev = out[out.length - 1];
      if (weight) { prev.quantity = num(weight[1]); prev.unit = 'kg'; }
      else if (times) { prev.quantity = num(times[1]); }
      if (lastPrice !== undefined) prev.price = lastPrice;
      continue;
    }

    const name = cleanName(raw);
    const letters = name.replace(/[^\p{L}]/gu, '');
    if (letters.length < 2) continue; // separators, codes, noise

    out.push({
      name,
      quantity: weight ? num(weight[1]) : times ? num(times[1]) : 1,
      unit: weight ? 'kg' : 'unit',
      price: lastPrice,
      confidence: lastPrice === undefined ? 'low' : 'high',
      raw,
    });
  }
  return out;
}
