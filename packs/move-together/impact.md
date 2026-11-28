# Health impact: what we can claim, and on what evidence

Written on Saturday 28 November 2026 at 16:45, for the pitch. It holds no user id and no single person's number: every figure from the dataset is a total over the pool, which the dataset rules allow (`thryve-plan.md`, section 2, rule 4). The build is in `companion.md`; this file only says what the build is worth, and how we know.

**In one line:** nothing we hold proves that Move Together changes anyone's health. Our data shows that the detection works and what a session is worth. The effect itself is borrowed from published trials, and a pilot with real members is how Alan would find out.

## 1. The problem and the answer

**The problem.** People don't lapse on their health for lack of a plan or an app. They lapse because they are doing it alone, and health tools wait for one member to open them by themselves.

**The answer.** A companion inside a social app that gets a member to real sessions with friends, inside a plan a clinician approved. It speaks first, acts for her on a yes, remembers, rewards showing up and never volume, knows when to stop, and keeps her health data where no friend, club or clinician route can reach it.

## 2. What we expect it to change

| Expected | Through | Published support (section 6) |
| --- | --- | --- |
| More members keep moving, for longer | A friend to go with, a streak that belongs to two people, a companion that proposes and books | A, B and D |
| Fewer back pain episodes | Movement kept up at the approved dose | E |
| Better mood, less isolation | Regular activity, and doing it in company | C and E |
| Worsening caught earlier | The questions before and after a session, and the fixed doctor line | None: this is a design claim, and a clinician has not confirmed the lists |

## 3. What our data shows

An event study on the wearable dataset, run on 28 November. Each member's own numbers before the window are the baseline, each week inside the window is scored against it, and weeks with a session are compared with the same member's weeks without one.

- **Pool:** the usable pool of 261. 247 have a baseline: the median over the 28 days before the window, with at least 14 values.
- **Window:** the 12 full weeks from 7 September to 29 November 2026 in demo dates. 2,825 full member-weeks, 1,542 of them with a session (2,726 sessions).
- **Compared:** 230 members have both kinds of week, so each is compared with themselves.
- **The port is right:** the script reproduces section 6 of `thryve-plan.md`: 6,972 bouts, 42% on a suitable session, and the Monday and Tuesday back-test (34,973 weeks, 9.0% low, 17.3% flagged, 62% of low weeks caught, 32% of flags right).

**Weeks with a session against the same member's weeks without**

| Measure, against her baseline | With a session | Without | Gap (95% range) |
| --- | --- | --- | --- |
| Steps, all of them | 112% | 102% | +9.7 points (7.3 to 12.2) |
| Steps outside the session | 106% | 102% | +3.6 points (1.1 to 6.1) |
| Steps the week after | 104% | 102% | +1.7 points (−1.1 to 4.5): no effect |
| Resting heart rate | +0.8 bpm | +0.5 bpm | +0.25 bpm (0.04 to 0.46): negligible |
| Sleep | −17 min | −18 min | +1 min (−3.5 to 5.6): no effect |
| Weeks that ended low | 7.7% | 12.4% | −4.7 points (−7.5 to −2.0) |
| The same, with the session's own steps taken out | 11.2% | 12.4% | −1.2 points (−4.0 to 1.6): no effect |

- **A week with a session holds about 10% more steps.** Two thirds of that is the session, one third is around it, so she does not move less elsewhere to make up for it.
- **Nothing carries over.** The week after looks like any other week, and resting heart rate and sleep do not move.
- **More sessions add their own steps and nothing more.** Steps outside the session are the same with one, two or three sessions in the week.
- **No cluster stands out.** The weekend couch cluster has the largest gap in steps outside the session (+6.6 points, 48 members), but its range crosses zero (−1.3 to 14.5).

**Slow starts.** 511 weeks were flagged by the Monday and Tuesday rule, across 196 members, and 211 of them had a session from Wednesday on. 28.9% of those ended low, against 36.3% of the others. The range of the gap runs from −16.3 to +0.9 points, so this is not a clear difference, and it disappears once the session's own steps are taken out.

**What one more session is worth (a model, not a measurement).** A session holds about 2,340 steps, a third of a usual day. Adding one session of her usual size to each of the 300 slow starts that had none would avoid 3 low weeks in 100. Adding two would avoid 9 in 100.

## 4. What it cannot show

- **A "session" is our label.** The dataset holds heart rate and steps. A session is a stretch of raised heart rate that starts within 30 minutes of an hour on our fictional timetable, and the timetable's hours were moved to follow the data. Nobody in the dataset went to a club.
- **No cause.** The effort in the dataset happened on its own. No proposal, booking, friend or streak caused any of it, and a week she feels well may explain both the session and the extra steps.
- **Nothing about pain or friends.** Both are simulated by our own rules (`thryve-plan.md`, section 7): pain drops by 1 in a week with a session by construction.
- **No improvement over time.** Section 8 of `thryve-plan.md` already says the data shows none.
- **The dataset is generated.** A pattern in it reflects the generator, not people.

