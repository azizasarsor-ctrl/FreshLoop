-- Aligns the schema with the app's model. Applied to Neon `schema-test` only (NOT yet on production).
--
--   expiry_kind          : the app's use_by / best_before distinction
--   remind_on_expiry_day : the app's "and again on the day itself" reminder
--   price, receipt_id    : the app's Item.price and Item.receiptId
--   waste_note           : the app's free-text discard reason
--   'Not specified'      : default waste reason when a discard has no (matching) reason
--   food_items_state     : needs_check / past_use_by derived from dates, so nothing is ever deleted or changed
--                          automatically (the app's rule: items are never deleted automatically)

create type expiry_kind as enum ('use_by', 'best_before');

alter table food_items add column expiry_kind expiry_kind;
alter table food_items add constraint expiry_kind_needs_date check (expiry_kind is null or expires_on is not null);
alter table food_items add column price numeric(10,2) check (price is null or price >= 0);
alter table food_items add column receipt_id text;
alter table food_items add column waste_note text;

alter table notification_preferences add column remind_on_expiry_day boolean not null default true;

insert into waste_reasons (household_id, label)
  select null, 'Not specified'
  where not exists (select 1 from waste_reasons where household_id is null and label = 'Not specified');

create view food_items_state with (security_invoker = true) as
  select f.*,
         (f.status = 'active' and f.expires_on is not null and f.expires_on <= current_date) as needs_check,
         (f.status = 'active' and f.expiry_kind = 'use_by' and f.expires_on < current_date) as past_use_by
  from food_items f;
grant select on food_items_state to app_user;
