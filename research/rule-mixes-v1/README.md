# Every combination of rule switches

One line a mix, from `scripts/measure-rule-mixes.py`. `mix` is turn, capture, drops, goal, start and balance; `won` is
White, Black, drawn; `ends` says how games ended. Kings and the next two actions are random, every later action is the
bot's. A mix is dropped from 40 games on once it is clearly out of 40 to 60, or clearly drawn half the time.

- `level-6.jsonl`: every mix, up to 100 games.
- `level-8.jsonl`: the 173 with White at 35 to 65%, at most 35% drawn and at most 60 actions. "Black places a king
  first" is left out: kings are random here, so it is the same game as the mix without it.
- `kings-level-6.json`: 66 mixes from `scripts/measure-king-starts.js`, both king orders. `white` holds White's score
  for each placement, `best` the one two good players reach, `again` 200 new games from it.
- `level-8-confirm.jsonl`: 400 new games (`--seed 2`) for the 21 mixes within about 4 points of even there.
- `kings-level-8.json`: the king check again for the 16 that stayed at 45 to 55%.

`node scripts/write-mix-results.js <files, weakest first>` puts them on the page.