What does hold, from tests and not from data: a red flag gives the doctor line and no proposal, no friend, club or clinician route reaches the private store, and no name or id reaches the model (`companion.md`, "Where it stands").

## 5. The impact page's assumptions, set from these numbers

The page `/impact` states three assumptions (`fixtures/impact.json`). Two of them stood well above what the data and the published trials support, and were lowered on 28 November (Alex).

| Assumption on the page | Was | Now | What supports the value now |
| --- | --- | --- | --- |
| Low weeks caught early | 62% | 62% | The back-test over 34,973 weeks |
| Steps up by the last week | 20% | 10% | A session week is +9.7 points here, and the two step-game trials in section 6 found about +950 steps a day, which is 11 to 13% of a usual day in the pool. It is the most the evidence allows: it assumes she goes every week |
| Caught weeks that turn round | 50% | 8% | One added session avoids 3 low weeks in 100 slow starts, which is 8% of those that end low. Two sessions would avoid 9 in 100, which is 25%: use that value only if the pitch says the companion gets her to two |

- **The low-week line now barely moves:** from 9.0% to 8.6% on the placeholder weeks. That is what the data says about one session in a slow week.
- **The tiles and the funnel are still a made-up cohort.** Nothing in the dataset supports their numbers, and the page marks them as simulated.
- **The baseline weeks are still placeholders** until `impact-baseline.ts` has run on the raw files.

## 6. Published evidence: the social side of recovery

Each row was checked against the paper's abstract on PubMed on 28 November 2026. "Limit" is what stops the row from carrying a claim on its own.

**A. Going with someone keeps people going**

