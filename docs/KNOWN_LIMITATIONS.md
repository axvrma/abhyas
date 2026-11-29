# Known Limitations

1. **Missing Source A Day 79**: Day 79 is absent in the supplied Google Sheet export and is represented explicitly as an editable gap unit.
2. **Missing Source F Personal 24-Concept List & Videos**: Not supplied locally; never fabricated. Users can import them anytime via **Settings → Content Importer** and **Knowledge Base → Videos & Resources**.
3. **Source Unlabeled/Multi-link Entries**: 9 entries from Source B (such as *Remove Duplicates* listing 5 LeetCode URLs and unnamed *Island Problem Challenge 1–3*) are flagged `needsReview: true` for manual review.
4. **Source Missing URLs**: 473 canonical problems from the Day 1–89 spreadsheet have no external URL in the source export.
5. **Server-Side Code Execution Disabled by Default**: Untrusted code execution is disabled in the core container for security. Enable the optional `abhyas-runner` Docker Compose profile for isolated JavaScript/Python execution; Java and C++ runners are designed for future profile extension.
6. **Self-Reported Verification**: Without an external judge API or enabled runner, problem completions rely on honest user-reported or external-platform verification labels.
7. **GitHub Contribution Widget**: The core Abhyas heatmap tracks real Abhyas database events independently; an external GitHub contributions graph widget is optional and not enabled by default.
