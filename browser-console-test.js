// Open browser console (F12) and run this to test leaderboard loading:

// Test 1: Check if RPC function works
const { data: week, error: weekError } = await supabase
  .rpc('get_current_leaderboard_week')
  .single();

console.log('Week:', week, 'Error:', weekError);

// Test 2: Check if entries query works
if (week) {
  const { data: entries, error: entriesError } = await supabase
    .from('leaderboard_entries')
    .select('*, user:user_id(email)')
    .eq('week_id', week.id)
    .order('bet_count', { ascending: false })
    .limit(30);
  
  console.log('Entries:', entries, 'Error:', entriesError);
}
