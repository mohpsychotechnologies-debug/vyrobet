-- Weekly leaderboard table
CREATE TABLE IF NOT EXISTS public.leaderboard_weeks (
  id BIGSERIAL PRIMARY KEY,
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'calculating', 'settled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ,
  UNIQUE(week_start)
);

-- Leaderboard entries tracking bet counts per user per week
CREATE TABLE IF NOT EXISTS public.leaderboard_entries (
  id BIGSERIAL PRIMARY KEY,
  week_id BIGINT NOT NULL REFERENCES public.leaderboard_weeks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bet_count INTEGER NOT NULL DEFAULT 0,
  last_bet_at TIMESTAMPTZ,
  prize_amount NUMERIC(12,2) DEFAULT 0,
  prize_paid BOOLEAN DEFAULT FALSE,
  rank INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(week_id, user_id)
);

-- Leaderboard prize distribution (top 10)
CREATE TABLE IF NOT EXISTS public.leaderboard_prizes (
  rank INTEGER PRIMARY KEY CHECK (rank >= 1 AND rank <= 10),
  prize_amount NUMERIC(12,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insert default prize distribution (total KSh 10,000)
INSERT INTO public.leaderboard_prizes (rank, prize_amount) VALUES
  (1, 2500.00),  -- 1st place: KSh 2,500
  (2, 1800.00),  -- 2nd place: KSh 1,800
  (3, 1200.00),  -- 3rd place: KSh 1,200
  (4, 1000.00),  -- 4th place: KSh 1,000
  (5, 800.00),   -- 5th place: KSh 800
  (6, 700.00),   -- 6th place: KSh 700
  (7, 600.00),   -- 7th place: KSh 600
  (8, 500.00),   -- 8th place: KSh 500
  (9, 450.00),   -- 9th place: KSh 450
  (10, 450.00)   -- 10th place: KSh 450
ON CONFLICT (rank) DO NOTHING;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_leaderboard_weeks_status ON public.leaderboard_weeks(status);
CREATE INDEX IF NOT EXISTS idx_leaderboard_entries_week_rank ON public.leaderboard_entries(week_id, rank);
CREATE INDEX IF NOT EXISTS idx_leaderboard_entries_user ON public.leaderboard_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_leaderboard_entries_bet_count ON public.leaderboard_entries(week_id, bet_count DESC);

-- Function to get current active week
CREATE OR REPLACE FUNCTION get_current_leaderboard_week()
RETURNS TABLE(id BIGINT, week_start DATE, week_end DATE, status TEXT) AS $$
BEGIN
  RETURN QUERY
  SELECT lw.id, lw.week_start, lw.week_end, lw.status
  FROM public.leaderboard_weeks lw
  WHERE lw.status = 'active'
    AND CURRENT_DATE >= lw.week_start
    AND CURRENT_DATE <= lw.week_end
  ORDER BY lw.week_start DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON TABLE public.leaderboard_weeks IS 'Weekly leaderboard periods';
COMMENT ON TABLE public.leaderboard_entries IS 'User bet counts and rankings per week';
COMMENT ON TABLE public.leaderboard_prizes IS 'Prize distribution for top 10 weekly winners';
