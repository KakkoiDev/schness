# Every combination of rule switches

One line a mix, from `scripts/measure-rule-mixes.py`. `mix` is turn, capture, drops, goal, start and balance; `won` is
White, Black, drawn; `ends` says how games ended. Kings and the next two actions are random, every later action is the
bot's. A mix is dropped from 40 games on once it is clearly out of 40 to 60, or clearly drawn half the time.

- `level-6.jsonl`: every mix, up to 100 games.
- `level-8.jsonl`: the 173 with White at 35 to 65%, at most 35% drawn and at most 60 actions. "Black places a king
  first" is left out: kings are random here, so it is the same game as the mix without it.

`node scripts/write-mix-results.js <files, weakest first>` puts them on the page.
