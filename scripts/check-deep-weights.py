"""Plays the engine's weights against others on every ruleset: pairs of games from the same random start, colours swapped.

    python3 scripts/check-deep-weights.py --pairs 200 --nodes 3000 [--against old|weights.rs] [--only id,id] [--out file]
"""
import argparse, importlib, json, os, random, re, subprocess
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ap = argparse.ArgumentParser()
ap.add_argument('--pairs', type=int, default=200)
ap.add_argument('--nodes', type=int, default=3000)
ap.add_argument('--seed', type=int, default=900)
ap.add_argument('--workers', type=int, default=3)
ap.add_argument('--against', default='old')
ap.add_argument('--only', default='')
ap.add_argument('--mixes', type=int, default=0, help='random combinations of switches in place of the named rulesets')
ap.add_argument('--out')
ap.add_argument('--lab', default=os.path.join(ROOT, 'engine-deep/target/release/lab'))
a = ap.parse_args()
sets = [l.split() for l in subprocess.check_output(['node', os.path.join(ROOT, 'scripts/engine-rulesets.js')], text=True).splitlines()]
if a.mixes:
    mix = importlib.import_module('measure-rule-mixes')
    sets = [['+'.join(m), *mix.codes(m)] for m in random.Random(a.seed).sample(list(mix.mixes()), a.mixes)]
if a.only: sets = [s for s in sets if s[0] in a.only.split(',')]

# Another version of weights.rs: add up the rows this ruleset uses, as `weigh` does.
rows = os.path.exists(a.against) and [[int(x) for x in re.findall(r'-?\d+', r)] for r in re.findall(r'\[([-\d, ]+)\],', open(a.against).read())]
def other(s):
    if not rows: return a.against
    traits = subprocess.check_output([a.lab, 'data', *s[1:], '1', '0', '0', '1'], text=True).split()[1:]
    return ','.join(str(sum(c)) for c in zip(*(r for r, on in zip(rows, traits) if on == '1')))

def play(s):
    out = subprocess.check_output([a.lab, 'match', *s[1:], str(a.nodes), str(a.pairs), '4', str(a.seed), '-', other(s)], text=True)
    return s[0], [int(x) for x in out.split()]
with ThreadPoolExecutor(a.workers) as pool: results = dict(pool.map(play, sets))
share = lambda r: 100 * (r[0] + r[2] / 2) / sum(r)
for name, r in sorted(results.items(), key=lambda x: share(x[1])):
    print(f'{name:50} {r[0]:4} won {r[1]:4} lost {r[2]:4} drawn  {share(r):5.1f}%')
total = [sum(r[i] for r in results.values()) for i in range(3)]
print(f'all: {total} {share(total):.1f}%')
if a.out: json.dump({'pairs': a.pairs, 'nodes': a.nodes, 'against': a.against, 'results': results}, open(a.out, 'w'), indent=1)
