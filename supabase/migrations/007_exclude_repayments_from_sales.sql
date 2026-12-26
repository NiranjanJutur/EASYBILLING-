create or replace function public.get_daily_sales_summary(p_date date, p_store_id text)
returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'total_transactions', count(*),
    'total_revenue',      coalesce(sum(grand_total), 0),
    'total_gst',          coalesce(sum(total_gst), 0),
    'cash_sales',   coalesce(sum(case when payment_type = 'CASH'   then grand_total
                                      when payment_type = 'SPLIT'  then coalesce((payment_split->>'cash')::numeric, 0)   else 0 end), 0),
    'upi_sales',    coalesce(sum(case when payment_type = 'UPI'    then grand_total
                                      when payment_type = 'SPLIT'  then coalesce((payment_split->>'upi')::numeric, 0)    else 0 end), 0),
    'card_sales',   coalesce(sum(case when payment_type = 'CARD'   then grand_total
                                      when payment_type = 'SPLIT'  then coalesce((payment_split->>'card')::numeric, 0)   else 0 end), 0),
    'udhaar_sales', coalesce(sum(case when payment_type = 'UDHAAR' then grand_total
                                      when payment_type = 'SPLIT'  then coalesce((payment_split->>'udhaar')::numeric, 0) else 0 end), 0),
    'e_invoice_count', count(*) filter (where irn is not null),
    'permit_count',    count(*) filter (where eway_bill_no is not null)
  )
  from transactions
  where store_id = p_store_id
    and not coalesce(is_return, false)
    and left(coalesce(bill_no, ''), 4) <> 'PAY_'
    and not coalesce(items @> '[{"productId":"PAYMENT"}]'::jsonb, false)
    and ("timestamp"::timestamptz at time zone 'Asia/Kolkata')::date = p_date;
$$;
