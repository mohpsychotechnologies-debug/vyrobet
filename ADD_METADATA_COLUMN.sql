-- Add metadata column to bets table for jackpot tracking

-- Add metadata column if it doesn't exist
ALTER TABLE bets 
ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

-- Create index for faster queries on metadata
CREATE INDEX IF NOT EXISTS idx_bets_metadata ON bets USING GIN (metadata);

-- Add comment
COMMENT ON COLUMN bets.metadata IS 'Additional bet metadata including jackpot_type, round_id, correct_predictions';

