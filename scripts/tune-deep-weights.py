"""Fits the deep engine's evaluation weights to its own games, for every ruleset at once.

Each ruleset's weights are a sum: one row for every ruleset, plus one for each switch it uses (`traits` in
engine-deep/src/search.rs). So a ruleset nobody has tuned still gets weights. A row moves away from its present
value only as far as the games insist.

    cargo build --release --locked --manifest-path engine-deep/Cargo.toml --bin lab
    python3 scripts/tune-deep-weights.py --games 1500 --seed 1 [--without id,id] [--write]
"""
import argparse, importlib, os, random, re, subprocess
from concurrent.futures import ThreadPoolExecutor
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
TABLE = os.path.join(ROOT, 'engine-deep/src/weights.rs')
ap = argparse.ArgumentParser()
ap.add_argument('--games', type=int, default=1500)
ap.add_argument('--nodes', type=int, default=1000)
ap.add_argument('--seed', type=int, default=1)
ap.add_argument('--workers', type=int, default=3)
ap.add_argument('--ridge', type=float, default=30)
ap.add_argument('--mixes', type=int, default=0, help='also learn from this many random combinations of switches')
ap.add_argument('--without', default='')
ap.add_argument('--lab', default=os.path.join(ROOT, 'engine-deep/target/release/lab'))
ap.add_argument('--write', action='store_true')
a = ap.parse_args()

sets = [l.split() for l in subprocess.check_output(['node', os.path.join(ROOT, 'scripts/engine-rulesets.js')], text=True).splitlines()]
sets = [s for s in sets if s[0] not in a.without.split(',')]
if a.mixes:
    mix = importlib.import_module('measure-rule-mixes')
    sets += [['+'.join(m), *mix.codes(m)] for m in random.Random(a.seed).sample(list(mix.mixes()), a.mixes)]
now = np.array([[int(x) for x in re.findall(r'-?\d+', r)] for r in re.findall(r'\[([-\d, ]+)\],', open(TABLE).read())], float)

def play(s):
    out = subprocess.check_output([a.lab, 'data', *s[1:], str(a.nodes), str(a.games), '4', str(a.seed), '30'], text=True)
    head, body = out.split('\n', 1)
    d = np.array(body.split(), np.int32).reshape(-1, now.shape[1] + 2)
    # Every fifth game is held out. Positions of one game share a result, so each game weighs the same.
    game, y, x = d[:, 0], d[:, 1] / 2, d[:, 2:].astype(float)
    share = (1 / np.maximum(np.bincount(game), 1))[game] * 10
    return s[0], np.array(head.split()[1:], float), x, y, share, game % 5 == 0

with ThreadPoolExecutor(a.workers) as pool: data = list(pool.map(play, sets))
sigmoid = lambda z: 1 / (1 + np.exp(-np.clip(z, -30, 30)))
def loss(z, y, w): p = np.clip(sigmoid(z), 1e-6, 1 - 1e-6); return -(w * (y * np.log(p) + (1 - y) * np.log(1 - p))).sum() / w.sum()

# The scale turns points into chances. Take the one that suits the present weights, and keep it.
scales = np.arange(150, 1500, 25)
scale = min(scales, key=lambda k: sum(loss(x @ (t @ now) / k, y, w) for _, t, x, y, w, _ in data))
features = now.shape[1]
prior, table = now.flatten() / scale, now.flatten() / scale
unit = np.tile(np.maximum(np.sqrt(np.mean([(x ** 2).mean(0) for _, _, x, _, _, _ in data], 0)), .05), len(now))
pull = a.ridge * unit ** 2 * np.repeat([.1] + [1] * (len(now) - 1), features)
for _ in range(12):
    gradient, curve = -pull * (table - prior), np.diag(pull)
    for _, t, x, y, w, held in data:
        x, y, w = x[~held], y[~held], w[~held]
        p = sigmoid(x @ (t @ table.reshape(now.shape)))
        g, h = x.T @ (w * (y - p)), (x * (w * p * (1 - p))[:, None]).T @ x
        gradient += np.kron(t, g); curve += np.kron(np.outer(t, t), h)
    table = table + np.linalg.solve(curve, gradient)
fitted = np.rint(table.reshape(now.shape) * scale).astype(int)
print('scale', scale)
for name, t, x, y, w, held in data:
    old, new = (loss(x[held] @ (t @ k) / scale, y[held], w[held]) for k in (now, fitted))
    print(f'{name:28} {len(x):7} positions, held-out error {old:.4f} -> {new:.4f}')
print(fitted)
if a.write:
    text = '//! Written by `scripts/tune-deep-weights.py`. Columns: `OLD_WEIGHTS` in search.rs. Rows: `traits`.\n'
    open(TABLE, 'w').write(text + f'pub const TABLE: [[i32; {features}]; {len(now)}] = [\n' + ''.join('    [' + ', '.join(map(str, r)) + '],\n' for r in fitted) + '];\n')
