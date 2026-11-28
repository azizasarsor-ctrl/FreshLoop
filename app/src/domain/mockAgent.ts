import { tools, type ItemSummary } from './agentTools';
import type { RecipeMatch } from './recipes';
import { SUBSTITUTES } from './recipes';
import { daysBetween, parseDay } from './dates';
import type { Item } from './types';

/**
 * Mock agent: rule-based Hebrew replies built from the real tools and the real inventory.
 * It stands in for the OpenAI agent so the interface can be tested locally.
 */
export type AgentAction = { kind: 'open_item'; itemId: string; label: string } | { kind: 'ask'; text: string; label: string };

export interface AgentReply {
  text: string;
  recipes?: RecipeMatch[];
  items?: ItemSummary[];
  actions?: AgentAction[];
  /** Item names the user said are not at home; the screen keeps them for the rest of the conversation. */
  excludeAdd?: string[];
}

export interface MockContext {
  items: Item[];
  exclude: string[];
  now?: Date;
}

const days = (d?: number) =>
  d === undefined ? 'ללא תאריך' : d < -1 ? `עבר לפני ${-d} ימים` : d === -1 ? 'עבר אתמול' : d === 0 ? 'היום' : d === 1 ? 'מחר' : `בעוד ${d} ימים`;

const RE = {
  missing: /(אין לי|נגמר|נגמרה|נגמרו|לא קיים|לא קיימת|לא נמצא|כבר אין|זרקתי)/,
  substitute: /(במקום|תחליף|חלופה|להחליף)/,
  recipes: /(להכין|לבשל|מתכון|מתכונים|לאכול|ארוחה|ארוחת|רעב|רעיונות|הצעות)/,
  noShopping: /(בלי לקנות|בלי קניות|רק ממה שיש)/,
  expiring: /(תפוגה|לפוג|יפוג|פג |פגים|מתקלקל|דחוף|לזרוק|בקרוב)/,
  inventory: /(מה יש|מלאי|במקרר|בבית|רשימה)/,
  hello: /^(היי|שלום|הי|בוקר טוב|ערב טוב)/,
};

/** Excluded items, and items past their use_by date that were left out on purpose. */
function safetyNote(items: Item[], now: Date): string | undefined {
  const blocked = items.filter((i) => !i.removed && i.dateType === 'use_by' && i.expiryDate && daysBetween(now, parseDay(i.expiryDate)) < 0);
  if (!blocked.length) return undefined;
  return `לא השתמשתי ב${blocked.map((i) => i.name).join(', ')}, כי עבר תאריך "לשימוש עד".`;
}

export function mockReply(input: string, ctx: MockContext): AgentReply {
  const now = ctx.now ?? new Date();
  const text = input.trim();
  const active = ctx.items.filter((i) => !i.removed);

  if (RE.missing.test(text)) {
    const hit = active.find((i) => text.includes(i.name.split(' ')[0]));
    if (!hit) {
      return { text: 'לא מצאתי את המוצר הזה במלאי. איזה מוצר בדיוק חסר?' };
    }
    const exclude = [...ctx.exclude, hit.name];
    const recipes = tools.suggest_recipes(ctx.items, exclude, now).slice(0, 2);
    return {
      text: `הבנתי, ${hit.name} לא בבית. לא אציע אותו יותר בשיחה הזו. כדאי לעדכן אותו גם במלאי.` +
        (recipes.length ? '\nהנה הצעות בלעדיו:' : ''),
      recipes,
      excludeAdd: [hit.name],
      actions: [{ kind: 'open_item', itemId: hit.id, label: `עדכון ${hit.name} במלאי` }],
    };
  }

  if (RE.substitute.test(text)) {
    const sub = SUBSTITUTES.find((s) => s.keys.some((k) => text.includes(k)));
    if (!sub) return { text: 'לאיזה מצרך צריך תחליף? למשל ביצים, חלב, חמאה או עגבניות.' };
    return { text: `במקום ${sub.name} אפשר להשתמש ב:\n${sub.options.map((o) => `• ${o}`).join('\n')}` };
  }

  if (RE.recipes.test(text)) {
    const all = tools.suggest_recipes(ctx.items, ctx.exclude, now);
    const noShopping = RE.noShopping.test(text);
    const recipes = noShopping ? all.filter((m) => m.missing.length === 0) : all;
    if (noShopping && !recipes.length) {
      return { text: 'אין מתכון מהרשימה שלי שאפשר להכין בלי לקנות כלום. אפשר לבחור מתכון שחסר בו מצרך אחד, או לשאול על תחליף.' };
    }
    if (!recipes.length) {
      return { text: 'לא מצאתי מתכון שמתאים למה שיש במלאי. נסו להוסיף מוצרים, או לשאול על מצרך מסוים.' };
    }
    const top = recipes[0];
    const lead = top.urgent.length
      ? `כדאי להשתמש קודם ב${top.urgent.map((i) => i.name).join(' וב')}. הנה מה שאפשר להכין:`
      : 'הנה מה שאפשר להכין עם מה שיש בבית:';
    const note = safetyNote(ctx.items, now);
    return {
      text: note ? `${lead}\n${note}` : lead,
      recipes,
      actions: [{ kind: 'ask', text: 'עוד רעיונות בלי לקנות כלום', label: 'עוד רעיונות' }],
    };
  }

  if (RE.expiring.test(text)) {
    const list = tools.list_expiring(ctx.items, now);
    if (!list.length) return { text: 'אין כרגע מוצרים שמתקרבים לתפוגה. כל הכבוד!' };
    return {
      text: `${list.length} מוצרים דורשים תשומת לב:\n${list.map((i) => `• ${i.name}: ${days(i.daysLeft)}`).join('\n')}`,
      items: list,
      actions: [{ kind: 'ask', text: 'מה אפשר להכין מהם?', label: 'מה להכין מהם?' }],
    };
  }

  if (RE.inventory.test(text)) {
    const list = tools.list_inventory(ctx.items, now);
    if (!list.length) return { text: 'המלאי ריק. אפשר לסרוק קבלה או להוסיף מוצרים ידנית.' };
    const sorted = [...list].sort((a, b) => (a.expiryDate ?? '9999').localeCompare(b.expiryDate ?? '9999'));
    return { text: `יש ${list.length} מוצרים בבית. הנה הם, לפי סדר התפוגה:`, items: sorted };
  }

  if (RE.hello.test(text)) {
    return { text: 'היי! אפשר לשאול אותי מה להכין, מה עומד לפוג, או מה יש בבית.' };
  }

  return {
    text: 'עדיין לומד. אני יכול לעזור עם:\n• מה להכין ממה שיש בבית\n• מה עומד לפוג\n• מה יש במלאי\n• תחליף למצרך\nאפשר גם לספר לי שמוצר כבר לא בבית.',
  };
}
