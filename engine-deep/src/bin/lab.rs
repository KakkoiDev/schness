//! Native self-play for measuring rules and evaluation weights.
//!   lab play <capture> <flags> <tempo> <depth> <games> <random actions> <seed> [noise per mille]
//!   lab match <capture> <flags> <tempo> <nodes> <pairs> <random actions> <seed> <weights A> <weights B> [nodes B]
//!   Prints wins, losses and draws of A; weights "-" are the engine's own, "old" those before 2026-12-25.
//!   lab data <capture> <flags> <tempo> <nodes> <games> <random actions> <seed> [noise per mille]
//!   Quiet positions of self-play for `scripts/tune-deep-weights.py`: result for the side to move, then features.
//!   lab ladder <capture> <flags> <tempo> <level> <pairs> <random actions> <seed> [other level]
//!   Level N searches N actions deep. Plays it against the level below, or the one given.
//! Codes are those of `Rules::from_codes`; weights are comma-separated, "-" for the default.
use schness_deep::position::*;
use schness_deep::search::*;
use std::collections::{BTreeMap, HashMap};
use std::io::Write;

struct Random(u64);
impl Random {
    fn below(&mut self, n: usize) -> usize {
        self.0 = self.0.wrapping_add(0x9e3779b97f4a7c15);
        (mix(self.0) % n as u64) as usize
    }
}
fn still() -> f64 { 0.0 }

