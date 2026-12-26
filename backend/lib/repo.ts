import type { Tx } from './db.js';
import { itemToColumns, rowToItem, type EditableItem, type ItemDto, type ItemRow } from './mapping.js';

/**
 * All SQL lives here. Every query runs inside Db.withUser(), so row-level security decides what
 * the caller may see or change; the household_id filters below are for correctness, not for security.
 */
export interface Repo {
  ensureHousehold(userId: string): Promise<string>;
  listItems(householdId: string): Promise<ItemDto[]>;
  createItems(householdId: string, userId: string, items: EditableItem[]): Promise<ItemDto[]>;
  getItem(householdId: string, id: string, lock?: boolean): Promise<ItemDto | null>;
  updateItem(householdId: string, id: string, item: EditableItem): Promise<ItemDto | null>;
  removeItem(
    householdId: string,
    id: string,
    how: 'consumed' | 'discarded',
    reason: string | undefined,
  ): Promise<ItemDto | null>;
  getNotifications(householdId: string): Promise<boolean>;
  setNotifications(householdId: string, enabled: boolean): Promise<boolean>;
}

const ITEM_COLUMNS = `
  f.id, f.name, f.quantity, f.unit, f.price,
  to_char(f.expires_on, 'YYYY-MM-DD') as expires_on,
  f.expiry_kind, f.expiry_source, f.status, f.waste_note,
  to_char(f.created_at at time zone 'UTC', 'YYYY-MM-DD') as added_on,
  to_char(f.resolved_at at time zone 'UTC', 'YYYY-MM-DD') as resolved_on,
  f.receipt_id`;

export function makeRepo(tx: Tx): Repo {
  return {
    async ensureHousehold(userId) {
      // Serialise first-time setup per user so two parallel first requests cannot create two households.
      await tx.query('select pg_advisory_xact_lock(hashtext($1))', [userId]);
      const existing = await tx.query<{ household_id: string }>(
        `select household_id from household_members
          where user_id = app_user_id() order by joined_at, household_id limit 1`,
      );
      if (existing.rows[0]) return existing.rows[0].household_id;
      const created = await tx.query<{ id: string }>("select create_household('My household') as id");
      return created.rows[0]!.id;
    },

    async listItems(householdId) {
      const { rows } = await tx.query<ItemRow>(
        `select ${ITEM_COLUMNS} from food_items f
          where f.household_id = $1 order by f.created_at desc, f.id limit 2000`,
        [householdId],
      );
      return rows.map(rowToItem);
    },

    async createItems(householdId, userId, items) {
      const out: ItemDto[] = [];
      for (const item of items) {
        const c = itemToColumns(item);
        const { rows } = await tx.query<ItemRow>(
          `with ins as (
             insert into food_items
               (household_id, added_by, name, quantity, unit, price, expires_on, expiry_kind, expiry_source, receipt_id)
             values ($1, $2, $3, $4, $5, $6, $7::date, $8::expiry_kind, $9::expiry_source, $10)
             returning *)
           select ${ITEM_COLUMNS} from ins f`,
          [householdId, userId, c.name, c.quantity, c.unit, c.price, c.expires_on, c.expiry_kind, c.expiry_source, c.receipt_id],
        );
        out.push(rowToItem(rows[0]!));
      }
      return out;
    },

    async getItem(householdId, id, lock = false) {
      const { rows } = await tx.query<ItemRow>(
        `select ${ITEM_COLUMNS} from food_items f where f.household_id = $1 and f.id = $2 ${lock ? 'for update of f' : ''}`,
        [householdId, id],
      );
      return rows[0] ? rowToItem(rows[0]) : null;
    },

    async updateItem(householdId, id, item) {
      const c = itemToColumns(item);
      const { rows } = await tx.query<ItemRow>(
        `with upd as (
           update food_items f set
             name = $3, quantity = $4, unit = $5, price = $6,
             expires_on = $7::date, expiry_kind = $8::expiry_kind, expiry_source = $9::expiry_source, receipt_id = $10
           where f.household_id = $1 and f.id = $2 and f.status = 'active'
           returning f.*)
         select ${ITEM_COLUMNS} from upd f`,
        [householdId, id, c.name, c.quantity, c.unit, c.price, c.expires_on, c.expiry_kind, c.expiry_source, c.receipt_id],
      );
      return rows[0] ? rowToItem(rows[0]) : null;
    },

    async removeItem(householdId, id, how, reason) {
      const wasted = how === 'discarded';
      const { rows } = await tx.query<ItemRow>(
        `with upd as (
           update food_items f set
             status = $3::food_status,
             resolved_at = now(),
             waste_note = $5,
             waste_reason_id = case when $6::boolean then coalesce(
               (select w.id from waste_reasons w
                 where (w.household_id is null or w.household_id = $1) and lower(w.label) = lower($4::text)
                 order by w.household_id nulls last limit 1),
               (select w.id from waste_reasons w where w.household_id is null and w.label = 'Not specified')
             ) else null end
           where f.household_id = $1 and f.id = $2 and f.status = 'active'
           returning f.*)
         select ${ITEM_COLUMNS} from upd f`,
        [householdId, id, wasted ? 'wasted' : 'used', reason ?? null, reason ?? null, wasted],
      );
      return rows[0] ? rowToItem(rows[0]) : null;
    },

    async getNotifications(householdId) {
      const { rows } = await tx.query<{ channel_push: boolean }>(
        'select channel_push from notification_preferences where user_id = app_user_id() and household_id = $1',
        [householdId],
      );
      return rows[0]?.channel_push ?? true;
    },

    async setNotifications(householdId, enabled) {
      const { rows } = await tx.query<{ channel_push: boolean }>(
        `insert into notification_preferences (user_id, household_id, channel_push)
         values (app_user_id(), $1, $2)
         on conflict (user_id, household_id) do update set channel_push = excluded.channel_push, updated_at = now()
         returning channel_push`,
        [householdId, enabled],
      );
      return rows[0]!.channel_push;
    },
  };
}
