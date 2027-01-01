# MUVE · Medicines Utilisation & Value Explorer

MUVE sits alongside the public Power BI report. The embedded report handles its own filters. MUVE reads a separate May 2025 snapshot of national totals, four presentations and 42 boards. Ask about a board by name.

## Local preview

Run `node server.js` from this folder using Node.js 24. Choose **On device** to use the local intent classifier and fixed calculations. Try “Which ICB spent the most?” or “Explain Surrey Heartlands”.

`node build.mjs standalone` creates `dist/MUVE-PowerBI.html`. The calculator works locally. The embedded Power BI report loads over the internet.

## Optional online features

The local server accepts environment variables. Production uses Worker secrets. Configure only the providers you intend to use.

| Variable | Purpose |
|---|---|
| `NVIDIA_API_KEY` | Direct model access |
| `OPENROUTER_API_KEY` | Alternative model access and draft review |
| `LANGSEARCH_API_KEY` | Web search for external context |

The model can request report calculations and web search within a limited number of steps. Research mode can combine search, drafting and review. Providers can receive questions and relevant context. Avoid entering personal details or patient information. Availability, prices and usage limits depend on the providers.

## Cloudflare

The existing deployment is separate from this repository. For a new deployment, choose your own Worker name in `wrangler.jsonc`. Run `sh publish.sh --check` for tests and a Wrangler dry run. Use `sh publish.sh --login` and `sh publish.sh --account` to confirm the intended account before a manual `sh publish.sh --publish`. Set the keys in the Worker's production secrets. Keep the LIMITER binding. Provider tests use live requests and may consume quota. To run them against your own deployment, set `MUVE_SITE` to the full HTTPS Worker origin without a trailing slash and run `sh publish.sh --verify`.

## Reproducing the snapshot

After running the May extract through the pipeline, use `python snapshot.py` to compare the five SQLite views with the data in `calculator.js`. The optional `--rebuild` flag retrains the local classifier from `examples.json` and rewrites that file. Install the separate `muve/requirements.txt` first for retraining. Review the diff and rerun the tests before deploying.
