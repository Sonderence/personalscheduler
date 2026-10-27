-- Apply after 202610270001_admin_tiers.sql. Preserves all existing account data.
begin;
create function public.valid_theme_state(p_data jsonb) returns boolean
language sql immutable set search_path='' as $$
  select coalesce(
    jsonb_typeof(p_data->'events')='array'
    and jsonb_typeof(p_data->'tasks')='array'
    and jsonb_typeof(p_data->'history')='array'
    and (not (p_data ? 'customThemes') or
      case when jsonb_typeof(p_data->'customThemes')='array'
      then jsonb_array_length(p_data->'customThemes')<=9 else false end)
    and (not (p_data ? 'preferences') or jsonb_typeof(p_data->'preferences')='object')
    and (p_data->>'theme' in ('Grass','Spiketail','Fire','Earth','Forest','Air','Metal','Ice','Water','Thunder',
      'Fairy','Unicorn','Dragon','Phoenix','Golem','Goblin','Siren','Basilisk','Griffin')
      or (p_data->>'theme' ~ '^custom:[a-zA-Z0-9_-]{1,64}$' and
        case when jsonb_typeof(p_data->'customThemes')='array' then exists(
          select 1 from jsonb_array_elements(p_data->'customThemes') t where t->>'id'=p_data->>'theme'
        ) else false end)),false);
$$;
revoke all on function public.valid_theme_state(jsonb) from public,anon,authenticated;
grant execute on function public.valid_theme_state(jsonb) to service_role;
alter table public.account_state drop constraint account_state_data_check;
alter table public.account_state add constraint account_state_data_check check(public.valid_theme_state(data));
commit;
