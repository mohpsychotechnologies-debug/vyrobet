# Weekly Leaderboard Feature

## Overview
A weekly leaderboard competition where users who place the most bets compete for prizes. Top 30 users appear on the leaderboard, and top 10 share KSh 10,000 weekly prize pool.

## Prize Distribution (Total: KSh 10,000)
1. **1st Place**: KSh 2,500
2. **2nd Place**: KSh 1,800
3. **3rd Place**: KSh 1,200
4. **4th Place**: KSh 1,000
5. **5th Place**: KSh 800
6. **6th Place**: KSh 700
7. **7th Place**: KSh 600
8. **8th Place**: KSh 500
9. **9th Place**: KSh 450
10. **10th Place**: KSh 450

## How It Works
- Each **cash bet** (Sportsbook or SRL) placed counts as 1 point
- Stake amount doesn't matter - all bets count equally
- Week runs **Sunday to Saturday**
- Rankings determined by bet count (ties broken by earliest bet time)
- Top 30 users visible on leaderboard
- Top 10 winners receive automatic prize credits
- Virtual and bonus bets do NOT count

## Database Setup

### 1. Run Migration
```bash
supabase migration up
```

This creates:
- `leaderboard_weeks` - Tracks weekly competition periods
- `leaderboard_entries` - User bet counts and rankings per week
- `leaderboard_prizes` - Prize amounts for each rank (1-10)

### 2. Deploy Edge Function
```bash
supabase functions deploy update-leaderboard
```

This function:
- Increments user bet counts when bets are placed
- Settles completed weeks and distributes prizes
- Runs automatically via bet placement and scheduled settlement

## Automatic Settlement

### Weekly Settlement Process
Create a cron job or scheduled task to settle completed weeks:

```bash
# Run every Monday at 00:30 (after week ends Saturday)
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/update-leaderboard \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"action": "settle"}'
```

**Settlement automatically:**
1. Marks week as "calculating"
2. Fetches top 30 entries
3. Assigns ranks based on bet count
4. Credits prizes to top 10 winners' accounts
5. Marks week as "settled"

## Frontend Features

### Navigation
- New "Leaderboard" tab in main navigation (between Jackpots and Promotions)

### Leaderboard Page Features
1. **Weekly Info Card** - Shows current week date range
2. **User Position Card** - Displays logged-in user's rank, bet count, and potential prize (if top 10)
3. **Top 30 Rankings Table**
   - Medal emojis for top 3 (🥇🥈🥉)
   - Rank numbers for 4-30
   - Masked user emails (privacy)
   - Bet count
   - Prize amount (for top 10)
   - Highlights current user's row
4. **How It Works Section** - Rules and explanation

### Mobile Responsive
- Stacked layout on mobile
- Touch-friendly table design
- Collapsible information sections

## User Experience

### For Participants
- Bet counter increments automatically with each cash bet
- Real-time rank updates (refresh page to see latest)
- Clear visibility of prize amounts
- Personal position highlighted

### For Winners
- Prizes credited automatically after week settlement
- Transaction appears as "Leaderboard Week [date] - Rank #X"
- Funds added to available balance

## Monitoring & Management

### Check Current Week Status
```sql
SELECT * FROM leaderboard_weeks WHERE status = 'active';
```

### View Current Top 30
```sql
SELECT 
  le.*,
  p.email,
  RANK() OVER (ORDER BY le.bet_count DESC, le.last_bet_at ASC) as current_rank
FROM leaderboard_entries le
JOIN auth.users u ON le.user_id = u.id
JOIN profiles p ON u.id = p.user_id
WHERE le.week_id = (SELECT id FROM leaderboard_weeks WHERE status = 'active' LIMIT 1)
ORDER BY current_rank
LIMIT 30;
```

### Manually Settle a Week
```sql
-- Mark week for settlement
UPDATE leaderboard_weeks 
SET status = 'calculating' 
WHERE id = YOUR_WEEK_ID;

-- Then trigger settlement via Edge Function
```

### Adjust Prize Amounts
```sql
UPDATE leaderboard_prizes 
SET prize_amount = 3000.00 
WHERE rank = 1;
```

## Technical Implementation

### Files Created/Modified
1. **Database**: `supabase/migrations/20231223_leaderboard.sql`
2. **Edge Function**: `supabase/functions/update-leaderboard/index.ts`
3. **Frontend Logic**: `src/shared/leaderboard.js`
4. **UI**: Added leaderboard section in `src/public/App.jsx`
5. **Styles**: Added leaderboard styles in `styles.css`

### Key Functions
- `incrementLeaderboardBet(userId)` - Called when user places bet
- `fetchLeaderboard()` - Gets current week's top 30 entries
- `fetchUserLeaderboardPosition(userId)` - Gets specific user's stats

### Security
- Service role key used for settlement and prize distribution
- User data masked on frontend (email privacy)
- RLS policies ensure users can only see aggregated rankings
- Prize credits use secure `credit_account` RPC

## Testing Checklist
- [ ] Place bets as multiple test users
- [ ] Verify bet counts increment correctly
- [ ] Check leaderboard displays top 30
- [ ] Confirm current user is highlighted
- [ ] Test week settlement (manually trigger)
- [ ] Verify prizes credited to winners
- [ ] Check mobile responsive layout
- [ ] Ensure virtual/bonus bets don't count

## Future Enhancements
- Monthly leaderboard alongside weekly
- Different prize structures by competition type
- Leaderboard history/archive page
- Push notifications for rank changes
- Social sharing of achievements
- Badge/achievement system

## Support
For issues or questions about the leaderboard system, check:
1. Edge Function logs in Supabase dashboard
2. Browser console for frontend errors
3. Database query results for data integrity
4. Settlement cron job execution logs
