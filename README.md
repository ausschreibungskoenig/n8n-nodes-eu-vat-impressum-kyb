# n8n-nodes-eu-vat-impressum-kyb

n8n Community Node for **B2B KYB & trust verification of EU companies** — powered by the Apify Actor [`eu-vat-impressum-kyb-verifier`](https://apify.com/ausschreibungskoenig/eu-vat-impressum-kyb-verifier).

- **EU VAT VIES Validator** — official EU VIES REST API, no API key
- **German Impressum DDG Checker** — § 5 DDG completeness score (`impressumScore` 0–100) + missing signals
- **SPF / DMARC Trust Score** — MX, SPF, DMARC, HTTPS/TLS → `dnsTrustScore` and aggregated `trustScore`
- **AI Agent Readiness** — `/llms.txt` and `/.well-known/agent-card.json` (MCP-ready era bonus signal)
- **GDPR / DSGVO clean** — only structural yes/no flags and scores, **no personal names or private data** are exported
- Works as an **AI Agent tool** (`usableAsTool: true`), supports *Continue on Fail* and paired items

## Installation

n8n → **Settings → Community Nodes → Install** → `n8n-nodes-eu-vat-impressum-kyb`

## Setup

1. Create a free [Apify account](https://console.apify.com/sign-up) and copy your **Personal API Token** ([Settings → API & Integrations](https://console.apify.com/settings/integrations)).
2. In n8n create the credential **Apify API (EU VAT & Impressum KYB)** and paste the token (credential test: `GET /v2/users/me`).
3. Add the **EU VAT & Impressum KYB** node, enter `Domains` and/or `EU VAT IDs` (comma/newline separated or an expression like `{{ $json.domain }}`).

## Node fields

| Field | Default | Description |
|---|---|---|
| Domains | – | Company domains or URLs |
| EU VAT IDs (USt-IdNr.) | – | Validated via VIES (e.g. `DE123456789`) |
| Check German Impressum | `true` | § 5 DDG audit |
| Check DNS & Email Trust | `true` | MX/SPF/DMARC/TLS |
| Check AI Agent Readiness | `true` | `llms.txt` / `agent-card.json` |
| Additional Options | – | Custom Actor ID, Flatten for Tables, Memory, Skip VIES, Timeout |

Calls `POST https://api.apify.com/v2/acts/ausschreibungskoenig~eu-vat-impressum-kyb-verifier/run-sync-get-dataset-items`.

## Output (flattened)

`domain, vatId, status, trustScore, riskFlags, viesStatus, viesCompanyName, impressumScore, impressumMissingSignals, dnsTrustScore, hasSpf, hasDmarc, dmarcPolicy, llmsTxt, agentCardJson, checkedAt` — disable *Flatten for Tables* for the full nested JSON.

## Pricing

Apify Pay-Per-Event: **$0.02 per verified company**. No start fee, no charge when a check fails completely upstream. Zero LLM runtime cost.

## Workflow templates (`templates/`)

1. `01-webhook-lead-kyb-check.json` — Webhook (`domain`/`vatId`) → KYB → IF `trustScore >= 70` → Slack routing
2. `02-bulk-vendors-kyb-sheets.json` — Google Sheets vendor list → KYB → write scores back to the sheet

Import via n8n → *Import from File*, then select your credentials.

## More from `ausschreibungskoenig`

- [German & EU Public Tenders Extractor](https://apify.com/ausschreibungskoenig/de-eu-public-tenders-extractor) · [`n8n-nodes-de-eu-public-tenders`](https://www.npmjs.com/package/n8n-nodes-de-eu-public-tenders)
- [DACH Security & RegDiff Tracker](https://apify.com/ausschreibungskoenig/dach-security-regdiff-tracker)
- Full suite: [apify.com/ausschreibungskoenig](https://apify.com/ausschreibungskoenig)

## Development

```bash
npm install && npm test && npm run build && npm pack --dry-run
```

MIT License

---

## Quick API Reference (EU VIES + Structural Legal Notice + SPF/DMARC)

Developers searching for **`EU VIES REST API Node.js`**, **`SPF DMARC bulk checker API`**, or **`llms.txt agent readiness checker`**:

### Security & Privacy Architecture
- **SSRF-hardened fetcher:** Resolves DNS before every request and redirect hop; blocks RFC1918, loopback, link-local (`169.254.169.254`), CGNAT, ULA, and IPv4-mapped internal IPs with strict byte caps.
- **GDPR-friendly:** Outputs structural booleans & scores only — never raw HTML bodies or personal names.

### Run Directly via `curl` (Managed Apify Cloud — Zero Maintenance)
```bash
curl -X POST "https://api.apify.com/v2/acts/ausschreibungskoenig~eu-vat-impressum-kyb-verifier/run-sync-get-dataset-items?token=YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"domains":["apify.com"],"vatIds":["CZ25596641"],"checkVies":true,"checkDnsTrust":true,"checkAgentReadiness":true}'
```

### Use Inside AI Agents (Claude / Cursor / MCP)
Connect via Apify MCP Server: `https://mcp.apify.com/?actors=ausschreibungskoenig/eu-vat-impressum-kyb-verifier`

*Notice: Automated heuristic checks only — not legal advice and no compliance certification.*
