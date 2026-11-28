# Product

<!-- impeccable:product-schema 1 -->

## Platform

ios

## Users

A member who has finished Alan's two-week back programme and wants to keep moving, with friends, at real sessions near her (the demo's Sophie, with her friends Marc and Léa). Confirmed by Alex on 28 Nov 2026: the phone pages are designed first for the hackathon judges watching the live demo, so each page must read in a few seconds on a phone held up or mirrored. Daily-use depth comes second.

## Product Purpose

Move Together is what comes after the back programme. A small companion speaks first at the right moment, proposes a real session inside her approved plan (ideally one a friend is going to), books on a yes, asks how it went and remembers. Friends check in together at the club, which grows a shared streak and earns Berries. Success on the day: the jury sees a working companion over time (the Mo challenge) and a prevention game people want to return to without shame or pressure (the Play challenge).

## Positioning

Showing up together is the mechanic: a pair's streak and multiplier grow only when both friends scan each other at the session, and a paused week loses nothing. Her reasons and health details stay in a private store that no friend, club or clinician route can reach.

## Operating Context

A live demo on three iPhones, stepped with a demo clock through three weeks of Sophie's story, in front of six Alan judges. The moment the swipe pages must make unforgettable (confirmed by Alex): showing up together.

## Capabilities and Constraints

- Three top-level pages, swiped left and right: Companion, Home, Feed. Detail screens (sessions, confirm, check-in, profile, memory, actions, mandate) are pushed.
- Expo development builds on cabled phones: no new native module without a rebuild. Pages poll every 2 seconds.
- Fixed sentences (the doctor line, help lines, the companion's limits, the prototype notice) are shown in full, never reworded.
- Tone rules from the specs: no countdowns or "spots left", no ranking of friends, a paused streak is two bars and never a broken flame, saying no is as easy as saying yes, errors are never red.
- Richer feed event cards with images are coming from the team (stated by Alex on 28 Nov); the feed must be ready to carry them.
- The feed item today is text only (`kind`, `audience`, `text`).

## Brand Commitments

- The name Move Together, Berries as the currency, and the team's own mascot (six moods, by Kyrylo), never Alan's mascot.
- The visual look is open (confirmed by Alex on 28 Nov): Kyrylo's "style B on Alan's palette" may be replaced.

## Evidence on Hand

- Mascot pictures: `apps/mobile/assets/images/mascot/` (idle, sporty, tired, resting, happy, calm; card and corner sizes).
- Demo cast and made-up clubs and sessions in the seed and `packs/move-together/fixtures/`.
- No photographs of people, clubs or sessions exist yet. Do not invent real club names, addresses, prices or clinical claims.

## Product Principles

1. Together is the unit: show pairs and shared moments before solo numbers.
2. The companion speaks first, then gets out of the way.
3. Privacy is visible on the screen, in plain words.
4. Rest is safe: nothing shames, counts down or ranks.
5. One clear idea per page, readable from the audience.

## Accessibility & Inclusion

Warm orange instead of red for alerts and recording; Reduce Motion is honoured; 44 pt touch targets.
