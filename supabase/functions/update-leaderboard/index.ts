import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { action, userId, betId } = await req.json();

    if (action === 'increment') {
      // Increment bet count for a user
      if (!userId) {
        return new Response(JSON.stringify({ error: 'userId required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Get current active week
      const { data: currentWeek, error: weekError } = await supabase
        .rpc('get_current_leaderboard_week')
        .single();

      if (weekError || !currentWeek) {
        // Create new week if none exists
        const today = new Date();
        const startOfWeek = new Date(today);
        startOfWeek.setDate(today.getDate() - today.getDay()); // Sunday
        const endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6); // Saturday

        const { data: newWeek, error: createWeekError } = await supabase
          .from('leaderboard_weeks')
          .insert({
            week_start: startOfWeek.toISOString().split('T')[0],
            week_end: endOfWeek.toISOString().split('T')[0],
            status: 'active',
          })
          .select()
          .single();

        if (createWeekError) {
          console.error('Failed to create week:', createWeekError);
          return new Response(JSON.stringify({ error: 'Failed to create leaderboard week' }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Upsert entry for this user
        const { error: upsertError } = await supabase
          .from('leaderboard_entries')
          .upsert(
            {
              week_id: newWeek.id,
              user_id: userId,
              bet_count: 1,
              last_bet_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'week_id,user_id' }
          );

        if (upsertError) {
          console.error('Failed to upsert entry:', upsertError);
        }

        return new Response(JSON.stringify({ success: true, week: newWeek }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Increment bet count
      const { data: entry, error: entryError } = await supabase
        .from('leaderboard_entries')
        .select('*')
        .eq('week_id', currentWeek.id)
        .eq('user_id', userId)
        .maybeSingle();

      if (entryError) {
        console.error('Failed to fetch entry:', entryError);
        return new Response(JSON.stringify({ error: 'Failed to fetch leaderboard entry' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (entry) {
        // Update existing entry
        const { error: updateError } = await supabase
          .from('leaderboard_entries')
          .update({
            bet_count: entry.bet_count + 1,
            last_bet_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', entry.id);

        if (updateError) {
          console.error('Failed to update entry:', updateError);
        }
      } else {
        // Create new entry
        const { error: insertError } = await supabase
          .from('leaderboard_entries')
          .insert({
            week_id: currentWeek.id,
            user_id: userId,
            bet_count: 1,
            last_bet_at: new Date().toISOString(),
          });

        if (insertError) {
          console.error('Failed to insert entry:', insertError);
        }
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'settle') {
      // Settle the week and distribute prizes
      const { data: activeWeeks, error: weeksError } = await supabase
        .from('leaderboard_weeks')
        .select('*')
        .eq('status', 'active')
        .lt('week_end', new Date().toISOString().split('T')[0]);

      if (weeksError) {
        console.error('Failed to fetch active weeks:', weeksError);
        return new Response(JSON.stringify({ error: 'Failed to fetch weeks' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const settled = [];

      for (const week of activeWeeks) {
        // Mark week as calculating
        await supabase
          .from('leaderboard_weeks')
          .update({ status: 'calculating' })
          .eq('id', week.id);

        // Get top 30 entries
        const { data: entries, error: entriesError } = await supabase
          .from('leaderboard_entries')
          .select('*')
          .eq('week_id', week.id)
          .order('bet_count', { ascending: false })
          .order('last_bet_at', { ascending: true })
          .limit(30);

        if (entriesError) {
          console.error('Failed to fetch entries:', entriesError);
          continue;
        }

        // Get prize distribution
        const { data: prizes, error: prizesError } = await supabase
          .from('leaderboard_prizes')
          .select('*')
          .order('rank', { ascending: true });

        if (prizesError) {
          console.error('Failed to fetch prizes:', prizesError);
          continue;
        }

        // Update ranks and assign prizes
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          const rank = i + 1;
          const prize = rank <= 10 ? prizes.find((p) => p.rank === rank) : null;

          await supabase
            .from('leaderboard_entries')
            .update({
              rank,
              prize_amount: prize ? prize.prize_amount : 0,
              updated_at: new Date().toISOString(),
            })
            .eq('id', entry.id);

          // Credit prize to user's account if in top 10
          if (prize && prize.prize_amount > 0) {
            const { error: creditError } = await supabase.rpc('credit_account', {
              p_user_id: entry.user_id,
              p_amount: prize.prize_amount,
              p_description: `Leaderboard Week ${week.week_start} - Rank #${rank}`,
              p_category: 'leaderboard_prize',
            });

            if (creditError) {
              console.error('Failed to credit prize:', creditError);
            } else {
              await supabase
                .from('leaderboard_entries')
                .update({ prize_paid: true })
                .eq('id', entry.id);
            }
          }
        }

        // Mark week as settled
        await supabase
          .from('leaderboard_weeks')
          .update({
            status: 'settled',
            settled_at: new Date().toISOString(),
          })
          .eq('id', week.id);

        settled.push(week.id);
      }

      return new Response(
        JSON.stringify({ success: true, settled_weeks: settled.length }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Invalid action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Leaderboard error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
