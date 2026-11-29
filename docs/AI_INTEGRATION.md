# Optional AI Mentor Integration

Abhyas is 100% functional without any AI provider. AI features are strictly opt-in.

## Supported Providers
- **Ollama** (local homelab instance, e.g., `http://localhost:11434` or `http://abhyas-ollama:11434`)
- **OpenAI-compatible endpoints** (cloud transmission requires explicit opt-in toggle)

## Progressive 6-Level Socratic Design
The mentor defaults to Level 1 and resists revealing full code unless explicitly requested:
1. Clarify constraints & edge cases
2. Reveal a small observation
3. Suggest a candidate pattern
4. Explain algorithm structure
5. Provide pseudocode
6. Full walkthrough/solution (explicit request only)

All AI outputs are labeled `AI-Generated · Unverified`, credentials are encrypted at rest with AES-256-GCM, and endpoints are validated against SSRF attacks.
