//! Proves forced mates: for the puzzle files (`bin/mates.rs`) and for a solver's own move (`wasm.rs`).
use crate::position::*;
use std::collections::HashMap;
use std::hash::{BuildHasherDefault, Hasher};

/// Position keys are already well mixed.
#[derive(Default)]
struct Same(u64);
impl Hasher for Same {
    fn finish(&self) -> u64 { self.0 }
    fn write(&mut self, _: &[u8]) { unreachable!() }
    fn write_u64(&mut self, value: u64) { self.0 = value; }
}

pub struct Proof {
    rules: Rules,
    attacker: usize,
    /// Whether any win counts, or only mate.
    any: bool,
    /// For each position: the fewest actions proved enough, and the most proved too few.
    known: HashMap<u64, (i8, i8), BuildHasherDefault<Same>>,
}

impl Proof {
    pub fn new(rules: Rules, attacker: usize, any: bool) -> Proof { Proof { rules, attacker, any, known: HashMap::default() } }

    /// Whether the attacker mates within `actions` more of their own actions, whatever the defence does.
    pub fn forces(&mut self, p: &Position, actions: i8) -> bool {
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
    pub fn winning(&mut self, p: &Position, actions: i8) -> Vec<Move> {
        let rules = self.rules;
        p.legal(&rules).all().iter().copied().filter(|&m| self.forces(&p.play(m, &rules), actions - 1)).collect()
    }

    /// The attacker plays an action that still mates in time, the defence one that cannot be mated sooner.
    /// `None` if `any`, a proof that counts every win, finds a way to win that is no mate.
    pub fn line(&mut self, root: &Position, first: Move, mate: i8, mut any: Option<&mut Proof>) -> Option<Vec<Move>> {
        let rules = self.rules;
        let (mut p, mut left, mut line) = (root.play(first, &rules), mate - 1, vec![first]);
        loop {
            let moves = p.legal(&rules);
            if moves.n == 0 { return Some(line); }
            let chosen = if p.turn == self.attacker {
                let mating = self.winning(&p, left);
                if any.as_mut().is_some_and(|any| any.winning(&p, left).len() > mating.len()) { return None; }
                left -= 1;
                mating[0]
            } else {
                moves.all().iter().copied().find(|&m| !self.forces(&p.play(m, &rules), left - 1)).unwrap_or(moves.list[0])
            };
            line.push(chosen);
            p = p.play(chosen, &rules);
        }
    }
}
