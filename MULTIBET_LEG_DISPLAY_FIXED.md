# ✅ Multibet Leg Display Fixed

## Problem
On multibets, even when games have won based on the scores, it was showing "0/3 lost" instead of "2/3 won".

## Root Cause
The frontend was checking if `legStatuses[key].includes('Won')` but `legStatuses` only contained scores like "Full time · 2:1", not whether the leg won or lost.

**Before:**
```javascript
const isWon = status.includes('Won');  // ❌ Never true
```

The status was just: `"Full time · 2:1"` - no "Won" or "Lost" text.

## Solution
Added `evaluateLegOutcome()` function that:
1. Extracts score from status text
2. Evaluates if the bet won based on:
   - User's selection (e.g., "Home Win", "Over 2.5", "GG")
   - Actual match result
   - Market type (1X2, Over/Under, BTTS, Double Chance)

**After:**
```javascript
const outcome = evaluateLegOutcome(leg, status);
const isWon = outcome === true;  // ✅ Correctly evaluated
```

## Supported Markets

The evaluation now works for:

1. **1X2 / Match Winner**
   - Checks if home/away/draw matches the result

2. **Over/Under (Total Goals)**
   - Compares total goals to the line
   - Handles push (void) when exactly on line

3. **Both Teams to Score (GG/NG)**
   - Checks if both teams scored

4. **Double Chance**
   - Checks if result is one of the two selected outcomes

## How It Works Now

**Example Multibet:**
```
Game 1: Man City vs Chelsea - Pick: Home Win - Score: 2:1 ✅ Won
Game 2: Liverpool vs Arsenal - Pick: Over 2.5 - Score: 1:1 ❌ Lost  
Game 3: Real Madrid vs Barcelona - Pick: BTTS Yes - Score: 2:2 ✅ Won
```

**Display:** "2/3 won" (instead of old "0/3 lost")

## User Experience

**Before:**
- Multibet shows all legs as "not won yet"
- User sees scores but doesn't know if they're winning
- Confusing when 2/3 games clearly won

**After:**
- ✅ Green checkmark on won legs
- ❌ Red X on lost legs
- ◷ Clock icon on pending legs
- Shows "2/3 won" counter
- Clear visual feedback

## Technical Details

### evaluateLegOutcome() Function
```javascript
evaluateLegOutcome(leg, scoreText)
```

**Parameters:**
- `leg` - bet leg object with market, outcome_key, home_team, away_team
- `scoreText` - score string like "Full time · 2:1"

**Returns:**
- `true` - Leg won
- `false` - Leg lost
- `null` - Can't determine yet (no score or unsupported market)

### Applied To:
1. **wonSelections count** - Shows X/Y won
2. **Individual leg display** - Shows ✓/✗/◷ icons
3. **Selection card styling** - Green/red/gray backgrounds

## Testing

**Test Case 1: Home Win**
- Pick: Home Win (outcome_key: "1")
- Score: 2:1
- Result: ✅ Won (homeScore > awayScore)

**Test Case 2: Over 2.5**
- Pick: Over 2.5
- Score: 1:1 (total: 2)
- Result: ❌ Lost (2 < 2.5)

**Test Case 3: BTTS Yes**
- Pick: Both Teams to Score - Yes
- Score: 0:1
- Result: ❌ Lost (home didn't score)

**Test Case 4: Draw**
- Pick: Draw (outcome_key: "X")
- Score: 2:2
- Result: ✅ Won (scores equal)

## Files Changed

**`src/public/App.jsx`:**
1. Added `evaluateLegOutcome()` helper function (line ~5472)
2. Updated `wonSelections` calculation (line ~5560)
3. Updated individual leg `isWon`/`isLost` logic (line ~5627)

**Build:**
- `dist/assets/main-D28Nycbp.js` - Updated with new logic

## Deployment

✅ Build completed successfully  
✅ Ready to deploy

**To deploy:**
1. Upload `dist/` folder to hosting
2. Users will immediately see correct won/lost status on multibets

## Edge Cases Handled

1. **Settled bets** - Uses final status from database
2. **No score yet** - Shows as pending
3. **Unsupported markets** - Shows as pending until settled
4. **Void/Push scenarios** - Handled (returns null)

## Future Enhancements

Could add support for more markets:
- Correct Score
- Half Time Result
- Asian Handicap
- First Goalscorer
- Exact Number of Goals

## Summary

**Before:** Multibets always showed "0/X lost" even when games won  
**After:** Shows accurate "X/Y won" with ✓✗ icons on each leg

**Impact:** Better user experience - users can track their multibets in real-time!