| Study | Finding | Limit |
| --- | --- | --- |
| [Wing and Jeffery, 1999](https://pubmed.ncbi.nlm.nih.gov/10028217/). Randomised trial, 166 people | Recruited with three friends or family members and given social support, 95% finished the programme and 66% kept their result in full for six more months. Recruited alone, 76% and 24% | Weight loss, not recovery |
| [Carr and others, 2019](https://pubmed.ncbi.nlm.nih.gov/30284501/). Meta-analysis, 59 studies | Programmes aimed at a pair raise physical activity more than the same programme aimed at one person (g = 0.20, 95% range 0.12 to 0.28). Larger when the pair are friends and share one goal | A small effect that varies a lot between studies |
| [Wallace and others, 1995](https://pubmed.ncbi.nlm.nih.gov/8775648/). Twelve months in a fitness programme, 16 couples and 30 people who joined without their spouse | Attendance 54% against 40%, and dropout 6% against 43% | Small, and people chose how to join |
| [Irwin and others, 2012](https://pubmed.ncbi.nlm.nih.gov/22576339/). Randomised, 58 women, six sessions | With a partner who depended on them they cycled for 21.9 minutes, against 10.6 alone, at the same effort | Young women, six sessions on a stationary bike, and a partner on a screen |

**B. In back pain and musculoskeletal recovery**

| Study | Finding | Limit |
| --- | --- | --- |
| [O'Keeffe and others, 2017](https://pubmed.ncbi.nlm.nih.gov/27343238/). Meta-analysis, 14 randomised trials, 7 in low back pain | Exercise in a group and one to one give the same pain and disability outcomes | It shows the group costs nothing, not that it adds |
| [Lemieux and others, 2020](https://pubmed.ncbi.nlm.nih.gov/33378346/). Systematic review, 11 studies, chronic low back pain | The same: no difference between group and individual programmes that include exercise | The same |
| [Meade and others, 2019](https://pubmed.ncbi.nlm.nih.gov/29911311/). Systematic review, 8 randomised trials, persistent musculoskeletal pain | Moderate evidence that social support, with goal setting and practice, improves how well people keep to their exercises | Eight trials, three at high risk of bias |
| [Roberts and others, 2024](https://pubmed.ncbi.nlm.nih.gov/39240623/). Cohort, chronic low back pain, six months after discharge | Feeling more supported at the start went with more exercise sessions over the six months (rate ratio 1.56, 95% range 1.18 to 2.06) | Observed, not assigned |
| [Jack and others, 2010](https://pubmed.ncbi.nlm.nih.gov/20163979/). Systematic review, 20 studies | Strong evidence that poor social support goes with poor adherence among musculoskeletal outpatients | Shows the barrier, not the fix |
| [Campbell and others, 2011](https://pubmed.ncbi.nlm.nih.gov/20970363/). Systematic review, 17 studies, spinal pain | **Against us:** the effect of support from family and friends on how spinal pain turns out is inconsistent. There is moderate evidence only for psychological outcomes | Support is measured in many different ways |

**C. Mood, loneliness and health**

| Study | Finding | Limit |
| --- | --- | --- |
| [Stevens and others, 2021](https://pubmed.ncbi.nlm.nih.gov/34450391/). Cohort, 4,549 older adults in England, four years | Members of a sport or exercise group had fewer depression symptoms four years on, through more activity and less loneliness. Clinical depression was almost twice as common among non-members | Observed, and older adults |
| [Cruwys and others, 2013](https://pubmed.ncbi.nlm.nih.gov/24331897/). Cohort, 5,055 people over two years | Depressed people with no group who joined one cut their risk of relapse by 24%. Three groups, 63% | Any social group, not exercise |
| [Kanamori and others, 2016](https://pubmed.ncbi.nlm.nih.gov/27974855/). Cohort, 21,684 people aged 65 or over | Among regular exercisers, those who mostly exercised with others had lower odds of poor self-rated health than those who only exercised alone (odds ratio 0.57, 95% range 0.43 to 0.75) | Observed, and self-rated |
| [Holt-Lunstad and others, 2010](https://pubmed.ncbi.nlm.nih.gov/20668659/). Meta-analysis, 148 studies, 308,849 people | Stronger social relationships go with a 50% higher likelihood of survival (odds ratio 1.50, 95% range 1.42 to 1.59) | Relationships in general, over years |
| [Cohen and others, 2010](https://pubmed.ncbi.nlm.nih.gov/19755532/). A college rowing crew | Training in time with the crew raised pain tolerance more than the same training alone | One crew, and athletes |

**D. Social games on steps: what Berries and streaks lean on**

| Study | Finding | Limit |
| --- | --- | --- |
| [Patel and others, 2017 (BE FIT)](https://pubmed.ncbi.nlm.nih.gov/28973115/). Randomised, 200 adults in 94 families, 12 weeks | A family game met the step goal on 53% of days against 32%, and added 953 steps a day over the control (95% range 505 to 1,401). Twelve weeks after it ended, 494 remained | Families already in a research cohort |
| [Patel and others, 2019 (STEP UP)](https://pubmed.ncbi.nlm.nih.gov/31498375/). Randomised, 602 adults, 24 weeks | Against the control: competition +920 steps a day, support +689, collaboration +637. Twelve weeks after the game, only competition was still ahead (+569) | **Against us:** our game ranks no member against another |
| [Zhang and others, 2016](https://pubmed.ncbi.nlm.nih.gov/27617191/). Randomised, 790 students, exercise classes | Seeing how others did raised class attendance by 90%. Teams with support alone did no better than the control | **Against us:** the same point, and students |

**E. Movement itself: what "keeps moving" buys**

| Study | Finding | Limit |
| --- | --- | --- |
| [Steffens and others, 2016](https://pubmed.ncbi.nlm.nih.gov/26752509/). Meta-analysis, 21 randomised trials, 30,850 people | Exercise with education cuts the risk of a low back pain episode by 45% (risk ratio 0.55, 95% range 0.41 to 0.74). Exercise alone, 35% (0.65, 0.50 to 0.86) | The second figure rests on low-quality evidence |
| [Pearce and others, 2022](https://pubmed.ncbi.nlm.nih.gov/35416941/). Meta-analysis, 15 studies, 191,130 people | The recommended amount of activity goes with a 25% lower risk of depression, and half of it with 18% lower | Observed |

**What the evidence adds up to**

- **Strongest:** company keeps people coming back. The trials on friends, pairs and families agree, and the two step-game trials found about 900 more steps a day.
- **Solid, but observed:** belonging to a group that moves goes with less depression and loneliness.
- **Neutral:** in back pain, a group does as well as one to one. It does not do better.
- **Not shown:** that friends' support changes how pain itself turns out.
- **A tension in our design:** the two trials that compared kinds of social game found competition did most, and support alone did least. Our game ranks no member against another: it rewards showing up, and the brief asks us to avoid shame and pressure. The shared streak is closest to their "collaboration" arm, whose effect faded once the game stopped.

## 7. What would prove it

A pilot with real members and a comparison group: half get the companion speaking first, half get the same app without it.

- **Outcomes over 12 weeks:** the weekly dose met, steps against each member's own baseline before joining, and the feeling scores.
- **In aggregate only,** with the member's consent and a legal basis, as section 14 of `companion.md` says.
- **Alan is placed to run it:** it already has members and their step data.

## 8. For the pitch

Say it in this order.

1. The effect is borrowed from published trials: company keeps people going, and going keeps back pain and low mood away.
2. Our data shows the mechanism runs and the detection works: 62% of low weeks are caught by Wednesday.
3. A pilot is how Alan would find out, and here is its design.

Do not claim that the slow-start card rescues a week, or any effect on heart rate, sleep, pain or friendship. The data shows none of these.

## 9. How to run it again

The event study is `impact.py`, a reference script like `early.py`: kept on Alex's Mac, never committed (`thryve-plan.md`, section 3). It takes the dataset folder and `fixtures/timetable.json`, and prints totals only.
