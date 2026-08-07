<#
.SYNOPSIS
    Ralph loop driver — Windows PowerShell.

.DESCRIPTION
    Runs claude in headless mode (-p), one fresh context per iteration.
    State lives in tasks.md + verification.md — not in Claude's context.
    Done signal: last non-empty line of verification.md is exactly "DONE".

    math-quest is PR-governed: the worker opens a pull request and marks the task
    `- [~]`; this driver then exits 5 so Torben can squash-merge. Re-running after
    the merge reconciles and continues. Kept at parity with scripts/ralph.sh, which
    is the canonical driver (run-supervised.sh drives that one, not this).

    Exit codes: 0 done/complete · 1 error/max-iterations · 2 open escalation ·
                5 PR awaiting merge

.PARAMETER MaxIterations
    Maximum loop iterations before giving up. Default 60.

.PARAMETER LoopPrompt
    Override the default Ralph prompt.

.EXAMPLE
    pwsh scripts/ralph.ps1
    pwsh scripts/ralph.ps1 -MaxIterations 30
#>

[CmdletBinding()]
param(
    [int]$MaxIterations = 60,
    [string]$LoopPrompt = ''
)


# Private Claude profile: keep Ralph/vibe sessions off the work gateway (work config
# lives in ~/.claude; private auth+settings in .claude-private).
if (-not $env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR = Join-Path $env:USERPROFILE ".claude-private" }
$ErrorActionPreference = 'Stop'

$projectDir = Split-Path -Parent $PSScriptRoot
Set-Location $projectDir

if (-not (Test-Path 'verification.md')) {
    Write-Host "verification.md not found." -ForegroundColor Red
    exit 1
}

if (-not (Test-Path 'tasks.md')) {
    Write-Host "tasks.md not found." -ForegroundColor Red
    exit 1
}

if ([string]::IsNullOrWhiteSpace($LoopPrompt)) {
    $LoopPrompt = 'Read CLAUDE.md for project context (math-quest is PR-governed: every task = one feature branch + one PR on main; you never push to main and never merge). If tasks.md has a `- [~]` line with a PR reference, check the PR with gh: merged -> move the line to ## Done (idempotency rule) and continue; still open -> print AWAITING-HUMAN-MERGE and stop without changes. Otherwise pick the first unchecked task in ## Tasks (never from ## Human-gated backlog), implement it on a branch per CLAUDE.md, self-verify GREEN (npm run lint, npm run build, npm run test:e2e — never proceed red, never weaken a gate), open a PR, mark the task `- [~] ... PR #<n> open, awaiting human merge`, and stop. State lives in files; do not rely on memory from previous turns.'
}

function Test-AwaitingMerge {
    return [bool](Select-String -Path 'tasks.md' -Pattern '^- \[~\]' -ErrorAction SilentlyContinue)
}

Write-Host "=== Ralph loop starting (PR-governed) ===" -ForegroundColor Cyan
Write-Host "Project:        $(Split-Path -Leaf $projectDir)"
Write-Host "Max iterations: $MaxIterations"
Write-Host ""

for ($i = 1; $i -le $MaxIterations; $i++) {
    Write-Host "=== Iteration $i / $MaxIterations ===" -ForegroundColor Cyan

    # Open escalation = real human gate. The loop prompt writes docs/escalations.md
    # (with a "## ..." entry) when it cannot resolve a task. Halt until it is cleared.
    if ((Test-Path 'docs/escalations.md') -and
        (Select-String -Path 'docs/escalations.md' -Pattern '^## ' -ErrorAction SilentlyContinue)) {
        Write-Host "HALT: open escalation in docs/escalations.md — a task needs a decision." -ForegroundColor Yellow
        Write-Host "      Resolve it, remove the '## ...' entry, then re-run."
        exit 2
    }

    # DONE signal must be the last non-empty line — stale or mid-file DONE doesn't count
    $lines = @(Get-Content 'verification.md' -ErrorAction SilentlyContinue)
    $lastNonEmpty = ($lines | Where-Object { $_.Trim() -ne '' } | Select-Object -Last 1)
    if ($lastNonEmpty -eq 'DONE') {
        Write-Host "verification.md ends with DONE. Exiting." -ForegroundColor Green
        exit 0
    }

    & claude --dangerously-skip-permissions -p $LoopPrompt
    if ($LASTEXITCODE -ne 0) {
        Write-Host "WARN: claude exited with code $LASTEXITCODE on iteration $i" -ForegroundColor Yellow
    }

    # PR-governance wait state: the worker marks the in-flight task `- [~]` once its PR is
    # open. Nothing more can happen until the human merges — exit cleanly instead of
    # burning iterations on "still waiting".
    if (Test-AwaitingMerge) {
        Write-Host ""
        Write-Host ">> PR open, awaiting human merge:" -ForegroundColor Yellow
        Select-String -Path 'tasks.md' -Pattern '^- \[~\]' | ForEach-Object { Write-Host "   $($_.Line)" }
        Write-Host ">> Merge (squash) the PR on GitHub, then re-run this script — it reconciles and continues."
        exit 5
    }

    Write-Host "--- Iteration $i complete ---"
    Start-Sleep -Seconds 2
}

Write-Host "Reached max iterations ($MaxIterations) without DONE signal in verification.md." -ForegroundColor Red
exit 1
