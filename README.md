# Cost-Conscious Vibe Coder Router

CLI + library for routing coding tasks through a cost-aware LangGraph pipeline.

## Setup
```bash
npm install
cp .env.example .env
```

## Environment
- `OPENAI_API_KEY`
- `CHEAP_MODEL=gpt-5-mini`
- `MID_MODEL=gpt-5-mini`
- `FRONTIER_MODEL=gpt-5`

## CLI usage
```bash
npm run dev -- "Add password reset"
npm run route -- "Add password reset"
echo "Add password reset" | npm run dev --
npm run dev -- --options ./router-options.json
```

## Options file schema (`--options`)
```json
{
  "repoRoot": ".",
  "repoSummaryPath": "./repo_context.md",
  "testOutputPath": "./test-output.txt",
  "maxScoutToolCalls": 8,
  "modelOverrides": {
    "cheap": "gpt-5-mini",
    "mid": "gpt-5-mini",
    "frontier": "gpt-5"
  }
}
```

## Flow
User task → risk classifier → model router → context scout tools → implementation output → review → failure classifier → retry/escalate/done.

## Safety
- `execFile` only.
- Fixed tool commands only.
- `.gitignore` respected via git/rg defaults.
- Path checks for reads.
