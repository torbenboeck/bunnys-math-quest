<#
.SYNOPSIS
    One-time GitHub setup for Bunny's Math Quest.

.DESCRIPTION
    1. Adds the GitHub remote as 'origin' if missing.
    2. Renames local 'master' to 'main' to match GitHub's default.
    3. Configures branch tracking.
    4. Sets up GitHub branch protection on 'main' via gh CLI (requires gh + auth).
    5. Prints final next-steps including how to run code review locally.

    Safe to re-run — every step checks state before acting (idempotent).

.PARAMETER RepoUrl
    The GitHub HTTPS URL. Default is the bunnys-math-quest repo.

.EXAMPLE
    pwsh scripts/setup-github.ps1

.EXAMPLE
    pwsh scripts/setup-github.ps1 -RepoUrl https://github.com/torbenboeck/bunnys-math-quest
#>

[CmdletBinding()]
param(
    [string]$RepoUrl = "https://github.com/torbenboeck/bunnys-math-quest"
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host "    OK $msg"   -ForegroundColor Green }
function Write-Skip($msg) { Write-Host "    -- $msg (already done)" -ForegroundColor DarkGray }
function Write-Warn($msg) { Write-Host "    !! $msg" -ForegroundColor Yellow }

# --- 1. Add 'origin' remote if missing ---
Write-Step "Ensuring 'origin' remote points at $RepoUrl"
$existing = git remote 2>$null
if ($existing -contains "origin") {
    $current = git remote get-url origin
    if ($current -eq $RepoUrl) {
        Write-Skip "origin already set to $RepoUrl"
    } else {
        Write-Warn "origin exists but points to $current — updating to $RepoUrl"
        git remote set-url origin $RepoUrl
        Write-Ok "origin updated"
    }
} else {
    git remote add origin $RepoUrl
    Write-Ok "added origin"
}

# --- 2. Rename local 'master' → 'main' if needed ---
Write-Step "Ensuring local default branch is 'main'"
$current = git rev-parse --abbrev-ref HEAD
if ($current -eq "main") {
    Write-Skip "already on main"
} elseif ($current -eq "master") {
    git branch -m master main
    Write-Ok "renamed master -> main"
} else {
    Write-Warn "on branch '$current' — neither master nor main. Leaving alone."
}

# --- 3. Set up branch tracking ---
Write-Step "Configuring upstream tracking for main"
git fetch origin 2>&1 | Out-Null
$trackingExists = git config --get branch.main.remote 2>$null
if ($trackingExists -eq "origin") {
    Write-Skip "main already tracks origin/main"
} else {
    # First push will set upstream
    Write-Warn "Tracking not yet set. After your first 'git push -u origin main', this will be configured."
}

# --- 4. Branch protection via gh CLI ---
Write-Step "Setting up branch protection on main (requires gh CLI)"
$ghAvailable = $false
try {
    gh --version | Out-Null
    $ghAvailable = $true
} catch {
    Write-Warn "gh CLI not found on PATH. Install: https://cli.github.com/"
    Write-Warn "Then re-run this script, OR enable branch protection manually at:"
    Write-Warn "  $RepoUrl/settings/branches"
}

if ($ghAvailable) {
    try {
        $authStatus = gh auth status 2>&1 | Out-String
        if ($authStatus -notmatch "Logged in") {
            Write-Warn "gh CLI not authenticated. Run: gh auth login"
            Write-Warn "Then re-run this script."
        } else {
            $repoSlug = ($RepoUrl -replace "^https://github.com/", "" -replace "\.git$", "")
            Write-Host "    Applying branch protection rules to $repoSlug/main..."

            # Branch protection: require PR + CI passing + 1 approval (you can self-approve via Claude review action)
            # Note: requires 'admin' permission on the repo
            $rules = @{
                required_status_checks = @{
                    strict = $true
                    contexts = @("Build, unit tests, e2e")
                }
                enforce_admins = $false       # Set to $true if you want to enforce on yourself too
                required_pull_request_reviews = @{
                    required_approving_review_count = 1
                    dismiss_stale_reviews = $true
                    require_code_owner_reviews = $true
                }
                restrictions = $null
                allow_force_pushes = $false
                allow_deletions = $false
                required_conversation_resolution = $true
            } | ConvertTo-Json -Depth 6 -Compress

            $rules | gh api -X PUT "repos/$repoSlug/branches/main/protection" --input - 2>&1 | Out-Null
            Write-Ok "branch protection applied"
        }
    } catch {
        Write-Warn "gh API call failed: $($_.Exception.Message)"
        Write-Warn "You may need to push at least one commit to main first, or apply rules manually:"
        Write-Warn "  $RepoUrl/settings/branches"
    }
}

Write-Host ""
Write-Host "Setup complete. Next steps:" -ForegroundColor Cyan
Write-Host "  1. Stage + commit your current work: git add -A && git commit -m 'iteration 3.x: rebrand + UX polish'"
Write-Host "  2. Push to origin/main:               git push -u origin main"
Write-Host "  3. Open a test PR to verify CI triggers on it"
Write-Host ""
Write-Host "Note: code review is done LOCALLY via Claude Code's /review slash command" -ForegroundColor DarkGray
Write-Host "      (no API key needed — runs against your existing subscription)." -ForegroundColor DarkGray
Write-Host ""
