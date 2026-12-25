//! Proves forced mates where a turn is two actions, for the puzzles.
//!   mates <deepest> <threads> <capture> <flags> <tempo> <limits> <capacity> < positions   (the codes are in the README)
//! A position is 23 numbers: the squares as in `wasm.rs`, the reserves R B N of White then Black, and who
//! is to move with both actions left. For each one, in order, it prints `0` for no mate within `deepest`
//! actions, or the depth and one line of play for every first action that mates in time: `m4-7` moves,
//! `d1-7` drops a rook, bishop (2) or knight (3). Repetition cannot occur: along these lines the mate comes
//! closer with every action of the attacker, so no position returns. A mate also prints `0` if the attacker could
//! win as fast without mating: the puzzle would refuse a move that wins.
use schness_deep::position::*;
use std::collections::HashMap;
use std::hash::{BuildHasherDefault, Hasher};
use std::io::Read;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

/// Position keys are already well mixed.
#[derive(Default)]
struct Same(u64);
impl Hasher for Same {
    fn finish(&self) -> u64 { self.0 }
    fn write(&mut self, _: &[u8]) { unreachable!() }
    fn write_u64(&mut self, value: u64) { self.0 = value; }
}

struct Proof {
    rules: Rules,
    attacker: usize,
    /// Whether any win counts, or only mate.
    any: bool,
    /// For each position: the fewest actions proved enough, and the most proved too few.
    known: HashMap<u64, (i8, i8), BuildHasherDefault<Same>>,
}

impl Proof {
    /// Whether the attacker mates within `actions` more of their own actions, whatever the defence does.
    fn forces(&mut self, p: &Position, actions: i8) -> bool {
        if let Some((winner, _)) = p.arrived(&self.rules) { return self.any && winner == self.attacker; }
        if actions == 0 { return p.turn != self.attacker && p.in_check(p.turn) && p.legal(&self.rules).n == 0; }
        let place = Position::key(p);
        let (enough, short) = *self.known.get(&place).unwrap_or(&(i8::MAX, -1));
        if actions >= enough { return true; }
        if actions <= short { return false; }
        let (moves, rules) = (p.legal(&self.rules), self.rules);
        let answer = if moves.n == 0 { p.turn != self.attacker && p.in_check(p.turn) }
            else if p.turn == self.attacker { moves.all().iter().any(|&m| self.forces(&p.play(m, &rules), actions - 1)) }
            else { moves.all().iter().all(|&m| self.forces(&p.play(m, &rules), actions)) };
        let bounds = self.known.entry(place).or_insert((i8::MAX, -1));
        if answer { bounds.0 = bounds.0.min(actions); } else { bounds.1 = bounds.1.max(actions); }
        answer
    }

    /// Every action that wins in `actions`.
    fn winning(&mut self, p: &Position, actions: i8) -> Vec<Move> {
        let rules = self.rules;
        p.legal(&rules).all().iter().copied().filter(|&m| self.forces(&p.play(m, &rules), actions - 1)).collect()
    }

    /// The attacker plays an action that still mates in time, the defence one that cannot be mated sooner.
    fn line(&mut self, root: &Position, first: Move, mate: i8, any: &mut Proof) -> Option<String> {
        let rules = self.rules;
        let (mut p, mut left, mut text) = (root.play(first, &rules), mate - 1, name(first));
        loop {
            let moves = p.legal(&rules);
            if moves.n == 0 { return Some(text); }
            let chosen = if p.turn == self.attacker {
                let mating = self.winning(&p, left);
                if any.winning(&p, left).len() > mating.len() { return None; }
                left -= 1;
                mating[0]
            } else {
                moves.all().iter().copied().find(|&m| !self.forces(&p.play(m, &rules), left - 1)).unwrap_or(moves.list[0])
            };
            text = text + "," + &name(chosen);
            p = p.play(chosen, &rules);
        }
    }
}

fn name(m: Move) -> String {
    if m.from() == 16 { format!("d{}-{}", m.piece(), m.to()) } else { format!("m{}-{}", m.from(), m.to()) }
}

fn solve(p: &Position, deepest: i8, rules: Rules) -> String {
    let proof = |any| Proof { rules, attacker: p.turn, any, known: HashMap::default() };
    let (mut proof, mut any) = (proof(false), proof(true));
    for mate in 1..=deepest {
        let first = proof.winning(p, mate);
        if any.winning(p, mate).len() > first.len() { break; }
        if first.is_empty() { continue; }
        let lines: Option<Vec<String>> = first.iter().map(|&m| proof.line(p, m, mate, &mut any)).collect();
        return lines.map_or("0".into(), |lines| format!("{mate} {}", lines.join(" ")));
    }
    "0".into()
}

fn read(text: &str) -> Position {
    let n: Vec<usize> = text.split_whitespace().map(|x| x.parse().expect("a number")).collect();
    let mut p = Position { bank: [[0; 4]; 2], turn: n[22], phase: PLAY, more: 1, ..Position::start() };
    for (square, &code) in n[..16].iter().enumerate().filter(|(_, &code)| code > 0) {
        p.pieces[(code - 1) / 4][(code - 1) % 4] |= 1 << square;
        p.all[(code - 1) / 4] |= 1 << square;
    }
    for i in 0..6 { p.bank[i / 3][i % 3 + 1] = n[16 + i] as u8; }
    p
}

fn main() {
    let args: Vec<usize> = std::env::args().skip(1).map(|x| x.parse().expect("a number")).collect();
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input).unwrap();
    init();
    let codes: Vec<u32> = args[2..].iter().map(|&x| x as u32).collect();
    let rules = Rules::from_codes(codes[0], codes[1], codes[2], codes[3], codes[4]);
    let positions: Vec<Position> = input.lines().map(read).collect();
    let (next, answers) = (AtomicUsize::new(0), Mutex::new(vec![String::new(); positions.len()]));
    std::thread::scope(|scope| for _ in 0..args[1] {
        scope.spawn(|| loop {
            let index = next.fetch_add(1, Ordering::Relaxed);
            let Some(p) = positions.get(index) else { break };
            let answer = solve(p, args[0] as i8, rules);
            answers.lock().unwrap()[index] = answer;
        });
    });
    println!("{}", answers.into_inner().unwrap().join("\n"));
}
