-- Run this after 202610240001_private_accounts.sql, including on existing projects.
begin;
alter table public.account_state drop constraint account_state_data_check;
alter table public.account_state add constraint account_state_data_check check (
  jsonb_typeof(data->'events') = 'array' and jsonb_typeof(data->'tasks') = 'array'
  and jsonb_typeof(data->'history') = 'array'
  and data->>'theme' in ('Grass','Spiketail','Fire','Earth','Forest','Air','Metal','Ice','Water','Thunder')
);
update public.account_state
set data=jsonb_set(data,'{theme}','"Spiketail"'::jsonb), revision=revision+1
where data->>'theme'='Grass';
alter table public.account_state alter column data set default
  '{"events":[],"tasks":[],"history":[],"theme":"Spiketail"}'::jsonb;
commit;
