import { z } from 'zod';

const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a date as YYYY-MM-DD')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'Not a real calendar date');

const dateType = z.enum(['use_by', 'best_before']);
const dateSource = z.enum(['user', 'estimated']);

const name = z.string().trim().min(1).max(200);
const quantity = z.number().finite().min(0).max(100_000);
const unit = z.string().trim().min(1).max(30);
const price = z.number().finite().min(0).max(1_000_000);
const receiptId = z.string().trim().min(1).max(100);

/** One item to add. Matches the app's Item minus the server-assigned fields (id, addedAt, removed*). */
export const itemInput = z
  .object({
    name,
    quantity,
    unit: unit.optional(),
    price: price.optional(),
    expiryDate: isoDay.optional(),
    dateType: dateType.default('best_before'),
    dateSource: dateSource.default('user'),
    receiptId: receiptId.optional(),
  })
  .strict();

export const createItemsBody = z.object({ items: z.array(itemInput).min(1).max(100) }).strict();

/** Partial update. null clears an optional field. */
export const patchItemBody = z
  .object({
    name: name.optional(),
    quantity: quantity.optional(),
    unit: unit.nullable().optional(),
    price: price.nullable().optional(),
    expiryDate: isoDay.nullable().optional(),
    dateType: dateType.optional(),
    dateSource: dateSource.optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, 'Send at least one field to change');

export const removeBody = z
  .object({
    how: z.enum(['consumed', 'discarded']),
    reason: z.string().trim().max(200).optional(),
  })
  .strict();

export const settingsBody = z.object({ notifications: z.boolean() }).strict();

export const uuid = z.string().uuid();

export type ItemInput = z.infer<typeof itemInput>;
export type PatchItemBody = z.infer<typeof patchItemBody>;
