begin;

insert into public.transactions
  (store_id, bill_no, items, subtotal, total_gst, grand_total, payment_type, payment_split, "timestamp")
values
  ('audit-sales-summary', 'TEST-1', '[]', 125.4, 5.97, 125, 'SPLIT', '{"cash":75,"udhaar":50}', '2026-10-01T13:45:00Z'),
  ('audit-sales-summary', 'PAY_TEST-2', '[]', 20, 0, 20, 'CASH', null, '2026-10-01T13:45:00Z'),
  ('audit-sales-summary', 'TEST-3', '[{"productId":"PAYMENT"}]', 30, 0, 30, 'CASH', null, '2026-10-01T13:45:00Z');

do $$
declare summary jsonb := public.get_daily_sales_summary('2026-10-01', 'audit-sales-summary');
begin
  if (summary->>'total_transactions')::int <> 1 or (summary->>'total_revenue')::numeric <> 125
    or (summary->>'cash_sales')::numeric <> 75 or (summary->>'udhaar_sales')::numeric <> 50 then
    raise exception 'Incorrect sale totals %', summary;
  end if;
end $$;

rollback;
