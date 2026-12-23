# Test leaderboard increment manually
# Replace with your actual anon key and user ID

$anonKey = "YOUR_ANON_KEY_HERE"
$userId = "YOUR_USER_ID_HERE"

$body = @{
    action = "increment"
    userId = $userId
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/update-leaderboard" `
        -Method Post `
        -Headers @{
            "Authorization" = "Bearer $anonKey"
            "Content-Type" = "application/json"
        } `
        -Body $body

    Write-Host "✅ Success!" -ForegroundColor Green
    Write-Host ($response | ConvertTo-Json -Depth 10)
} catch {
    Write-Host "❌ Error:" -ForegroundColor Red
    Write-Host $_.Exception.Message
    Write-Host $_.ErrorDetails.Message
}
