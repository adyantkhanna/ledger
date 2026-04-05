-- ============================================================
-- Finance Tracker — Supabase Schema
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor)
-- ============================================================

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ============================================================
-- PLAID ITEMS (connected institutions)
-- ============================================================
create table public.plaid_items (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  access_token text not null,         -- Plaid access token (treat as secret)
  item_id text not null unique,       -- Plaid item ID
  institution_name text,
  institution_id text,
  cursor text,                        -- Plaid sync cursor for incremental updates
  last_synced_at timestamptz,
  created_at timestamptz default now() not null
);

-- ============================================================
-- ACCOUNTS (bank accounts / credit cards within an item)
-- ============================================================
create table public.accounts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plaid_item_id uuid not null references public.plaid_items(id) on delete cascade,
  plaid_account_id text not null unique,
  name text not null,
  official_name text,
  type text,          -- depository, credit, investment, etc.
  subtype text,       -- checking, savings, credit card, etc.
  mask text,          -- last 4 digits
  is_active boolean default true not null,
  created_at timestamptz default now() not null
);

-- ============================================================
-- CATEGORIES (default + user-custom)
-- ============================================================
create table public.categories (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  icon text default '💰',
  color text default '#8b5cf6',
  is_default boolean default false not null,
  created_at timestamptz default now() not null,
  unique(user_id, name)
);

-- ============================================================
-- TRANSACTIONS
-- ============================================================
create table public.transactions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.accounts(id) on delete set null,
  plaid_transaction_id text unique,   -- null for manually added
  date date not null,
  amount numeric(12,2) not null,      -- positive = debit/expense, negative = credit/income
  merchant_name text,
  description text,                   -- Plaid raw name or user note
  plaid_category text,                -- Plaid's category string
  category_id uuid references public.categories(id) on delete set null,
  -- Group pay / reimbursement
  is_group_pay boolean default false not null,
  expected_reimbursement numeric(12,2),
  reimbursed_amount numeric(12,2) default 0,
  linked_reimbursement_id uuid references public.transactions(id) on delete set null,
  -- Meta
  notes text,
  pending boolean default false not null,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null
);

-- Index for fast date-range queries
create index transactions_user_date_idx on public.transactions(user_id, date desc);
create index transactions_category_idx on public.transactions(user_id, category_id);

-- ============================================================
-- MERCHANT CATEGORY OVERRIDES
-- Remembers: when user sees merchant X, use category Y
-- ============================================================
create table public.merchant_category_rules (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  merchant_name text not null,
  category_id uuid not null references public.categories(id) on delete cascade,
  created_at timestamptz default now() not null,
  unique(user_id, merchant_name)
);

-- ============================================================
-- BUDGETS
-- ============================================================
create table public.budgets (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade, -- null = overall budget
  monthly_limit numeric(12,2) not null,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  unique(user_id, category_id)
);

-- ============================================================
-- MONTHLY SUMMARIES (pre-computed, invalidated on sync)
-- ============================================================
create table public.monthly_summaries (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  year int not null,
  month int not null,         -- 1–12
  total_gross numeric(12,2) default 0,  -- sum of all expenses
  total_net numeric(12,2) default 0,    -- gross - reimbursements
  total_income numeric(12,2) default 0, -- sum of credits
  category_breakdown jsonb default '{}', -- {category_id: amount, ...}
  daily_breakdown jsonb default '{}',    -- {"1": amount, "2": amount, ...}
  updated_at timestamptz default now() not null,
  unique(user_id, year, month)
);

-- ============================================================
-- PUSH SUBSCRIPTIONS (Web Push)
-- ============================================================
create table public.push_subscriptions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz default now() not null,
  unique(user_id, endpoint)
);

-- ============================================================
-- BUDGET ALERTS (track which alerts have fired this month)
-- ============================================================
create table public.budget_alerts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  budget_id uuid not null references public.budgets(id) on delete cascade,
  month text not null,              -- "2026-04"
  threshold_pct int not null,       -- 80 or 100
  fired_at timestamptz default now() not null,
  unique(budget_id, month, threshold_pct)
);

-- ============================================================
-- ROW LEVEL SECURITY
-- Every table is scoped to the authenticated user's ID
-- ============================================================

alter table public.plaid_items enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.merchant_category_rules enable row level security;
alter table public.budgets enable row level security;
alter table public.monthly_summaries enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.budget_alerts enable row level security;

-- plaid_items
create policy "users can manage own plaid_items"
  on public.plaid_items for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- accounts
create policy "users can manage own accounts"
  on public.accounts for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- categories
create policy "users can manage own categories"
  on public.categories for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- transactions
create policy "users can manage own transactions"
  on public.transactions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- merchant_category_rules
create policy "users can manage own merchant rules"
  on public.merchant_category_rules for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- budgets
create policy "users can manage own budgets"
  on public.budgets for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- monthly_summaries
create policy "users can manage own summaries"
  on public.monthly_summaries for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- push_subscriptions
create policy "users can manage own push subscriptions"
  on public.push_subscriptions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- budget_alerts
create policy "users can manage own budget alerts"
  on public.budget_alerts for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================
create or replace function update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger update_transactions_updated_at
  before update on public.transactions
  for each row execute function update_updated_at_column();

create trigger update_budgets_updated_at
  before update on public.budgets
  for each row execute function update_updated_at_column();
