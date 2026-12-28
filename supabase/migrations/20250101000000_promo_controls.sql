-- Add promo control settings for leaderboard and referrals
-- Admin can pause/resume promos and update reward amounts

-- Create promo_settings table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.promo_settings (
  id TEXT PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id)
);

-- Insert default settings for leaderboard and referrals
INSERT INTO public.promo_settings (id, enabled, settings) VALUES
  ('leaderboard', TRUE, jsonb_build_object(
    'weekly_pool', 10000,
    'prizes', jsonb_build_array(
      jsonb_build_object('rank', 1, 'amount', 2500),
      jsonb_build_object('rank', 2, 'amount', 1800),
      jsonb_build_object('rank', 3, 'amount', 1200),
      jsonb_build_object('rank', 4, 'amount', 1000),
      jsonb_build_object('rank', 5, 'amount', 800),
      jsonb_build_object('rank', 6, 'amount', 700),
      jsonb_build_object('rank', 7, 'amount', 600),
      jsonb_build_object('rank', 8, 'amount', 500),
      jsonb_build_object('rank', 9, 'amount', 450),
      jsonb_build_object('rank', 10, 'amount', 450)
    )
  )),
  ('referrals', TRUE, jsonb_build_object(
    'per_referral_reward', 10,
    'weekly_pool', 1500,
    'weekly_prizes', jsonb_build_array(
      jsonb_build_object('rank', 1, 'amount', 750),
      jsonb_build_object('rank', 2, 'amount', 450),
      jsonb_build_object('rank', 3, 'amount', 300)
    )
  ))
ON CONFLICT (id) DO NOTHING;

-- Grant permissions to authenticated users
GRANT SELECT ON public.promo_settings TO authenticated;
GRANT UPDATE ON public.promo_settings TO authenticated;

-- Enable RLS
ALTER TABLE public.promo_settings ENABLE ROW LEVEL SECURITY;

-- Allow everyone to read promo settings
DROP POLICY IF EXISTS "Anyone can read promo settings" ON public.promo_settings;
CREATE POLICY "Anyone can read promo settings" ON public.promo_settings
  FOR SELECT USING (TRUE);

-- Only admins can update
DROP POLICY IF EXISTS "Only admins can update promo settings" ON public.promo_settings;
CREATE POLICY "Only admins can update promo settings" ON public.promo_settings
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.account_profiles 
      WHERE user_id = auth.uid() 
      AND is_admin = TRUE
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.account_profiles 
      WHERE user_id = auth.uid() 
      AND is_admin = TRUE
    )
  );

-- Function to check if a promo is enabled
CREATE OR REPLACE FUNCTION public.is_promo_enabled(promo_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
AS $$
  SELECT COALESCE(
    (SELECT enabled FROM public.promo_settings WHERE id = promo_id),
    FALSE
  );
$$;

-- Function to get promo settings
CREATE OR REPLACE FUNCTION public.get_promo_settings(promo_id TEXT)
RETURNS JSONB
LANGUAGE SQL
STABLE
AS $$
  SELECT settings FROM public.promo_settings WHERE id = promo_id;
$$;

COMMENT ON TABLE public.promo_settings IS 'Admin controls for promotional campaigns';
COMMENT ON FUNCTION public.is_promo_enabled IS 'Check if a promo campaign is currently active';
COMMENT ON FUNCTION public.get_promo_settings IS 'Get configuration for a promo campaign';
