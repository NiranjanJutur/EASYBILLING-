-- Run only against an isolated test database containing migrations 001, 002 and 005.
begin;
insert into products (id, store_id, name, price, gst_percent, current_stock, unit)
values ('00000000-0000-0000-0000-000000000001', 'test', 'Rice', 100, 5, 10, 'kg'),
       ('00000000-0000-0000-0000-000000000002', 'test', 'Soap', 100, 18, 10, 'pcs');
insert into customers (id, store_id, name, gst_number)
values ('00000000-0000-0000-0000-000000000003', 'test', 'Test customer', '07TESTGST');

do $$
declare r jsonb; again jsonb; t numeric;
begin
  r := create_sale_mrp('test', '[{"productId":"00000000-0000-0000-0000-000000000001","name":"Rice","qty":1.25,"unit":"kg","price":100,"gst":5}]', 'CASH');
  if (r->>'grandTotal')::numeric <> 125 then raise exception 'Fractional MRP total failed: %', r; end if;
  if abs((r->>'totalGST')::numeric - (125 - 125 / 1.05)) > 0.0001 then raise exception 'Included GST failed: %', r; end if;

  r := create_sale_mrp('test', '[{"productId":"00000000-0000-0000-0000-000000000001","name":"Rice","qty":1,"unit":"kg","price":100,"gst":5},{"productId":"00000000-0000-0000-0000-000000000002","name":"Soap","qty":1,"unit":"pcs","price":100,"gst":18}]', 'SPLIT', '{"cash":100,"upi":0,"card":0,"udhaar":90}', '00000000-0000-0000-0000-000000000003', 10, '', 'test', 'in_store', null, 'test-mrp-ref');
  if (r->>'grandTotal')::numeric <> 190 or (r->>'udhaarAdded')::numeric <> 90 then raise exception 'Discount/split failed: %', r; end if;
  t := (95 - 95 / 1.05) + (95 - 95 / 1.18);
  if abs((r->>'totalGST')::numeric - t) > 0.0001 then raise exception 'Mixed GST failed: %', r; end if;
  if (select discount_amount from transactions where id = (r->>'id')::uuid) <> 10 then raise exception 'Discount was not saved'; end if;
  if (select customer_gst_number from transactions where id = (r->>'id')::uuid) <> '07TESTGST' then raise exception 'Customer GSTIN was not saved'; end if;
  again := create_sale_mrp('test', '[{"productId":"00000000-0000-0000-0000-000000000001","name":"Rice","qty":1,"unit":"kg","price":100,"gst":5}]', 'CASH', null, null, 0, '', 'test', 'in_store', null, 'test-mrp-ref');
  if again->>'id' <> r->>'id' then raise exception 'Idempotent sync failed'; end if;
  if (select total_outstanding from customers where id = '00000000-0000-0000-0000-000000000003') <> 90 then raise exception 'Split udhaar was not saved'; end if;

  r := create_sale_mrp('test', '[{"productId":"00000000-0000-0000-0000-000000000001","name":"Rice","qty":1.25,"unit":"kg","price":99,"gst":5}]', 'CASH');
  if (r->>'grandTotal')::numeric <> 124 then raise exception 'Final rounding failed: %', r; end if;
  r := create_sale_mrp('test', '[{"productId":"00000000-0000-0000-0000-000000000001","name":"Rice","qty":1.005,"unit":"kg","price":100,"gst":5}]', 'CASH');
  if (r->>'grandTotal')::numeric <> 101 then raise exception 'Half-rupee rounding failed: %', r; end if;
  begin
    perform create_sale_mrp('test', '[{"productId":"00000000-0000-0000-0000-000000000001","name":"Rice","qty":0,"unit":"kg","price":100,"gst":5}]', 'CASH');
    raise exception 'Zero quantity unexpectedly accepted';
  exception when raise_exception then
    if sqlerrm = 'Zero quantity unexpectedly accepted' then raise; end if;
  end;
  begin
    perform create_sale_mrp('test', '[{"productId":"00000000-0000-0000-0000-000000000001","name":"Rice","qty":-1,"unit":"kg","price":100,"gst":5}]', 'CASH');
    raise exception 'Negative quantity unexpectedly accepted';
  exception when raise_exception then
    if sqlerrm = 'Negative quantity unexpectedly accepted' then raise; end if;
  end;
  begin
    perform create_sale_mrp('test', '[{"productId":"00000000-0000-0000-0000-000000000001","name":"Rice","qty":1.25,"unit":"kg","price":100,"gst":5}]', 'SPLIT', '{"cash":75,"upi":0,"card":0,"udhaar":49}', '00000000-0000-0000-0000-000000000003');
    raise exception 'Mismatched split unexpectedly accepted';
  exception when raise_exception then
    if sqlerrm = 'Mismatched split unexpectedly accepted' then raise; end if;
  end;
end $$;
rollback;
