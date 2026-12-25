"""Plays every combination of the rule switches, bot against itself at one level, and keeps the fair ones.

    python3 scripts/measure-rule-mixes.py --games 100 --level 8 --out research/rule-mixes-v1/screen.jsonl
    python3 scripts/measure-rule-mixes.py --from screen.jsonl --band 40,60 --games 400 --seed 2 --out confirm.jsonl

A mix that is clearly unfair or drawn is dropped before its last game. A run that is stopped goes on where it left off. Kings and the next two actions are random, so games differ.
"""
import argparse, itertools, json, os, re, subprocess, threading, time
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
TURN = {'one': (0, 0), 'two': (8, 2), 'two-different': (8 | 4096, 2)}
CAPTURE = {'return': 0, 'keep': 1, 'gone': 2, 'turn': 3, 'shove': 4}
DROPS = {'quiet': (0, 0), 'check': (1, 1 << 14), 'mate': (1, 0)}
GOAL = {'mate': 0, 'crossing': 2048, 'line': 2, 'crossing+line': 2050}
START = {'kings': 0, 'army': 16}
BALANCE = {'none': 0, 'black-king-first': 256, 'black-draws': 1024}

def mixes():
    for turn, capture, drops, goal, start, balance in itertools.product(TURN, CAPTURE, DROPS, GOAL, START, BALANCE):
        if start == 'army' and 'line' in goal: continue          # the home row is a line before play starts
        if balance == 'black-draws' and turn != 'one': continue  # two actions a turn hardly ever draws
        yield turn, capture, drops, goal, start, balance

def codes(mix):
    turn, capture, drops, goal, start, balance = mix
    flags = TURN[turn][0] | DROPS[drops][0] | GOAL[goal] | START[start] | BALANCE[balance]
    return [str(CAPTURE[capture]), str(flags), f'{TURN[turn][1]}:{DROPS[drops][1]}:6']

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--games', type=int, default=100)
    ap.add_argument('--level', type=int, default=8)
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--block', type=int, default=20, help='games between looks at whether a mix is already out')
    ap.add_argument('--stride', type=int, default=1, help='every nth mix, to time a run')
    ap.add_argument('--from', dest='source')
    ap.add_argument('--band', default='0,100', help='White\'s share in the source, draws counted as half')
    ap.add_argument('--drawn', type=float, default=100, help='most draws in the source, in percent')
    ap.add_argument('--actions', type=int, default=999, help='the longest typical game in the source')
    ap.add_argument('--out')
    ap.add_argument('--lab', default=os.path.join(ROOT, 'engine-deep/target/release/lab'))
    a = ap.parse_args()
    if a.source:
        low, high = map(float, a.band.split(','))
        rows = [json.loads(l) for l in open(a.source)]
        todo = [tuple(r['mix']) for r in sorted(rows, key=lambda r: r['seconds']) if r['actions'] <= a.actions and 100 * r['won'][2] / sum(r['won']) <= a.drawn and low <= 100 * (r['won'][0] + r['won'][2] / 2) / sum(r['won']) <= high]
    else: todo = list(mixes())
    done = {tuple(json.loads(l)['mix']) for l in open(a.out)} if a.out and os.path.exists(a.out) else set()
    todo = [m for m in todo[::a.stride] if m not in done]
    lock = threading.Lock()
    def play(mix):
        won, plies, ends, t = [0, 0, 0], [], {}, time.time()
        for block in range(a.games // a.block):
            out = subprocess.check_output([a.lab, 'play', *codes(mix), str(a.level), str(a.block), '2', str(a.seed * 1000 + block)], text=True)
            won = [x + int(y) for x, y in zip(won, re.search(r'W (\d+) B (\d+) draw (\d+)', out).groups())]
            plies.append(int(re.search(r'plies (\d+)', out)[1]))
            for k, v in json.loads(re.search(r'\{.*\}', out)[0]).items(): ends[k] = ends.get(k, 0) + v
            n = sum(won)
            # Out once 40-60 is over 2.6 standard errors away, or over half the games are drawn beyond doubt.
            out_of_reach = abs((won[0] + won[2] / 2) / n - .5) > .1 + 2.6 * .5 / n ** .5 or won[2] / n > .5 + 2.6 * .5 / n ** .5
            if n >= 40 and out_of_reach: break
        row = {'mix': mix, 'level': a.level, 'won': won, 'actions': round(sum(plies) / len(plies)), 'ends': ends, 'seconds': round(time.time() - t, 1)}
        with lock:
            if a.out: open(a.out, 'a').write(json.dumps(row) + '\n')
            else: print(json.dumps(row), flush=True)
    with ThreadPoolExecutor(a.workers) as pool: list(pool.map(play, todo))
