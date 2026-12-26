# Step 00 notes: Are You Ready? Readiness Check

Route: FDE Hackathon
Hours: in class 0 · at home 5 · total 5

## My tool versions

Checked on 24 December 2026, after updating Node.js from v22.18.0 (too old) to the current Node 24 release.

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | v24.24.0 | Meets the 24.22.1 minimum |
| npm | 11.21.3 | Came with Node.js 24.24.0 |
| git | 2.49.0.windows.1 | |
| cf (Cloudflare CLI) | 1.4.0 | Test-run with npx in a temporary folder. Each step installs its own pinned copy through `npm install`, from step 1 on |

Skill self-tests (Windows 10, Python 3.13.2):

- work-checker: 35 of 38 passed. The failures are Windows bugs already reported in panaversity/learn-mcp#42.
- practice-questions: stops partway on Windows, the same reported bugs.

## The seven checks

| Check | Passed? | What I read |
| --- | --- | --- |
| 1. Git and GitHub | Yes, first try (complete once I commit, tag and push this file in GitHub Desktop) | 15.1 Git through the agent |
| 2. The terminal | Yes, first try | None |
| 3. Reading TypeScript | Yes, first try | None |
| 4. HTTP, JSON and APIs | Yes, first try | None |
| 5. SQL basics | Yes, second try (mixed up which column is the primary key, then got it) | None |
| 6. Keeping secrets safe | Yes, second try (first said .env instead of .dev.vars, and checked the README for the leaked-key answer) | None |
| 7. Working with Claude in a Claude project | Yes, first try (Projects are on my account, but I took this check in Claude Code with the never-commit rule.) | None |

## Reflection

- What I learned: An environment variable set with $env: only lives in that one terminal window, and if a key leaks I must rotate it (make a new one and revoke the old one), because deleting the commit is not enough.
- What was hard, and how I got past it: PowerShell would not let me scroll, select or copy output. I got past it by saving the output to a file with "> result.txt" and opening it in Notepad.
- What I will learn next on my own: SQL keys and joins in more depth, and how to set up Windows Terminal or the VS Code terminal for daily work.
