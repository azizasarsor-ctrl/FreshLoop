import { daysLeft, isSafeToSuggest } from './status';
import type { Item } from './types';

/**
 * A small built-in recipe catalog for the mock agent (student-friendly, few ingredients).
 * The real agent will generate recipes with the model; ranking rules stay the same.
 */
export interface Ingredient {
  name: string;
  /** Substrings that match an inventory item name. */
  keys: string[];
  /** Pantry staples (oil, salt...) are assumed to be at home and never listed as missing. */
  pantry?: boolean;
}

export interface Recipe {
  id: string;
  title: string;
  minutes: number;
  ingredients: Ingredient[];
}

const ing = (name: string, ...keys: string[]): Ingredient => ({ name, keys: keys.length ? keys : [name] });
const pantry = (name: string): Ingredient => ({ name, keys: [name], pantry: true });

export const RECIPES: Recipe[] = [
  { id: 'shakshuka', title: 'שקשוקה', minutes: 20, ingredients: [ing('ביצים', 'ביצ'), ing('עגבניות', 'עגבני'), ing('בצל'), pantry('שמן'), pantry('מלח')] },
  { id: 'omelette', title: 'חביתה עם ירקות', minutes: 10, ingredients: [ing('ביצים', 'ביצ'), ing('עגבניות', 'עגבני'), ing('גבינה', 'גבינ'), pantry('שמן')] },
  { id: 'pasta-tomato', title: 'פסטה ברוטב עגבניות', minutes: 20, ingredients: [ing('פסטה', 'פסטה', 'ספגטי'), ing('עגבניות', 'עגבני'), ing('בצל'), ing('גבינה צהובה', 'גבינה צהובה', 'גבינה'), pantry('שמן')] },
  { id: 'salad', title: 'סלט ישראלי', minutes: 10, ingredients: [ing('עגבניות', 'עגבני'), ing('מלפפונים', 'מלפפון'), ing('בצל'), ing('לימון'), pantry('שמן זית')] },
  { id: 'toast', title: 'טוסט גבינה', minutes: 8, ingredients: [ing('לחם', 'לחם'), ing('גבינה צהובה', 'גבינה צהובה', 'גבינה'), ing('עגבניות', 'עגבני')] },
  { id: 'chicken-rice', title: 'אורז מוקפץ עם עוף וירקות', minutes: 30, ingredients: [ing('אורז'), ing('חזה עוף', 'עוף'), ing('בצל'), ing('גזר'), pantry('רוטב סויה')] },
  { id: 'french-toast', title: 'פרנץ׳ טוסט', minutes: 15, ingredients: [ing('לחם', 'לחם'), ing('ביצים', 'ביצ'), ing('חלב', 'חלב'), pantry('סוכר')] },
  { id: 'smoothie', title: 'שייק יוגורט ופירות', minutes: 5, ingredients: [ing('יוגורט', 'יוגורט'), ing('בננה', 'בננ'), ing('חלב', 'חלב')] },
];

export interface RecipeMatch {
  recipe: Recipe;
  have: { ingredient: string; item: Item }[];
  missing: string[];
  /** Items in this recipe that are close to expiry, most urgent first. */
  urgent: Item[];
  score: number;
}

const findItem = (ingr: Ingredient, items: Item[]) =>
  items
    .filter((i) => ingr.keys.some((k) => i.name.includes(k)))
    .sort((a, b) => (a.expiryDate ?? '9999').localeCompare(b.expiryDate ?? '9999'))[0];

/**
 * Ranks recipes for what is at home (spec section 8):
 * - items past their use_by date are never used
 * - recipes that use items close to expiry rank first
 * - recipes with missing ingredients are allowed, and the missing list is shown
 */
export function matchRecipes(items: Item[], now: Date = new Date(), exclude: string[] = []): RecipeMatch[] {
  const usable = items.filter((i) => isSafeToSuggest(i, now) && !exclude.some((x) => i.name.includes(x)));
  return RECIPES.map((recipe) => {
    const have: RecipeMatch['have'] = [];
    const missing: string[] = [];
    for (const ingr of recipe.ingredients) {
      if (ingr.pantry) continue;
      const item = findItem(ingr, usable);
      if (item) have.push({ ingredient: ingr.name, item });
      else missing.push(ingr.name);
    }
    const urgent = have
      .map((h) => h.item)
      .filter((i) => { const d = daysLeft(i, now); return d !== undefined && d <= 3; })
      .sort((a, b) => (daysLeft(a, now) ?? 99) - (daysLeft(b, now) ?? 99));
    const score = urgent.length * 10 + have.length * 3 - missing.length * 4;
    return { recipe, have, missing, urgent, score };
  })
    .filter((m) => m.have.length > 0)
    .sort((a, b) => b.score - a.score);
}

/** Common substitutes, used by the agent when the user asks for an alternative. */
export const SUBSTITUTES: { keys: string[]; name: string; options: string[] }[] = [
  { keys: ['ביצ'], name: 'ביצים', options: ['בננה מעוכה (באפייה)', 'כף טחינה + כף מים', 'יוגורט (רבע כוס לביצה)'] },
  { keys: ['חלב'], name: 'חלב', options: ['משקה שיבולת שועל או סויה', 'יוגורט מדולל במים', 'מים (בפנקייקים ובפרנץ׳ טוסט)'] },
  { keys: ['שמנת'], name: 'שמנת', options: ['יוגורט', 'חלב עם מעט חמאה', 'גבינה לבנה'] },
  { keys: ['חמאה'], name: 'חמאה', options: ['שמן (שלושה רבעים מהכמות)', 'יוגורט באפייה'] },
  { keys: ['עגבני'], name: 'עגבניות', options: ['רסק עגבניות עם מים', 'רוטב עגבניות מוכן', 'פלפל אדום קלוי'] },
  { keys: ['גבינ'], name: 'גבינה', options: ['טופו מפורר', 'קוטג׳', 'יוגורט סמיך'] },
  { keys: ['לימון'], name: 'לימון', options: ['חומץ', 'מיץ תפוזים'] },
];
