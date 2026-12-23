# AI ladder measurement

```sh
node tools/ladder/measure.mjs            # 20,000 matches per row, seed 1 (several minutes)
node tools/ladder/measure.mjs 2000 7     # quicker, another seed
```

Needs Node 22.18 or later. It plays solo matches with the app's own code (`matchLoopReducer`, `aiAnswer`, `randomTarget`, `averageBpmFromTaps`, `recordMatch`, `isTierUnlocked`), so a change to the AI's numbers shows up on the next run. The same seed gives the same tables. It changes nothing in the app and no gate runs it.

## Reading the tables

- **Wins** and **Wins with Second Wind**: the same matches, before and after a revive. The gap is how often Second Wind turns a defeat into a win. It is taken every time it is offered, as if an ad could always play.
- **Rounds** and the two last columns stop at the first defeat, before any revive.
- **Matches to a first win**: a first win opens the next tier. Counted for a tenth as many players as there are matches, up to 1,000 matches each, and within one mode. In the app a win in either mode counts, so a player can unlock through the easier one.
- **Won by whoever took round 1**: a sign of luck only when the sides are evenly matched. A high share in a one-sided pairing is skill.
- **Won by the less accurate side**: the winner missed by more BPM over the whole match. Matches with equal totals are left out.
- **Average miss**: how far an answer lands from the target, as a share of it. A player whose average miss is below a tier's break-even line is ahead of that tier. The line comes from a fifth of the matches, so trust it to about 0.2 points on a full run.
- At 20,000 matches a win rate near 50% is good to about 0.7 points.

## The players

They are models, not recordings. Each error is a share of the tempo, drawn afresh every round. Tempo errors follow a normal curve on a logarithmic scale; gaps between taps follow a plain one. Sizes below are average errors unless marked as spread (one standard deviation).

| Player      | Guess mode                                | Tap mode: the tempo in their head      | Tap mode: spread of one gap between taps |
| ----------- | ----------------------------------------- | -------------------------------------- | ---------------------------------------- |
| Beginner    | 15.8%: twice Untrained (assumed)          | spread 21.8%, from non-musicians [2]   | 6%: non-musicians [4]                    |
| Untrained   | 7.91%: untrained listeners [1]            | spread 16.3%, from musicians [2]       | 6%: non-musicians [4]                    |
| Practised   | 7.57% below 120 BPM, 3.1% above: DJs [1]  | spread 7.4%, from remembered songs [3] | 5%: musicians [4]                        |
| Drummer     | 3.84%: percussionists [1]                 | 3.84%: the same (assumed)              | 5%: musicians [4]                        |
| Very steady | 2% (assumed, better than any group found) | 2% (assumed)                           | 3% (assumed)                             |

1. [Foster, Beffa & Lehmann 2021](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2021.709979/full): people heard a metronome at 80 to 160 BPM and typed the tempo. The errors for untrained listeners and percussionists are for 120 to 139 BPM and are used here at every tempo. For the DJs, 3.1% is their best range (120 to 139 BPM), used here from 120 up, and 7.57% is the middle of their figures for 80 to 99 and 100 to 119 BPM.
2. [Gratton, Brandimonte & Bruno 2016](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0163558): people saw a label for one of seven learned tempos, 71 to 143 BPM, and tapped it. Tapped and true tempo correlated at .73 (non-musicians) and .82 (musicians), and the groups didn't differ reliably, so the two serve here as a wide and a narrow case. The spreads are worked out from those correlations, assuming evenly spaced tempos and no other error.
3. [Levitin & Cook 1996](https://www.researchgate.net/publication/226436387_Memory_for_musical_tempo_Additional_evidence_that_auditory_memory_is_absolute): 72% of sung versions of well-known songs were within 8% of the true tempo.
4. [Ziane et al. 2026](https://dallabella-lab.ca/wp-content/uploads/2026/04/Ziane-2026-Ann-NY-Acad-Sci-From-Finger-Taps-to-Footsteps-Gait-as-a-Model-for-Investigating-and-Training-Rhythmic.pdf), a review: gaps between taps vary by about 5% in musicians and 6% in non-musicians.

These figures were read from abstracts and search excerpts, not from the full papers.

## What it can't tell you

- Nobody has played these matches. Real players improve, because every round shows them the target, and they can also use a metronome.
- Each row is one average player, not a group. In a real group some people are better than the average and some worse, so underdogs as a group win more than their row says and favourites less.
- About half the game's targets (40 to 200 BPM) lie outside the tempos those studies used. The DJs did worse at slower tempos, so the players whose one figure is used everywhere are probably flattered there. Answers at half or double the tempo aren't modelled.
- Tap mode is the weaker half: no source found gives an average error for tapping a tempo from its number.
- Tap mode is probably a little too hard here, for two reasons. The studies behind the tempo in the player's head measured tapping or singing, so some hand wobble is already in their figures and is counted twice. And real tappers partly correct a late tap with the next one, where each gap here varies on its own.
- The number of taps is copied from the app by hand, so change `TAPS` if the app's `BEATS` changes.
