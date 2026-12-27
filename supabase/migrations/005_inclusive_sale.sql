-- GST-inclusive sale calculation. Keep create_sale for legacy queued transactions.
-- Preserve intermediate precision; money shown to customers is still formatted to paise.
alter table public.transactions alter column subtotal type numeric;
alter table public.transactions alter column total_gst type numeric;
alter table public.transactions add column if not exists customer_gst_number text;

create or replace function public.create_sale_mrp(
  p_store_id         text,
  p_items            jsonb,
  p_payment_type     text,
  p_payment_split    jsonb   default null,
  p_customer_id      uuid    default null,
  p_discount         numeric default 0,
  p_cashier_id       text    default '',
  p_cashier_name     text    default null,
  p_order_type       text    default 'in_store',
  p_delivery_address text    default null,
  p_client_ref       text    default null
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_done      jsonb;
  v_result    jsonb;
  v_item      jsonb;
  v_items     jsonb := '[]'::jsonb;
  v_short     jsonb := '[]'::jsonb;
  v_qty       numeric;
  v_price     numeric;
  v_gst       numeric;
  v_line      numeric;
  v_gst_amt   numeric;
  v_sub       numeric := 0;
  v_gross     numeric := 0;
  v_factor    numeric := 1;
  v_gst_total numeric := 0;
  v_discount  numeric := round(greatest(coalesce(p_discount, 0), 0), 2);
  v_grand     numeric;
  v_split_sum numeric;
  v_udhaar    numeric := 0;
  v_cust_name text;
  v_cust_gst text;
  v_prod_id   uuid;
  v_prod_name text;
  v_prod_unit text;
  v_stock     numeric;
  v_bill      text;
  v_id        uuid;
  v_ts        timestamptz := now();
begin
  -- Already saved by an earlier attempt? Return that bill instead of a duplicate.
  if p_client_ref is not null then
    select result into v_done from client_refs where ref = p_client_ref;
    if found then return v_done; end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'The bill has no items';
  end if;
  if p_payment_type not in ('CASH', 'UPI', 'CARD', 'UDHAAR', 'SPLIT') then
    raise exception 'Unknown payment type: %', p_payment_type;
  end if;

  if p_customer_id is not null then
    select name, gst_number into v_cust_name, v_cust_gst from customers where id = p_customer_id and store_id = p_store_id;
    if not found then
      raise exception 'Customer not found in this store';
    end if;
  end if;

  select coalesce(sum((item->>'price')::numeric * (item->>'qty')::numeric), 0)
    into v_gross from jsonb_array_elements(p_items) as item;
  if v_discount > v_gross then raise exception 'Discount is more than the bill total'; end if;
  if v_gross > 0 then v_factor := (v_gross - v_discount) / v_gross; end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty   := (v_item->>'qty')::numeric;
    v_price := (v_item->>'price')::numeric;
    v_gst   := coalesce((v_item->>'gst')::numeric, 0);

    if v_qty is null or v_qty <= 0 then
      raise exception 'Quantity must be more than 0 for %', coalesce(v_item->>'name', 'an item');
    end if;
    if v_qty <> round(v_qty, 3) then
      raise exception 'Quantity supports up to 3 decimal places';
    end if;
    if v_price is null or v_price < 0 then
      raise exception 'Price cannot be negative for %', coalesce(v_item->>'name', 'an item');
    end if;
    if v_gst not in (0, 3, 5, 12, 18, 28) then
      raise exception 'Invalid GST rate % for %', v_gst, coalesce(v_item->>'name', 'an item');
    end if;

    select id, name, unit, current_stock
      into v_prod_id, v_prod_name, v_prod_unit, v_stock
    from products
    where id = (v_item->>'productId')::uuid and store_id = p_store_id
    for update;

    if not found then
      raise exception '% is not in this store''s items', coalesce(v_item->>'name', 'An item');
    end if;

    if v_stock < v_qty then
      v_short := v_short || jsonb_build_object('name', v_prod_name, 'had', v_stock, 'sold', v_qty);
    end if;
    update products set current_stock = greatest(0, current_stock - v_qty) where id = v_prod_id;

    v_line    := v_price * v_qty * v_factor;
    v_gst_amt := v_line - (v_line / (1 + v_gst / 100));
    v_sub       := v_sub + v_price * v_qty;
    v_gst_total := v_gst_total + v_gst_amt;

    v_items := v_items || jsonb_build_object(
      'productId', v_prod_id,
      'name',      v_prod_name,
      'qty',       v_qty,
      'unit',      coalesce(nullif(v_item->>'unit', ''), v_prod_unit),
      'price',     v_price,
      'gst',       v_gst,
      'gstAmount', v_gst_amt,
      'total',     v_line
    );
  end loop;

  v_grand := round(v_sub - v_discount, 0);

  if p_payment_type = 'UDHAAR' then
    v_udhaar := v_grand;
  elsif p_payment_type = 'SPLIT' then
    if p_payment_split is null then
      raise exception 'Split payment amounts are missing';
    end if;
    v_split_sum := coalesce((p_payment_split->>'cash')::numeric, 0)
                 + coalesce((p_payment_split->>'upi')::numeric, 0)
                 + coalesce((p_payment_split->>'card')::numeric, 0)
                 + coalesce((p_payment_split->>'udhaar')::numeric, 0);
    if least(coalesce((p_payment_split->>'cash')::numeric, 0), coalesce((p_payment_split->>'upi')::numeric, 0), coalesce((p_payment_split->>'card')::numeric, 0), coalesce((p_payment_split->>'udhaar')::numeric, 0)) < 0 then
      raise exception 'Payment amounts must be non-negative';
    end if;
    if abs(round(v_split_sum, 2) - v_grand) > 0.001 then
      raise exception 'Split amounts (Rs %) must add up to the bill total (Rs %)', v_split_sum, v_grand;
    end if;
    v_udhaar := coalesce((p_payment_split->>'udhaar')::numeric, 0);
  end if;

  if v_udhaar > 0 and p_customer_id is null then
    raise exception 'Choose a customer to give Udhaar';
  end if;

  if p_customer_id is not null then
    update customers
    set total_outstanding   = total_outstanding + v_udhaar,
        first_purchase_date = coalesce(first_purchase_date, (v_ts at time zone 'Asia/Kolkata')::date)
    where id = p_customer_id;
  end if;

  v_bill := next_doc_number(p_store_id, 'BILL');

  insert into transactions (
    store_id, bill_no, items, subtotal, total_gst, discount_amount, grand_total,
    payment_type, payment_split, customer_id, customer_name, customer_gst_number, cashier_id, cashier_name,
    order_type, delivery_address, "timestamp", is_return
  ) values (
    p_store_id, v_bill, v_items, v_sub, v_gst_total, v_discount, v_grand,
    p_payment_type, case when p_payment_type = 'SPLIT' then p_payment_split else null end,
    p_customer_id, v_cust_name, v_cust_gst, coalesce(p_cashier_id, ''), p_cashier_name,
    coalesce(p_order_type, 'in_store'), p_delivery_address, v_ts, false
  )
  returning id into v_id;

  v_result := jsonb_build_object(
    'id',            v_id,
    'billNo',        v_bill,
    'items',         v_items,
    'subtotal',      v_sub,
    'totalGST',      v_gst_total,
    'discount',      v_discount,
    'grandTotal',    v_grand,
    'udhaarAdded',   v_udhaar,
    'customerName',  v_cust_name,
    'customerGstNumber', v_cust_gst,
    'stockWarnings', v_short,
    'timestamp',     v_ts
  );

  if p_client_ref is not null then
    insert into client_refs (ref, store_id, kind, result) values (p_client_ref, p_store_id, 'sale', v_result);
  end if;
  return v_result;
end $$;


grant execute on function public.create_sale_mrp(text, jsonb, text, jsonb, uuid, numeric, text, text, text, text, text) to anon, authenticated;
