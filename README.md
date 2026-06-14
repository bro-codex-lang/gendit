# Gendit

Gendit is a GenLayer-powered provenance desk for auditing AI-agent work claims, deployed at smart contract address `0x14A9Eaf0c19cC226B5a6a984d24158666c853eB6`.

It records a task spec, transcript URL, output URL, and notes, then uses a GenLayer Intelligent Contract to fetch the evidence and produce an onchain authenticity verdict. The frontend is a Vite/React app for creating claims, verifying claims, reading stored verdicts, and tracking StudioNet transactions.

## Contract

Deploy this file in GenLayer StudioNet:

```text
contracts/agent_audit.py
```

The contract has no constructor args. The current deployed address is:

```text
0x14A9Eaf0c19cC226B5a6a984d24158666c853eB6
```

## Frontend

The frontend lives in `frontend/`.

```bash
cd frontend
npm run dev
```

Build:

```bash
cd frontend
npm run build
```

## Vercel

Set the Vercel root directory to `frontend`.

No environment variable is required because the deployed contract address is included as the default in `frontend/src/lib.js`.

Optional override:

```env
VITE_CONTRACT_ADDRESS=0x14A9Eaf0c19cC226B5a6a984d24158666c853eB6
```

Do not add `PRIVATE_KEY` to Vercel. That key is only for local contract deployment through `deploy.js`.

## Local Deployment Only

If you need to redeploy the contract locally, create a root `.env`:

```env
PRIVATE_KEY=0x...
```

Then run:

```bash
npm run deploy
```

## Contract Methods

| Method | Type | Description |
|---|---|---|
| `create_claim(task_spec, transcript_url, output_url, notes)` | write | Store a new work claim |
| `verify_claim(claim_id)` | write | Run provenance verification |
| `get_claim(claim_id)` | view | Read a claim as JSON text |
| `get_claim_count()` | view | Read total claims |
