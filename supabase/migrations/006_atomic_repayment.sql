-- Record a repayment and its customer balance in one transaction.
create or replace function public.record_customer_repayment(p_store_id text, p_txn jsonb, p_client_ref text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_existing jsonb;
  v_customer uuid;
  v_amount numeric;
  v_outstanding numeric;
  v_id uuid;
begin
  if p_client_ref is null or length(p_client_ref) = 0 then raise exception 'Client reference is required'; end if;
  select result into v_existing from client_refs where ref = p_client_ref and store_id = p_store_id and kind = 'customer_repayment';
  if found then return v_existing->>'id'; end if;
  v_customer := nullif(p_txn->>'customer_id', '')::uuid;
  v_amount := (p_txn->>'grand_total')::numeric;
  if v_customer is null or v_amount is null or v_amount <= 0 or v_amount <> round(v_amount, 2) then
    raise exception 'Enter a valid repayment and customer';
  end if;
  select total_outstanding into v_outstanding from customers where id = v_customer and store_id = p_store_id for update;
  if not found then raise exception 'Customer not found'; end if;
  if v_amount > v_outstanding then raise exception 'Payment exceeds the outstanding balance'; end if;
  update customers set total_outstanding = total_outstanding - v_amount where id = v_customer and store_id = p_store_id;
  insert into transactions (store_id, bill_no, items, subtotal, total_gst, grand_total, payment_type,
    customer_id, customer_name, cashier_id, cashier_name, "timestamp", is_return)
  values (p_store_id, p_txn->>'bill_no', coalesce(p_txn->'items', '[]'::jsonb), v_amount, 0, v_amount,
    p_txn->>'payment_type', v_customer, p_txn->>'customer_name', 'repayment', p_txn->>'cashier_name',
    coalesce((p_txn->>'timestamp')::timestamptz, now()), false) returning id into v_id;
  insert into client_refs (ref, store_id, kind, result)
    values (p_client_ref, p_store_id, 'customer_repayment', jsonb_build_object('id', v_id));
  return v_id::text;
end $$;

grant execute on function public.record_customer_repayment(text, jsonb, text) to anon, authenticated;
