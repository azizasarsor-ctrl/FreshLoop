import { matchRecipes, SUBSTITUTES, type RecipeMatch } from './recipes';
import { computeStatus, daysLeft, needsAttention } from './status';
import type { Item } from './types';

/**
 * Tools the FreshLoop agent can call. The mock agent calls them directly today;
 * the OpenAI agent will receive the same names and JSON schemas as function tools.
 * Tools only read data. Changing the inventory always goes through a button the user taps.
 */
export const AGENT_TOOLS = [
  {
    name: 'list_inventory',
    description: 'Lists the food items currently at home, with quantity, expiry date, date type (use_by or best_before) and whether the date was entered by the user or estimated.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_expiring',
    description: 'Lists items that expire within 3 days or have reached their expiry date and need checking, most urgent first.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'suggest_recipes',
    description: 'Suggests recipes using items at home, prioritizing items close to expiry. Never uses items past their use_by date. Returns missing ingredients for each recipe.',
    parameters: {
      type: 'object',
      properties: {
        exclude: { type: 'array', items: { type: 'string' }, description: 'Item names the user said are not actually at home.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'find_substitute',
    description: 'Returns common substitutes for an ingredient.',
    parameters: {
      type: 'object',
      properties: { ingredient: { type: 'string' } },
      required: ['ingredient'],
      additionalProperties: false,
    },
  },
] as const;

export type ToolName = (typeof AGENT_TOOLS)[number]['name'];

export interface ItemSummary {
  id: string;
  name: string;
  quantity: number;
  unit?: string;
  expiryDate?: string;
  daysLeft?: number;
  dateType: Item['dateType'];
  dateSource: Item['dateSource'];
  status: ReturnType<typeof computeStatus>;
}

const summarize = (i: Item, now: Date): ItemSummary => ({
  id: i.id, name: i.name, quantity: i.quantity, unit: i.unit, expiryDate: i.expiryDate,
  daysLeft: daysLeft(i, now), dateType: i.dateType, dateSource: i.dateSource, status: computeStatus(i, now),
});

export const tools = {
  list_inventory: (items: Item[], now = new Date()) => items.filter((i) => !i.removed).map((i) => summarize(i, now)),
  list_expiring: (items: Item[], now = new Date()) => needsAttention(items.filter((i) => !i.removed), now).map((i) => summarize(i, now)),
  suggest_recipes: (items: Item[], exclude: string[] = [], now = new Date()): RecipeMatch[] =>
    matchRecipes(items.filter((i) => !i.removed), now, exclude).slice(0, 3),
  find_substitute: (ingredient: string) => SUBSTITUTES.find((s) => s.keys.some((k) => ingredient.includes(k))),
};
