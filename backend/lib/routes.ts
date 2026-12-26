import { z } from 'zod';

import { HttpError, json, type ApiRequest, type ApiResponse } from './http.js';
import type { EditableItem } from './mapping.js';
import type { Repo } from './repo.js';
import { createItemsBody, patchItemBody, removeBody, settingsBody, uuid } from './schemas.js';

export interface RouteContext {
  req: ApiRequest;
  userId: string;
  householdId: string;
  repo: Repo;
}

export type RouteFn = (ctx: RouteContext) => Promise<ApiResponse>;

function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const detail = result.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ');
    throw new HttpError(400, 'invalid_request', detail);
  }
  return result.data;
}

function itemId(req: ApiRequest): string {
  const raw = req.query.id;
  return parse(uuid, Array.isArray(raw) ? raw[0] : raw);
}

export const me: RouteFn = async ({ userId, householdId }) => json(200, { userId, householdId });

export const listItems: RouteFn = async ({ repo, householdId }) =>
  json(200, { items: await repo.listItems(householdId) });

export const createItems: RouteFn = async ({ req, repo, householdId, userId }) => {
  const body = parse(createItemsBody, req.body);
  return json(201, { items: await repo.createItems(householdId, userId, body.items) });
};

export const patchItem: RouteFn = async ({ req, repo, householdId }) => {
  const id = itemId(req);
  const patch = parse(patchItemBody, req.body);
  const current = await repo.getItem(householdId, id, true);
  if (!current) throw new HttpError(404, 'not_found', 'Item not found');
  if (current.removed) throw new HttpError(409, 'item_removed', 'A consumed or discarded item cannot be edited');

  const merged: EditableItem = {
    name: patch.name ?? current.name,
    quantity: patch.quantity ?? current.quantity,
    dateType: patch.dateType ?? current.dateType,
    dateSource: patch.dateSource ?? current.dateSource,
  };
  const unit = patch.unit === undefined ? current.unit : patch.unit;
  const price = patch.price === undefined ? current.price : patch.price;
  const expiryDate = patch.expiryDate === undefined ? current.expiryDate : patch.expiryDate;
  if (unit != null) merged.unit = unit;
  if (price != null) merged.price = price;
  if (expiryDate != null) merged.expiryDate = expiryDate;
  if (current.receiptId) merged.receiptId = current.receiptId;

  const updated = await repo.updateItem(householdId, id, merged);
  if (!updated) throw new HttpError(404, 'not_found', 'Item not found');
  return json(200, { item: updated });
};

export const removeItem: RouteFn = async ({ req, repo, householdId }) => {
  const id = itemId(req);
  const body = parse(removeBody, req.body);
  const current = await repo.getItem(householdId, id, true);
  if (!current) throw new HttpError(404, 'not_found', 'Item not found');
  if (current.removed) throw new HttpError(409, 'item_removed', 'Item was already consumed or discarded');
  const removed = await repo.removeItem(householdId, id, body.how, body.reason);
  if (!removed) throw new HttpError(404, 'not_found', 'Item not found');
  return json(200, { item: removed });
};

export const getSettings: RouteFn = async ({ repo, householdId }) =>
  json(200, { notifications: await repo.getNotifications(householdId) });

export const putSettings: RouteFn = async ({ req, repo, householdId }) => {
  const body = parse(settingsBody, req.body);
  return json(200, { notifications: await repo.setNotifications(householdId, body.notifications) });
};
