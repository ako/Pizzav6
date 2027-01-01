-- Adds 10,000 completed orders of guests, spread over the last 30 days, each a copy of a completed order of the seed
-- with its lines, payment, status changes and log. Only for a database that may be thrown away.
-- The ids start a billion after those of the app, so they never meet.
begin;
create temp table copy as
  select n, o.id as old_id, (o.id / 281474976710656) * 281474976710656 + 1000000000 + n as new_id, now() at time zone 'utc' - (n * interval '259 seconds') - o.completedat as shift
  from generate_series(1, 10000) n
  join (select id, completedat, row_number() over (order by ordernumber) as r, count(*) over () as total from ordering$order where status in ('DELIVERED', 'PICKED_UP') and ordernumber < 1047) o on o.r = 1 + n % o.total;
create index on copy (old_id);

create function pg_temp.copy_rows(source text, parent text, changes jsonb, shifted text[]) returns void language plpgsql as $$
declare list text;
begin
  select string_agg(case
      when column_name = 'id' and parent is null then 'c.new_id'
      when column_name = 'id' then '(t.id / 281474976710656) * 281474976710656 + 1000000000 + row_number() over ()'
      when column_name = parent then 'c.new_id'
      when column_name = any (shifted) then format('t.%I + c.shift', column_name)
      when changes ? column_name then changes ->> column_name
      else format('t.%I', column_name) end, ', ' order by ordinal_position)
    into list from information_schema.columns where table_name = source and table_schema = 'public';
  execute format('insert into %1$I select %2$s from %1$I t join copy c on c.old_id = t.%3$I', source, list, coalesce(parent, 'id'));
end $$;

select pg_temp.copy_rows('ordering$order', null,
  '{"ordernumber": "c.n + 100000", "source": "''GUEST''", "trackingtoken": "md5(c.n::text || random()::text)", "checkoutkey": "null", "ordering$order_cart": "null", "ordering$order_courier": "null", "ordering$order_oven": "null"}',
  array['placedat', 'paidat', 'queuedat', 'bakingstartedat', 'qastartedat', 'readyat', 'dispatchedat', 'completedat', 'statuschangedat', 'timeranchorat']);
select pg_temp.copy_rows('ordering$orderline', 'ordering$orderline_order', '{}', '{}');
select pg_temp.copy_rows('ordering$paymentattempt', 'ordering$paymentattempt_order', '{}', array['startedat', 'finishedat', 'refundedat']);
select pg_temp.copy_rows('ordering$orderstatuschange', 'ordering$orderstatuschange_order', '{}', array['changedat']);
select pg_temp.copy_rows('ordering$orderlogentry', 'ordering$orderlogentry_order', '{}', array['loggedat']);
commit;
analyze;
select (select count(*) from ordering$order) as orders, (select count(*) from ordering$orderline) as lines, (select count(*) from ordering$orderlogentry) as log_lines;
