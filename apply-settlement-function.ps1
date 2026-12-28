# Apply the settle_sportsbook_bet_system function to Supabase

$projectRef = "iuhqaxncpiskqtjyfyuy"
$sqlFile = "supabase\migrations\20261228000001_settle_sportsbook_bet_system.sql"

Write-Host "Applying settle_sportsbook_bet_system function..." -ForegroundColor Cyan

# Use supabase db query to run the SQL file
Get-Content $sqlFile -Raw | supabase db query --remote=$projectRef --yes

if ($LASTEXITCODE -eq 0) {
    Write-Host "SUCCESS: Function applied successfully!" -ForegroundColor Green
} else {
    Write-Host "ERROR: Failed to apply function" -ForegroundColor Red
    exit 1
}