struct Played { winner: Option<usize>, why: &'static str, plies: usize, nodes: [Vec<u64>; 2] }

/// With `fresh`, a side forgets its earlier searches before each action, as the app's levels do.
fn game(sides: &mut [Search; 2], fresh: bool, limits: impl Fn(usize) -> Limits, opening: usize, noise: usize, random: &mut Random) -> Played {
    watched(sides, fresh, limits, opening, noise, random, |_, _| {})
}
fn watched(sides: &mut [Search; 2], fresh: bool, limits: impl Fn(usize) -> Limits, opening: usize, noise: usize, random: &mut Random, mut each: impl FnMut(&Position, &Found)) -> Played {
    let mut p = Position::first(&sides[0].rules);
    let mut seen: HashMap<u64, u32> = HashMap::new();
    let mut nodes = [Vec::new(), Vec::new()];
    for s in sides.iter_mut() { s.clear(); }
    for plies in 0..300 {
        let here = p.key();
        let repeats = if p.playing() { let n = seen.entry(here).or_insert(0); *n += 1; *n } else { 0 };
        match sides[0].outcome(&p, repeats) {
            Some(Outcome::Win(w, why)) => return Played { winner: Some(w), why, plies, nodes },
            Some(Outcome::Draw(why)) => return Played { winner: None, why, plies, nodes },
            None => {}
        }
        let legal = p.legal(&sides[0].rules);
        let m = if plies < 2 + opening || random.below(1000) < noise { legal.list[random.below(legal.n)] } else {
            let s = &mut sides[p.turn];
            if fresh { s.clear(); }
            // The search path already holds the current position once.
            s.past = seen.iter().map(|(&k, &n)| (k, n - (k == here) as u32)).filter(|x| x.1 > 0).collect();
            let found = s.think(&p, limits(p.turn));
            each(&p, &found);
            nodes[p.turn].push(found.nodes);
            found.best
        };
        p = p.play(m, &sides[0].rules);
    }
    Played { winner: None, why: "cap", plies: 300, nodes }
}
fn weights(text: &str, rules: &Rules) -> Weights {
    let mut w = if text == "old" { OLD_WEIGHTS } else { weigh(rules) };
    if text != "old" && text != "-" { for (i, v) in text.split(',').enumerate() { w[i] = v.parse().unwrap(); } }
    w
}
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let n = |i: usize| a[i].parse::<usize>().unwrap();
    // The third argument is the tempo, optionally followed by the drop limits and the reserve size: 0:16:6.
    let mut more = a[3].split(':').map(|x| x.parse::<u32>().unwrap());
    let (tempo, limits, capacity) = (more.next().unwrap(), more.next().unwrap_or(0), more.next().unwrap_or(6));
    let rules = Rules::from_codes(n(1) as u32, n(2) as u32, tempo, limits, capacity);
    let mut random = Random(n(7) as u64 * 1_000_003);
    let mut sides = [Search::sized(rules, still, 15), Search::sized(rules, still, 15)];
    if a[0] == "play" {
        let (depth, games) = (n(4) as i32, n(5));
        let noise = a.get(8).map_or(0, |x| x.parse().unwrap());
        let (mut won, mut why, mut plies) = ([0usize; 3], BTreeMap::new(), Vec::new());
        for _ in 0..games {
            let g = game(&mut sides, false, |_| Limits { depth, nodes: 0, deadline: 1.0 }, n(6), noise, &mut random);
            let slot = g.winner.unwrap_or(2);
            won[slot] += 1;
            *why.entry(format!("{}{}", ["W ", "B ", ""][slot], g.why)).or_insert(0) += 1;
            plies.push(g.plies);
        }
        plies.sort();
        let decided = (won[0] + won[1]).max(1);
        println!("rules {} depth {} random {} | games {} W {} B {} draw {} | White share {:.1}% drawn {:.1}% | plies {} p90 {} | {:?}", a[1..4].join(" "), depth, n(6),
            games, won[0], won[1], won[2], 100.0 * won[0] as f64 / decided as f64, 100.0 * won[2] as f64 / games as f64, plies[games / 2], plies[games * 9 / 10], why);
    } else if a[0] == "data" {
        let noise = a.get(8).map_or(0, |x| x.parse().unwrap());
        let mut text = std::io::BufWriter::new(std::io::stdout());
        println!("traits {}", traits(&rules).map(|x| (x as u8).to_string()).join(" "));
        for number in 0..n(5) {
            let mut rows: Vec<(usize, [i32; FEATURES])> = Vec::new();
            let g = watched(&mut sides, false, |_| Limits { depth: 40, nodes: n(4) as u64, deadline: 1.0 }, n(6), noise, &mut random, |p, found| {
                if p.phase < SETUP || p.in_check(p.turn) || p.victim(found.best) != 0 || found.score.abs() >= WON { return; }
                let f = features(p, &rules);
                let mut row = [0; FEATURES];
                for i in 0..FEATURES { row[i] = f[p.turn][i] - f[1 - p.turn][i]; }
                row[14] = 1;
                row[21] = p.more as i32;
                rows.push((p.turn, row));
            });
            for (turn, row) in rows {
                let result = match g.winner { None => 1, Some(w) if w == turn => 2, _ => 0 };
                writeln!(text, "{number} {result} {}", row.map(|x| x.to_string()).join(" ")).unwrap();
            }
        }
    } else if a[0] == "ladder" {
        let (level, pairs) = (n(4) as i32, n(5));
        let below = a.get(8).map_or(level - 1, |x| x.parse().unwrap());
        // Rows: playing White, playing Black. Columns: won, lost, drawn.
        let (mut score, mut cost) = ([[0usize; 3]; 2], Vec::new());
        for pair in 0..pairs {
            for side in 0..2 {
                let mut same = Random(n(7) as u64 * 1_000_003 + pair as u64 * 7919);
                let depth = |turn| if turn == side { level } else { below };
                let mut g = game(&mut sides, true, |turn| Limits { depth: depth(turn), nodes: 0, deadline: 1.0 }, n(6), 0, &mut same);
                score[side][match g.winner { None => 2, Some(w) => (w != side) as usize }] += 1;
                cost.append(&mut g.nodes[side]);
            }
        }
        cost.sort();
        let at = |per_mille: usize| cost[(cost.len() - 1) * per_mille / 1000];
        println!("{} | level {level} against {below} | White {:?} Black {:?} | nodes per action: median {} p99 {} most {}", a[1..4].join(" "), score[0], score[1], at(500), at(990), at(1000));
    } else {
        let (nodes, pairs) = (n(4) as u64, n(5));
        let other = a.get(10).map_or(nodes, |x| x.parse().unwrap());
        let pick = [weights(&a[8], &rules), weights(&a[9], &rules)];
        let (mut win, mut loss, mut draw) = (0, 0, 0);
        for pair in 0..pairs {
            for first in 0..2 {
                let mut same = Random(n(7) as u64 * 1_000_003 + pair as u64 * 7919);
                sides[0].weights = pick[first];
                sides[1].weights = pick[1 - first];
                match game(&mut sides, false, |turn| Limits { depth: 40, nodes: if turn == first { nodes } else { other }, deadline: 1.0 }, n(6), 0, &mut same).winner {
                    None => draw += 1,
                    Some(w) if w == first => win += 1,
                    _ => loss += 1,
                }
            }
        }
        println!("{win} {loss} {draw}");
    }
}
