# Alan AI Health Hack #2

Every project enters the main track by building a product that helps people stay healthy. Move Together also enters Alan’s **Mo** and **Play** challenges. The kickoff gives a Devpost submission deadline of **18:00 on hackathon day**. [Event submission page](https://ai-health-hack-2.devpost.com/)

## What to demonstrate

| Challenge | What the jury looks for | Our demo |
| --- | --- | --- |
| Mo | A working companion with a realistic member over time. Depth in memory, action or proactive timing counts. Show judgment about when to stay quiet or direct someone to a doctor, and give the member a reason to keep using it. | Open as Sophie. Her companion notices a slower week and offers the 12:30 Pilates session Marc is attending. Use the member’s response, plan, calendar and permissions to determine the next action. |
| Play | A live demo on realistic data, with both a prevention goal and a game mechanic. Players should want to return tomorrow and feel able to rest. Avoid shame, pressure and medical advice. | Keep Sophie, Marc and Léa as the main three friends. Show how a shared check-in earns Berries. Compare a raw-step ranking with a winning week measured against each player’s own usual activity. The wider roster supplies optional comparisons. |

The detailed Play brief offers five topic choices. **Fair Play** asks for side-by-side scoring and a player-level explanation. **Just-Right Challenge** adapts an activity to the person and day, including rest. **Player Stats** rewards consistent self-assessment. **Proof of Habit** asks teams choosing that topic to verify three habits with at least two signal types, handle uncertain evidence and process signals on the spot. Teams may also propose their own prevention game. These are alternatives. Label rehearsal simulations as such when presenting them.

**Spot it early** is another event challenge. Our team uses wearable context for Mo and Play. The active product spec defines the care boundary and the demo script defines the presentation order. [Companion spec](companion.md) · [Demo script](demo-script.md)

The team also chose all three Qovery challenges. Keep the public deployment reachable by the jury, call Claude on Amazon Bedrock from production through the team gateway, and demonstrate a pull request with its own preview URL. The repo’s engineering rules and freeze times apply across sessions. [Qovery decision](../../docs/decisions/2026-11-27-2100-take-all-three-qovery-challenges.md) · [Engineering rules](../../AGENTS.md)

## How to track demo data

| Commit to Git | Keep in private hackathon storage |
| --- | --- |
| Schema and migrations, source-free import and validation code, scoring rules, wholly invented fixtures and club schedules, and approved dataset-wide aggregates | Supplied Thryve files, source IDs, cast-to-source mappings, individual measurements and derived member snapshots, database dumps, local explorer databases, and screenshots or logs containing those values |

The Thryve export is synthetic and licensed for hackathon use only. Its terms prohibit redistribution, publication and use for other purposes, including model training outside the event. Delete the export and its private derivatives after the hackathon, including local copies and derived records in hosted databases.

To track a refresh, record the importer revision, input release or filename, demo cutoff date, aggregate row counts and whether the joins and member-facing queries passed. Keep the actual member-to-source joins in the private database. A new session can inspect the versioned transformation and compare counts without recovering anyone’s readings from Git history. Keep local data under ignored `data/`. Before publishing a change, run `git ls-files -- data/` (expected empty) and `npm run guard`. [Wearable handling and metric definitions](thryve-plan.md)

## Source material

The event requirements above come from the supplied *AI Health Hack #2 kickoff* slides and *The Play challenge* handout (`ai-health-hack-2-challenges.pdf`). The Qovery kickoff slides describe the deployment challenges. The usage terms come from `LICENSE.txt` accompanying the supplied Thryve export. The three-person demo cast and choice of challenges are team decisions.
