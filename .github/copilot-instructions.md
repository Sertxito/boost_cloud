---
description: Global repository guidance for boost-cloud
applyTo: "**"
---

# boost-cloud repository guidance

- Keep `boost.json` as the source of truth for capabilities.
- Keep specs, prompts, evals and examples in one-to-one alignment with manifest capabilities.
- Prefer focused edits and evidence-based cloud recommendations.
- Preserve Azure and AWS vendor-neutral trade-offs unless the request explicitly targets a provider.
- Update coverage, README and package metadata whenever capability inventory changes.
- Run `npm run validate` before committing repository changes.
