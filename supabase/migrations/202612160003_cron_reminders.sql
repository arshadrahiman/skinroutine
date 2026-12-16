-- Cron schedule for SkinRoutine Push Notifications
-- Runs every 15 minutes and invokes the send-push-reminders Edge Function.
-- Requires pg_net extension and vault secrets (project_url, service_role_key) configured in Supabase Dashboard.

create extension if not exists pg_net with schema extensions;

-- Replace <PROJECT_REF> and <SERVICE_ROLE_OR_CRON_SECRET> or store in Supabase Vault before enabling:
-- select cron.schedule(
--   'skinroutine-push-dispatch',
--   '*/15 * * * *',
--   $$
--   select net.http_post(
--     url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-push-reminders',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
--     ),
--     body := jsonb_build_object('triggeredAt', now())
--   );
--   $$
-- );
