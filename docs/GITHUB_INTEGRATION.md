# Optional GitHub Sync Integration

Synchronizes saved problem solutions, complexity annotations, and personal solution explanations to a configured **private** GitHub repository organized by pattern (`solutions/<pattern-slug>/<problem-slug>.ts`).

## Safeguards
- Never pushes private Mistake Journal entries, standalone Notes, credentials, or analytics.
- Compares Base64 file contents against the remote SHA before committing to prevent duplicate or empty commits.
- Handles authentication and rate-limit errors gracefully, displaying status in **Settings → Integrations**.
- GitHub is never required for the Abhyas activity heatmap.
