# From the fan-out, main takes only pull requests

Alex pushes straight to `main` while he works alone through the bootstrap, and his last step before the fan-out turns on the rule in `.github/rulesets/main.json`. From then on GitHub refuses direct pushes to `main` from everyone, and a pull request merges once CI's `check` job passes, with no approval needed.

Alex, 28 Nov 2026, 08:15.
