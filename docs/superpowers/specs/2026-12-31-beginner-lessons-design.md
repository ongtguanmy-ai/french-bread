# Beginner lessons: design

**Status:** approved in conversation, 31 December 2026.

**Why:** a person with no French opened the app and could not start. Every practice card asked for a sentence that had never been taught, and the first one was a full café order.

**Goal:** someone with no French opens the app, taps one button, and can say something useful a few minutes later.

## What it does
- **Home** shows eight short lessons and one main button, always the next step.
- **Each lesson** has 5 or 6 phrases, taught two at a time: *Listen* (nothing to answer), *Repeat* (slow, then normal), *Recognise* (hear it, pick the meaning), *Say it* (see the English, say the French, check). A miss comes back later in the same lesson.
- **Long sentences are built from pieces:** *un café*, then *un café, s'il vous plaît*, then the full order.
- **Path:** first words, getting unstuck, bakery, bistro, metro, shops and museums, hotel, small talk. Lessons are never locked.
- **Daily practice** is revision: only phrases already met. Once all eight lessons are done it also brings in new lines, each shown and played before it is asked for.
- **Explore** (`#/explore`) holds the six scenes and the replies mix, unchanged. Home cannot hold both lists on one phone screen.
- **Progress:** `lessons: { l1: <day> }` is added to `frb1-state`. Older saves and backup codes stay valid.
- **Audio:** 12 new `ls_*` clips in the traveller voice, since they are all things the learner says.

## Not included
Locks, points, streaks, grammar lessons, or resuming part-way through a lesson.

## Approaches
| Approach | Trade-off | Decision |
|---|---|---|
| Lessons that teach, then test | New content and one new screen | **Chosen by user** |
| A "how to use this app" guide | Quick, but teaches no French | Rejected |
| Show the answer first on current cards | Quick, but starts with long sentences in no helpful order | Rejected |

## Tests
Every lesson phrase exists, has a clip and is taught before it is tested; daily practice never asks for an unmet line; old backups restore; a whole lesson runs in the browser with no scrolling on a phone.

## Update: 19 lessons
Eleven more lessons (`l9` to `l19`), approved by the user on condition that no new audio was made. They use every remaining recording except *Je viens de Londres*.
- **Parts:** Home shows one part at a time (Basics, Out & about, Going further) so it still fits one phone screen. Lesson ids are permanent; the number shown is the position in the path.
- **What Parisians say:** replies are heard and recognised twice, never spoken, and show a possible answer. They count towards "caught".
- **Sounds:** two lessons reuse the crib recordings, with a one-line tip.
