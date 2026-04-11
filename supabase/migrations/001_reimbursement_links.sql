-- ============================================================
-- Reimbursement links
-- ============================================================
-- Automatically keeps `transactions.reimbursed_amount` on a "group pay"
-- parent in sync with the sum of its linked child transactions.
--
-- A child is any transaction whose `linked_reimbursement_id` points at
-- another transaction. Children are typically incoming credits (negative
-- amounts) like Venmo payments. The parent is typically an outgoing charge
-- (positive amount) marked as `is_group_pay`. One parent can have many
-- children (e.g. 8 people venmoing you back for a dinner).
--
-- Run this once in the Supabase SQL editor after schema.sql.
-- ============================================================

create or replace function public.recompute_reimbursed_amount(parent_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.transactions p
  set reimbursed_amount = coalesce((
    select sum(abs(c.amount))
    from public.transactions c
    where c.linked_reimbursement_id = parent_id
  ), 0)
  where p.id = parent_id;
end;
$$;

create or replace function public.trg_linked_reimbursement()
returns trigger
language plpgsql
as $$
begin
  if (tg_op = 'INSERT') then
    if new.linked_reimbursement_id is not null then
      perform public.recompute_reimbursed_amount(new.linked_reimbursement_id);
    end if;
    return new;

  elsif (tg_op = 'UPDATE') then
    -- link target changed: recompute both the old and new parent
    if new.linked_reimbursement_id is distinct from old.linked_reimbursement_id then
      if old.linked_reimbursement_id is not null then
        perform public.recompute_reimbursed_amount(old.linked_reimbursement_id);
      end if;
      if new.linked_reimbursement_id is not null then
        perform public.recompute_reimbursed_amount(new.linked_reimbursement_id);
      end if;
    -- child amount changed while still linked: recompute the parent
    elsif new.amount is distinct from old.amount
          and new.linked_reimbursement_id is not null then
      perform public.recompute_reimbursed_amount(new.linked_reimbursement_id);
    end if;
    return new;

  elsif (tg_op = 'DELETE') then
    if old.linked_reimbursement_id is not null then
      perform public.recompute_reimbursed_amount(old.linked_reimbursement_id);
    end if;
    return old;
  end if;

  return null;
end;
$$;

drop trigger if exists transactions_linked_reimbursement_trg on public.transactions;
create trigger transactions_linked_reimbursement_trg
after insert or update or delete on public.transactions
for each row execute function public.trg_linked_reimbursement();

-- Backfill any existing links (no-op on a clean DB)
update public.transactions p
set reimbursed_amount = coalesce((
  select sum(abs(c.amount))
  from public.transactions c
  where c.linked_reimbursement_id = p.id
), 0)
where exists (
  select 1 from public.transactions c where c.linked_reimbursement_id = p.id
);
