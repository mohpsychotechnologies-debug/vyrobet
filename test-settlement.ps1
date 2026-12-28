Write-Host "Testing Settlement Edge Function..." -ForegroundColor Cyan

$uri = 'https://iuhqaxncpiskqtjyfyuy.supabase.co/functions/v1/settle-sportsbook-bets'
$headers = @{
    'Content-Type' = 'application/json'
    'x-cron-secret' = 'GmauzDLe3290YdXBoF46Ntlj1pZrhIwvUbH8VqknQgTMJEOxCWi5yfc7PASsRK'
}

try {
    $response = Invoke-RestMethod -Uri $uri -Method POST -Headers $headers -Body '{}'
    Write-Host "`nSUCCESS!" -ForegroundColor Green
    Write-Host "Response:" -ForegroundColor Yellow
    $response | ConvertTo-Json
} catch {
    Write-Host "`nERROR!" -ForegroundColor Red
    Write-Host "Status: $($_.Exception.Response.StatusCode.value__)" -ForegroundColor Red
    Write-Host "Message: $_" -ForegroundColor Red
}
