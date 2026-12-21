-- Add these Supabase Vault secrets before running this file:
--   vyrobet_supabase_url
--   vyrobet_sportsbook_settlement_secret
-- The second value must match SPORTSBOOK_SETTLEMENT_CRON_SECRET set for the Edge Function.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if (
    select count(*)
    from vault.decrypted_secrets
    where name in (
      'vyrobet_supabase_url',
      'vyrobet_sportsbook_settlement_secret'
    )
      and decrypted_secret <> ''
  ) <> 2 then
    raise exception 'Add both required VyroBet secrets to Supabase Vault before scheduling settlement';
  end if;
end;
$$;

select cron.unschedule(jobid)
from cron.job
where jobname = 'vyrobet-sportsbook-settlement';

select cron.schedule(
  'vyrobet-sportsbook-settlement',
  '*/5 * * * *',
  $job$
    select net.http_post(
      url := rtrim((
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'vyrobet_supabase_url'
      ), '/') || '/functions/v1/settle-sportsbook-bets',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'vyrobet_sportsbook_settlement_secret'
        )
      ),
      body := jsonb_build_object('triggered_at', now())
    );
  $job$
);
