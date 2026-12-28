# Sidequest · Codex evidence

Planning and prompts were drafted with Claude's help. The author supplied requirements, selected the stages and requested review stops. Codex inspected the repository, implemented changes and ran checks.

**Codex model by stage** — To be filled in by author

**Claude model** — To be filled in by author

## Work by stage

Commit links point to the repository on GitHub. Local commits become visible there only after a push. In a local checkout use `git show` followed by the short hash. The results below refer to checks on the assembled prototype, not separate runs at every historical commit.

| Stage | Work and source evidence | Verification |
| --- | --- | --- |
| Understand | Read the [product vision](VISION.md) and separated the web prototype from later goals in [eedffa3](https://github.com/gaurstrill/sidequest/commit/eedffa3e3591e65898bb10039799b5fded465cc9). | [Accuracy results](TEST_RESULTS.md#tests) show why temporary visibility and earned progress are separate. User research — Not done. |
| Plan | [eedffa3](https://github.com/gaurstrill/sidequest/commit/eedffa3e3591e65898bb10039799b5fded465cc9) recorded [scope](PROTOTYPE.md) and [engineering rules](../AGENTS.md). Quest work advanced from [Explore](https://github.com/gaurstrill/sidequest/commit/4ba7644ea6fda6eb6da631df34c67be475135d8f) to [Favour](https://github.com/gaurstrill/sidequest/commit/f96091b00a9b96d206f98ffd383f7671a045f77f) and [Arrive](https://github.com/gaurstrill/sidequest/commit/130ecfd8184acce7438c48d088bc2ab0d6fde4f6). | [Migration and quest results](TEST_RESULTS.md#tests) cover progress retention and reward limits. A separate planning transcript — Not done. |
| Build | [24ea1a0](https://github.com/gaurstrill/sidequest/commit/24ea1a0c477bec39badbaca3118772e51d3f3754) added [hex exploration](../core/cells.ts). [130ecfd](https://github.com/gaurstrill/sidequest/commit/130ecfd8184acce7438c48d088bc2ab0d6fde4f6) extended the [quest engine](../core/missions.ts). | [Browser walkthrough](TEST_RESULTS.md#browser) and [production build](TEST_RESULTS.md#build). |
| Test | [8c62017](https://github.com/gaurstrill/sidequest/commit/8c6201738612ef03ff03114e798463d5755844b8) added [guidance tests](../core/guidance.test.ts). [7b0c836](https://github.com/gaurstrill/sidequest/commit/7b0c836c98c527d67fddbfed05fdc2170b8d00b0) added [invite tests](../prototype/invites.test.ts). | [55 passed, 0 failed](TEST_RESULTS.md#tests), including a wrong turn and preview privacy. |
| Review | [cb8db0a](https://github.com/gaurstrill/sidequest/commit/cb8db0a751b283fb3c8a09a468990389a2931193) filtered duplicate route shapes in [navigation](../core/navigation.ts). [7b0c836](https://github.com/gaurstrill/sidequest/commit/7b0c836c98c527d67fddbfed05fdc2170b8d00b0) added [participant and safety checks](../supabase/tests/invite_safety.sql). | [Duplicate-route regression](TEST_RESULTS.md#tests) and [local database checks](TEST_RESULTS.md#integration). Independent security audit — Not done. |
| Document | [7b0c836](https://github.com/gaurstrill/sidequest/commit/7b0c836c98c527d67fddbfed05fdc2170b8d00b0) updated the [two-browser script](REAL_FAVOURS.md). The [README](../README.md) covers the submission demo. | [Clean installation](TEST_RESULTS.md#installation) and [browser walkthrough](TEST_RESULTS.md#browser). |
| Ship | [620568f](https://github.com/gaurstrill/sidequest/commit/620568f0694c7ab794ac02ba8d2a68e8a894941f) made [startup](../prototype/src/main.tsx) and the [credential check](../prototype/check-build.mjs) work without keys. | [Fresh-clone build](TEST_RESULTS.md#build) passed locally. Submission push and deployment — Not done. |
| Automate | [05eff7e](https://github.com/gaurstrill/sidequest/commit/05eff7ef45c472299535b4d39dd193199475dff6) added the [GitHub Action](../.github/workflows/pull-request.yml). [620568f](https://github.com/gaurstrill/sidequest/commit/620568f0694c7ab794ac02ba8d2a68e8a894941f) added pushes to main alongside pull requests. | [Local test](TEST_RESULTS.md#tests) and [build](TEST_RESULTS.md#build) commands passed. Hosted execution of the updated workflow — Not done. |

## Codex capabilities used

- Read project instructions, inspected source files and Git history, and searched tracked files.
- Edited TypeScript, React, CSS, SQL migrations, tests, workflow YAML and Markdown.
- Consulted Supabase documentation through web search and requested approval for dependencies.
- Ran terminal commands for npm, TypeScript, Vite, PostgreSQL, Git and local HTTP servers.
- Exercised the interface with isolated headless Chrome profiles and inspected phone-width screenshots.
- Created local branches and commits and verified a fresh local clone.

Live Supabase and WhatsApp testing — Not done. The [integration notes](TEST_RESULTS.md#integration) describe what was simulated.
