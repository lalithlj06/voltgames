create extension if not exists pg_cron;
select cron.schedule('volt-expire-rooms','17 * * * *',
  $$delete from volt_private.rooms where expires_at <= now()$$);
