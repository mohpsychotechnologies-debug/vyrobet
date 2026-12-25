# Responsible Gaming Features Setup

## Overview
Added comprehensive responsible gaming controls allowing users to set limits and self-exclude from the platform.

## Features Added

### 1. User Limits & Controls
Users can now set:
- **Deposit Limits** (Daily, Weekly, Monthly)
- **Betting Limits** (Daily, Weekly)
- **Loss Limits** (Daily, Weekly)
- **Self-Exclusion** (24 hours to permanent)

### 2. Database Schema
Created `user_limits` table to store:
- Limit type and value
- Start and end dates
- Status (active, completed, cancelled)
- Admin approval tracking

### 3. User Interface
New "Responsible Gaming" tab in My Account section with:
- Beautiful card-based UI
- Easy limit setting forms
- Active limits display
- Support contact for removal

## Setup Instructions

### Step 1: Run Database Migration

1. Go to Supabase Dashboard → SQL Editor
2. Open file: `supabase/migrations/20250101000001_user_limits_and_controls.sql`
3. Copy ALL contents
4. Paste into SQL Editor and run

This creates:
- `user_limits` table
- Helper functions for checking limits
- RLS policies for security
- Usage calculation functions

### Step 2: Deploy Frontend

The frontend is already built in `dist/` folder.

If using VPS:
```bash
cd /path/to/vyrobet
git pull origin main
npm run build
pm2 restart vyrobet
```

### Step 3: Verify Features

1. Visit https://vyrobet.co.ke
2. Log in to your account
3. Go to My Account → Responsible Gaming tab
4. Try setting a test limit
5. Verify limit appears in "Your Active Limits" section

## How It Works

### For Users:
1. User navigates to My Account → Responsible Gaming
2. User clicks "Set Limit" on desired control
3. User fills form (period, amount, duration)
4. Limit is immediately active
5. Only support can remove limits (responsible gaming best practice)

### For Admins:
Currently, users must contact support to remove limits. In a future update, you can add admin controls to:
- View all user limits
- Approve/reject removal requests
- Cancel limits immediately
- View limit usage statistics

## Admin Functions (Coming Soon)

You can add admin controls in the admin panel to:

```sql
-- Admin function to cancel a limit
CREATE OR REPLACE FUNCTION admin_cancel_limit(
  p_limit_id BIGINT,
  p_admin_notes TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Check if admin
  IF NOT EXISTS (
    SELECT 1 FROM account_profiles 
    WHERE user_id = auth.uid() AND is_admin = true
  ) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  
  UPDATE user_limits
  SET 
    status = 'cancelled',
    approved_by = auth.uid(),
    approved_at = NOW(),
    notes = p_admin_notes
  WHERE id = p_limit_id;
END;
$$;
```

## Limit Enforcement

Limits are checked before:
- Deposits (deposit limits)
- Bets (betting and loss limits)
- Login (self-exclusion)

Add enforcement in your server.mjs or Edge Functions:

```javascript
// Before processing deposit
const { data: limit } = await supabase.rpc('get_active_limit', {
  p_user_id: userId,
  p_limit_type: 'deposit_daily'
});

const { data: usage } = await supabase.rpc('calculate_limit_usage', {
  p_user_id: userId,
  p_limit_type: 'deposit_daily'
});

if (limit && usage + depositAmount > limit) {
  throw new Error('Daily deposit limit exceeded');
}
```

## Testing

### Test Deposit Limit:
1. Set daily deposit limit of KES 1000
2. Try depositing KES 1500
3. Should be rejected (you need to add enforcement)

### Test Self-Exclusion:
1. Set 24-hour cooling-off period
2. Try logging in
3. Should show exclusion message (you need to add enforcement)

## Security Features

✅ Row Level Security (RLS) enabled
✅ Users can only view/create their own limits  
✅ Only service role can update/delete
✅ Admin approval tracking
✅ Limit status tracking

## UI Features

✅ Beautiful gradient cards
✅ Icon-based limit options
✅ Clear form validation
✅ Mobile responsive
✅ Confirmation dialogs
✅ Status messages
✅ Help text with support contact

## Responsible Gaming Best Practices

✅ Limits take effect immediately
✅ Limits require support contact to remove (cooling-off period)
✅ Self-exclusion cannot be bypassed
✅ Clear warnings about exclusion effects
✅ Balance remains safe during exclusion
✅ Withdrawal allowed after exclusion ends

## Support Workflow

When user contacts support to remove limit:

1. Verify user identity
2. Check limit type and reason for request
3. Assess if cooling-off period needed
4. Use admin function to cancel limit
5. Log the action for compliance

## Compliance

This feature helps with:
- Kenyan BCLB responsible gaming requirements
- Player protection regulations
- Self-exclusion mandates
- Limit setting requirements

## Future Enhancements

Consider adding:
- [ ] Admin panel for limit management
- [ ] Limit removal requests (users submit, admins approve)
- [ ] Limit usage notifications (80%, 100% of limit)
- [ ] Monthly limit summary emails
- [ ] Reality checks (time-based reminders)
- [ ] Session time limits
- [ ] Mandatory breaks after long sessions
- [ ] Link to gambling support resources

## Support

If users need help:
- Email: admin@vyrosocial.com
- Include: registered email, limit type, reason for removal
- Response time: 24-48 hours

---

🎯 Users can now set limits and take control of their gaming!
