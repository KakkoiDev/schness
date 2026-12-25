//! Proves forced mates where a turn is two actions, for the puzzles.
//!   mates <deepest> <threads> <capture> <flags> <tempo> <limits> <capacity> < positions   (the codes are in the README)
//! A position is 23 numbers: the squares as in `wasm.rs`, the reserves R B N of White then Black, and who
//! is to move with both actions left. For each one, in order, it prints `0` for no mate within `deepest`
//! actions, or the depth and one line of play for every first action that mates in time: `m4-7` moves,
//! `d1-7` drops a rook, bishop (2) or knight (3). Repetition cannot occur: along these lines the mate comes
//! closer with every action of the attacker, so no position returns. A mate also prints `0` if the attacker could
//! win as fast without mating: the puzzle would refuse a move that wins.
use schness_deep::mate::Proof;
use schness_deep::position::*;
use std::io::Read;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

fn name(m: Move) -> String {
    if m.from() == 16 { format!("d{}-{}", m.piece(), m.to()) } else { format!("m{}-{}", m.from(), m.to()) }
}

fn solve(p: &Position, deepest: i8, rules: Rules) -> String {
    let (mut proof, mut any) = (Proof::new(rules, p.turn, false), Proof::new(rules, p.turn, true));
    for mate in 1..=deepest {
        let first = proof.winning(p, mate);
        if any.winning(p, mate).len() > first.len() { break; }
        if first.is_empty() { continue; }
        let lines: Option<Vec<String>> = first.iter()
            .map(|&m| Some(proof.line(p, m, mate, Some(&mut any))?.into_iter().map(name).collect::<Vec<_>>().join(","))).collect();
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
