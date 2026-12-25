# Every combination of rule switches

One line a mix, from `scripts/measure-rule-mixes.py`. `mix` is turn, capture, drops, goal, start and balance; `won` is
White, Black, drawn; `ends` says how games ended. Kings and the next two actions are random, every later action is the
bot's. A mix is dropped from 40 games on once it is clearly out of 40 to 60, or clearly drawn half the time.

- `level-6.jsonl`: every mix, up to 100 games.

`node scripts/write-mix-results.js <files, weakest first>` puts them on the page.
