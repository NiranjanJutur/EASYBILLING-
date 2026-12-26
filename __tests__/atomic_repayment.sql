-- Run only in an isolated test database after migrations 001, 002 and 006.
begin;
insert into customers (id, store_id, name, total_outstanding)
values ('00000000-0000-0000-0000-000000000004', 'test', 'Test customer', 100);
do $$
declare payload jsonb; first_id text; second_id text;
begin
  payload := '{"bill_no":"PAY_TEST","items":[],"grand_total":40,"payment_type":"CASH","customer_id":"00000000-0000-0000-0000-000000000004","customer_name":"Test customer","cashier_name":"Test"}'::jsonb;
  first_id := record_customer_repayment('test', payload, 'repayment-test-ref');
  second_id := record_customer_repayment('test', payload, 'repayment-test-ref');
  if first_id <> second_id then raise exception 'Retry created another repayment'; end if;
  if (select total_outstanding from customers where id = '00000000-0000-0000-0000-000000000004') <> 60 then raise exception 'Wrong customer balance'; end if;
  if (select count(*) from transactions where id = first_id::uuid) <> 1 then raise exception 'Missing repayment transaction'; end if;
  begin
    perform record_customer_repayment('test', jsonb_set(payload, '{grand_total}', '70'), 'repayment-overpay-ref');
    raise exception 'Overpayment unexpectedly accepted';
  exception when raise_exception then
    if sqlerrm = 'Overpayment unexpectedly accepted' then raise; end if;
  end;
  if (select total_outstanding from customers where id = '00000000-0000-0000-0000-000000000004') <> 60 then raise exception 'Overpayment changed balance'; end if;
end $$;
rollback;
