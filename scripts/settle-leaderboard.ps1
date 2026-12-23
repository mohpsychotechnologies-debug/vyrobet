# Settle Weekly Leaderboard Script
# Run this every Monday at 00:30

$supabaseUrl = "https://iuhqaxncpiskqtjyfyuy.supabase.co"
$serviceRoleKey = $env:SUPABASE_SERVICE_ROLE_KEY

if (-not $serviceRoleKey) {
    Write-Error "SUPABASE_SERVICE_ROLE_KEY environment variable not set"
    exit 1
}

$body = @{
    action = "settle"
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$supabaseUrl/functions/v1/update-leaderboard" `
        -Method Post `
        -Headers @{
            "Authorization" = "Bearer $serviceRoleKey"
            "Content-Type" = "application/json"
        } `
        -Body $body

    Write-Host "✅ Leaderboard settlement completed successfully"
    Write-Host "Response: $($response | ConvertTo-Json)"
    
    # Log to file
    $logPath = "$PSScriptRoot\..\logs\leaderboard-settlement.log"
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    "$timestamp - Settlement completed: $($response.settled_weeks) weeks settled" | Out-File -Append $logPath
    
} catch {
    Write-Error "❌ Failed to settle leaderboard: $_"
    
    # Log error
    $logPath = "$PSScriptRoot\..\logs\leaderboard-settlement.log"
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    "$timestamp - ERROR: $_" | Out-File -Append $logPath
    
    exit 1
}
