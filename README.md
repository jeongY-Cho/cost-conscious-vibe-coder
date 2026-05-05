# Cost-Conscious Vibe Coder Router

## What this app does
This TypeScript CLI routes coding tasks through a LangGraph/LangChain flow that classifies risk, picks a model tier, scouts minimal repo context with terminal tools, generates implementation output, reviews it, and retries/escalates only when needed.

## Why it reduces vibe-coding costs
- Cheap models handle classification, context scouting, and failure classification.
- Higher-cost model usage is gated by risk or escalation.
- Context scouting is tool-budgeted and repo-scoped, avoiding broad token-heavy dumps.

## Setup
```bash
npm install
cp .env.example .env
```

## Environment variables
- `OPENAI_API_KEY`
- `CHEAP_MODEL` (default `gpt-5-mini`)
- `MID_MODEL` (default `gpt-5-mini`)
- `FRONTIER_MODEL` (default `gpt-5`)

## CLI usage
```bash
npm run dev -- "Add a password reset flow"
npm run route -- "Add a password reset flow"
npm run dev -- "Add a password reset flow" --repo-summary ./repo_context.md
npm run dev -- "Add a password reset flow" --test-output ./test-output.txt
```

## Architecture (text diagram)
User Task → classifyRiskNode → contextScoutNode → implementationNode → reviewNode → failureClassificationNode → (doneNode | retryCheapNode | escalateNode)

## Model routing
`chooseModel` scores risk flags and maps to:
- `cheap-fast`
- `mid`
- `frontier`

## Terminal tools
- `tree_repo_files`: `git ls-files` + untracked standard files, depth-filtered.
- `list_repo_files`: same source, optional substring filter.
- `rg_repo`: ripgrep search with gitignore-respecting defaults.
- `read_file`: bounded line reads via `sed`, path-safe and refuses git-ignored files.

## Safety notes
- `execFile` only; no `shell: true`.
- Fixed command set only (no arbitrary execution).
- Commands run from repo root with timeout/maxBuffer.
- `read_file` validates repo path and `.gitignore` refusal.

## Future improvements
- Add persistent trace logging and token/cost accounting.
- Add configurable tool-call budget and per-node retry policy.
- Add richer test harness with mocked LLM/tool interactions.
