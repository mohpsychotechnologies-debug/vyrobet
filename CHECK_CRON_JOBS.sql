-- Check if pg_cron extension is enabled
SELECT * FROM pg_extension WHERE extname = 'pg_cron';

-- Check existing cron jobs
SELECT * FROM cron.job ORDER BY jobid;

-- Check if sportsbook settlement cron exists
SELECT * FROM cron.job WHERE jobname LIKE '%sport%' OR jobname LIKE '%settle%';
