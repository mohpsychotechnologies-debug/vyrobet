// Test if the leaderboard function works
const response = await fetch('https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/update-leaderboard', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer YOUR_ANON_KEY',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    action: 'increment',
    userId: 'YOUR_USER_ID'
  })
});
const data = await response.json();
console.log(data);
