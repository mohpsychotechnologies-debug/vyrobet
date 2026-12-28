-- Fix promo_settings permissions to allow anonymous reads
-- Users need to see promo values on public pages before logging in

-- Grant SELECT to anon role (unauthenticated users)
GRANT SELECT ON public.promo_settings TO anon;

-- The existing RLS policy already allows everyone to read (USING TRUE)
-- This just ensures anon users have the table-level permission to execute the query

