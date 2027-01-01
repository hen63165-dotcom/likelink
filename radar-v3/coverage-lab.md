# Candidate coverage lab

Local research only. Does not feed the production ranking or observable-growth-1 trial. From the repository root run the following with the same Python dependencies as observable-growth.md. Supply a directory containing evidence.json, early.json and open-list.json from the same UTC date.

    python3 scripts/radar-v3/test_coverage_lab.py
    python3 scripts/radar-v3/coverage_lab.py DIRECTORY
    python3 scripts/radar-v3/coverage_lab.py DIRECTORY --planned
    python3 scripts/radar-v3/coverage_lab.py DIRECTORY --planned --sheet

The last command emits private research picks, including the same-pool ranking, or a thin-pool status. It has no network or file side effects. The default report contains aggregate counts only.

Keep the training source and original candidates unchanged. Add only IDs meeting the existing 5–9 day history and order threshold using available readings from released sheets and dated open-list history. Never infer the reading date from the scheduled date of an open-list outcome. For conflicts preserve primary readings and withhold contradictory supplements. A selection digest covers the choice, not the observed orders. The calendar variant admits a new item only if an already opened selection put a 14-day check on the target or fallback date. A scheduled check need not succeed.

Use the same outcome ledger on both sides, and exclude readings with release dates later than the fallback day. Paired days, days newly eligible and days below 60 are separate. The last h+1 days cannot yet be graded. Compare expanded model vs original model and vs simple ranking on the expanded pool (rank_ fields). Bounds on the difference allow missing results on only one side to go against it. The same missing ID cancels. Exact sign p-values describe the replay only. For a cold start both sides use their own weekly ranking.

The planned variant was explored after inspecting missingness on the first replay. Archives can include retrospective additions and late publication. The historical release approximation cannot prove what was available that morning. No claim of prospective advantage, commercial gains, or international leadership follows.
