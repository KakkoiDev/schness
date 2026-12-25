use crate::position::*;

pub const MATE: i32 = 30_000;
const INF: i32 = 32_000;
/// Scores beyond this are forced wins or losses, counted in actions from the root.
pub const WON: i32 = MATE - 500;
const MAX_PLY: usize = 100;
const TABLE_BITS: usize = 20;

/// Evaluation weights, applied to the difference between both sides' features.
pub const FEATURES: usize = 23;
pub type Weights = [i32; FEATURES];
/// Board R B N, reserve R B N, mobility, safe king squares, king ring attacked, attacked twice,
/// loose pieces, attacked but defended pieces, centre, defended pieces, being to move, sliders aimed at the
/// king, undefended ring squares times enemy reserves, reserve size, lines one piece short, lines two short,
/// safe squares a reserve piece could check from, having a second action.
pub const OLD_WEIGHTS: Weights = [520, 340, 320, 500, 320, 340, 4, 30, 12, 2, 45, 24, 14, 12, 25, 0, 0, 0, 0, 0, 0, 0, 0];

#[derive(Clone, Copy)]
struct Entry { key: u64, best: Move, value: i16, depth: i8, kind: u8 }
const EMPTY: Entry = Entry { key: 0, best: Move::NONE, value: 0, depth: -1, kind: 0 };
const EXACT: u8 = 1;
const LOWER: u8 = 2;
const UPPER: u8 = 3;

pub struct Limits { pub depth: i32, pub nodes: u64, pub deadline: f64 }
pub struct Found { pub best: Move, pub score: i32, pub depth: i32, pub nodes: u64 }

pub struct Search {
    pub rules: Rules,
    pub weights: Weights,
    pub nodes: u64,
    table: Vec<Entry>,
    /// Positions played before the root, with their counts.
    pub past: Vec<(u64, u32)>,
    path: [u64; MAX_PLY + 1],
    killers: [[Move; 2]; MAX_PLY + 1],
    history: [[[i32; 16]; 20]; 2],
    stop: bool,
    limits: Limits,
    clock: fn() -> f64,
}

impl Search {
    pub fn new(rules: Rules, clock: fn() -> f64) -> Search { Search::sized(rules, clock, TABLE_BITS) }
    pub fn sized(rules: Rules, clock: fn() -> f64, bits: usize) -> Search {
        init();
        Search {
            rules, weights: weigh(&rules), nodes: 0, table: vec![EMPTY; 1 << bits], past: Vec::new(), path: [0; MAX_PLY + 1],
            killers: [[Move::NONE; 2]; MAX_PLY + 1], history: [[[0; 16]; 20]; 2], stop: false,
            limits: Limits { depth: 1, nodes: 0, deadline: 0.0 }, clock,
        }
    }
    pub fn clear(&mut self) { self.table.fill(EMPTY); self.history = [[[0; 16]; 20]; 2]; self.past.clear(); }

    pub fn outcome(&self, p: &Position, repeats: u32) -> Option<Outcome> {
        if p.phase == SETUP && p.legal(&self.rules).n == 0 { return Some(Outcome::Draw("setup-blocked")); }
        if !p.playing() { return None; }
        let mover = p.mover(&self.rules);
        if let Some((side, why)) = p.arrived(&self.rules) { return Some(Outcome::Win(side, why)); }
        let draw = |why| if self.rules.black_draws { Outcome::Win(1, why) } else { Outcome::Draw(why) };
        if repeats >= 3 { return Some(if self.rules.repeat_loses { Outcome::Win(1 - mover, "repeat") } else { draw("repeat") }); }
        if p.legal(&self.rules).n > 0 { return None; }
        let other = 1 - p.turn;
        Some(if p.in_check(p.turn) { Outcome::Win(other, "mate") }
            else if self.rules.stalemate_loses { Outcome::Win(other, "stalemate") } else { draw("stalemate") })
    }

    /// Iterative deepening; keeps the last finished depth, or a better move found after it.
    pub fn think(&mut self, root: &Position, limits: Limits) -> Found {
        self.limits = limits;
        self.nodes = 0;
        self.stop = false;
        self.killers = [[Move::NONE; 2]; MAX_PLY + 1];
        for side in self.history.iter_mut() { for row in side.iter_mut() { for h in row.iter_mut() { *h /= 8; } } }
        self.path[0] = root.key();
        let moves = root.legal(&self.rules);
        let mut found = Found { best: moves.list[0], score: 0, depth: 0, nodes: 0 };
        if moves.n == 0 { return found; }
        let mut order: Vec<Move> = moves.all().to_vec();
        order.sort_by_key(|&m| -self.rank(root, m, Move::NONE, 0));
        for depth in 1..=self.limits.depth.min(MAX_PLY as i32 / 2) {
            let (mut low, mut high, mut width) = (-INF, INF, 40);
            if depth >= 4 && found.score.abs() < WON { low = found.score - width; high = found.score + width; }
            let (best, score) = loop {
                let (best, score) = self.root(root, &mut order, depth, low, high);
                if self.stop { break (best, score); }
                width *= 4;
                if score <= low && low > -INF { low = if width > 2000 { -INF } else { score - width }; }
                else if score >= high && high < INF { high = if width > 2000 { INF } else { score + width }; }
                else { break (best, score); }
            };
            if self.stop {
                if best != Move::NONE { found.best = best; found.score = score; }
                break;
            }
            found = Found { best, score, depth, nodes: self.nodes };
            if score.abs() >= WON && MATE - score.abs() <= depth { break; }
        }
        found.nodes = self.nodes;
        found
    }
    /// Returns a move only when it beat `alpha`, or when the whole list was searched.
    fn root(&mut self, p: &Position, order: &mut [Move], depth: i32, mut alpha: i32, beta: i32) -> (Move, i32) {
        let (mut best, mut chosen, mut raised) = (-INF, order[0], false);
        for i in 0..order.len() {
            let m = order[i];
            let child = p.play(m, &self.rules);
            let value = self.child(p, &child, depth - 1, alpha, beta, 1, i > 0, 0);
            if self.stop { return (if raised { chosen } else { Move::NONE }, best); }
            if value > best { best = value; }
            if value > alpha {
                alpha = value; chosen = m; raised = true;
                order[..=i].rotate_right(1);
            }
            if alpha >= beta { break; }
        }
        (chosen, best)
    }
    /// Searches one child, with a null window first when `scout`, scored from the parent's side.
    #[inline(always)]
    fn child(&mut self, p: &Position, c: &Position, depth: i32, alpha: i32, beta: i32, ply: usize, scout: bool, reduce: i32) -> i32 {
        let same = c.turn == p.turn;
        let look = |s: &mut Self, d: i32, a: i32, b: i32| if same { s.visit(c, d, a, b, ply) } else { -s.visit(c, d, -b, -a, ply) };
        if scout {
            let mut value = look(self, depth - reduce, alpha, alpha + 1);
            if value > alpha && reduce > 0 { value = look(self, depth, alpha, alpha + 1); }
            if value <= alpha || value >= beta { return value; }
        }
        look(self, depth, alpha, beta)
    }
    fn rank(&self, p: &Position, m: Move, hint: Move, ply: usize) -> i32 {
        if m == hint { return 1 << 30; }
        let victim = p.victim(m);
        if victim != 0 { return (1 << 28) + self.weights[victim - 1] * 16 - if m.piece() > 0 { self.weights[m.piece() - 1] } else { 0 }; }
        let k = &self.killers[ply];
        if m == k[0] { return 1 << 27; }
        if m == k[1] { return 1 << 26; }
        self.history[p.turn][slot(m)][m.to()]
    }
    fn visit(&mut self, p: &Position, mut depth: i32, mut alpha: i32, mut beta: i32, ply: usize) -> i32 {
        self.nodes += 1;
        if self.nodes & 1023 == 0 && (self.clock)() >= self.limits.deadline || self.limits.nodes > 0 && self.nodes >= self.limits.nodes { self.stop = true; }
        if self.stop { return 0; }
        let playing = p.playing();
        let key = p.key();
        self.path[ply] = key;
        if playing {
            if let Some(value) = self.arrived(p, ply) { return value; }
            let before = self.past.iter().filter(|x| x.0 == key).map(|x| x.1).sum::<u32>();
            let line = self.path[..ply].iter().filter(|&&k| k == key).count() as u32;
            // A third occurrence is the rule. Where it draws, a second within one line already shows no progress.
            if self.rules.repeat_loses { if before + line >= 2 { return if p.mover(&self.rules) == p.turn { -MATE + ply as i32 } else { MATE - ply as i32 }; } }
            else if before >= 2 || line >= 1 { return self.drawn(p, ply); }
        }
        if ply >= MAX_PLY - 1 { return self.evaluate(p); }
        let checked = playing && p.in_check(p.turn);
        if checked && ply < 2 * MAX_PLY / 3 { depth += 1; }
        if depth <= 0 && playing { return self.quiet(p, alpha, beta, ply, 0); }
        if depth <= 0 && p.phase == SETUP { return self.evaluate(p); }
        // Nothing beats mating now, and nothing is worse than being mated now.
        alpha = alpha.max(-MATE + ply as i32);
        beta = beta.min(MATE - ply as i32 - 1);
        if alpha >= beta { return alpha; }

        let at = key as usize & (self.table.len() - 1) & !1;
        let mut hint = Move::NONE;
        for e in [self.table[at], self.table[at + 1]] {
            if e.key != key { continue; }
            if hint == Move::NONE || e.depth as i32 >= depth { hint = e.best; }
            if e.depth as i32 >= depth {
                let v = e.value as i32;
                let v = if v >= WON { v - ply as i32 } else if v <= -WON { v + ply as i32 } else { v };
                if e.kind == EXACT || e.kind == LOWER && v >= beta || e.kind == UPPER && v <= alpha { return v; }
            }
        }
        let narrow = beta - alpha == 1;
        if narrow && playing && !checked && depth >= 3 && beta.abs() < WON && self.rules.tempo != Tempo::AlwaysTwice && p.more == 0
            && self.path[ply - 1] != NULL && p.all[p.turn].count_ones() > 1 && self.evaluate(p) >= beta {
            let mut n = *p;
            n.turn = 1 - p.turn;
            self.path[ply] = NULL;
            let value = -self.visit(&n, depth - 3 - depth / 6, -beta, -beta + 1, ply + 1);
            self.path[ply] = key;
            if self.stop { return 0; }
            if value >= beta { return if value >= WON { beta } else { value }; }
        }
        let moves = p.legal(&self.rules);
        if moves.n == 0 { return if checked || playing && self.rules.stalemate_loses { -MATE + ply as i32 } else if playing { self.drawn(p, ply) } else { 0 }; }
        let mut ranks = [0i32; 160];
        for i in 0..moves.n { ranks[i] = self.rank(p, moves.list[i], hint, ply); }
        let mut list = moves.list;
        let (start, mut best, mut chosen) = (alpha, -INF, Move::NONE);
        for i in 0..moves.n {
            let mut top = i;
            for j in i + 1..moves.n { if ranks[j] > ranks[top] { top = j; } }
            ranks.swap(i, top);
            list.swap(i, top);
            let m = list[i];
            let child = p.play(m, &self.rules);
            let mut reduce = 0;
            if ranks[i] < 1 << 26 && playing && !checked && depth >= 3 && i >= 3 && !child.in_check(child.turn) {
                reduce = 1 + (i >= 8) as i32 + (depth >= 7 && i >= 5) as i32 + (depth >= 6 && i >= 16) as i32 - !narrow as i32;
                reduce = reduce.clamp(0, depth - 1);
            }
            let value = self.child(p, &child, depth - 1, alpha, beta, ply + 1, i > 0, reduce);
            if self.stop { return 0; }
            if value > best { best = value; if value > alpha { chosen = m; } }
            alpha = alpha.max(best);
            if alpha >= beta {
                if p.victim(m) == 0 {
                    if self.killers[ply][0] != m { self.killers[ply] = [m, self.killers[ply][0]]; }
                    let bonus = (depth * depth).min(400);
                    for j in 0..=i {
                        if p.victim(list[j]) != 0 { continue; }
                        let h = &mut self.history[p.turn][slot(list[j])][list[j].to()];
                        *h += if j == i { bonus } else { -bonus } * 32 - *h * bonus / 512;
                    }
                }
                break;
            }
        }
        let stored = if best >= WON { best + ply as i32 } else if best <= -WON { best - ply as i32 } else { best };
        let kind = if best >= beta { LOWER } else if best > start { EXACT } else { UPPER };
        let entry = Entry { key, best: if chosen == Move::NONE { hint } else { chosen }, value: stored as i16, depth: depth.min(100) as i8, kind };
        // The first slot keeps the deeper result until it ages; the second takes whatever the first refuses.
        let deep = &mut self.table[at];
        if deep.key == key || deep.depth <= entry.depth { *deep = entry; } else { deep.depth -= 1; self.table[at + 1] = entry; }
        best
    }
    fn arrived(&self, p: &Position, ply: usize) -> Option<i32> {
        p.arrived(&self.rules).map(|(side, _)| if side == p.turn { MATE - ply as i32 } else { -MATE + ply as i32 })
    }
    fn drawn(&self, p: &Position, ply: usize) -> i32 {
        if !self.rules.black_draws { 0 } else if p.turn == 1 { MATE - ply as i32 } else { -MATE + ply as i32 }
    }
    /// Captures only, or every evasion while in check.
    fn quiet(&mut self, p: &Position, mut alpha: i32, beta: i32, ply: usize, deep: i32) -> i32 {
        if deep > 0 {
            self.nodes += 1;
            if let Some(value) = self.arrived(p, ply) { return value; }
        }
        if ply >= MAX_PLY - 1 { return self.evaluate(p); }
        let mut best = -INF;
        let moves = if p.in_check(p.turn) {
            let all = p.legal(&self.rules);
            if all.n == 0 { return -MATE + ply as i32; }
            if deep > 6 { return self.evaluate(p); }
            all
        } else {
            best = self.evaluate(p);
            if best >= beta || deep > 12 || self.rules.capture == Capture::Turncoat { return best; }
            alpha = alpha.max(best);
            p.captures(&self.rules)
        };
        let mut ranks = [0i32; 160];
        for i in 0..moves.n { ranks[i] = self.rank(p, moves.list[i], Move::NONE, ply); }
        let mut list = moves.list;
        for i in 0..moves.n {
            let mut top = i;
            for j in i + 1..moves.n { if ranks[j] > ranks[top] { top = j; } }
            ranks.swap(i, top);
            list.swap(i, top);
            let c = p.play(list[i], &self.rules);
            let value = if c.turn == p.turn { self.quiet(&c, alpha, beta, ply + 1, deep + 1) } else { -self.quiet(&c, -beta, -alpha, ply + 1, deep + 1) };
            best = best.max(value);
            alpha = alpha.max(best);
            if alpha >= beta { break; }
        }
        best
    }

    /// Score for the side to move.
    pub fn evaluate(&self, p: &Position) -> i32 {
        if p.phase < SETUP { return 0; }
        let f = features(p, &self.rules);
        let mut score = 0;
        for i in 0..FEATURES { score += (f[0][i] - f[1][i]) * self.weights[i]; }
        if p.turn == 1 { score = -score; }
        (score + self.weights[14] + self.weights[21] * p.more as i32).clamp(-WON + 1, WON - 1)
    }
}
const NULL: u64 = 1;
#[inline(always)]
fn slot(m: Move) -> usize { if m.from() == 16 { 15 + m.piece() } else { m.from().min(15) } }

/// Per side, in the order `OLD_WEIGHTS` lists.
pub fn features(p: &Position, rules: &Rules) -> [[i32; FEATURES]; 2] {
    let occupied = p.occupied();
    let mut out = [[0i32; FEATURES]; 2];
    let mut once = [0u16; 2];
    let mut twice = [0u16; 2];
    for s in 0..2 {
        let f = &mut out[s];
        for piece in 0..4 {
            let mut left = p.pieces[s][piece];
            if piece > 0 { f[piece - 1] = left.count_ones() as i32; f[piece + 2] = p.bank[s][piece] as i32; }
            while left != 0 {
                let from = left.trailing_zeros() as usize;
                left &= left - 1;
                let a = reach(piece, from, occupied);
                twice[s] |= once[s] & a;
                once[s] |= a;
                f[6] += (a & !p.all[s]).count_ones() as i32;
            }
        }
        f[12] = ((p.all[s] & !p.pieces[s][0]) & 0x0660).count_ones() as i32 * 2;
        f[17] = (p.bank[s][1] + p.bank[s][2] + p.bank[s][3]) as i32;
    }
    for s in 0..2 {
        let e = 1 - s;
        let k = p.king(s);
        let ring = KING[k];
        out[s][7] = (ring & !p.all[s] & !once[e]).count_ones() as i32;
        out[s][8] = -((ring & once[e]).count_ones() as i32);
        out[s][9] = -((ring & twice[e]).count_ones() as i32);
        let men = p.all[s] & !p.pieces[s][0];
        let attacked = men & once[e];
        for (piece, value) in [(1, 5), (2, 3), (3, 3)] {
            let a = attacked & p.pieces[s][piece];
            out[s][10] -= (a & !once[s]).count_ones() as i32 * value;
            out[s][11] -= (a & once[s]).count_ones() as i32 * value;
        }
        out[s][13] = (men & once[s]).count_ones() as i32;
        let lines = (slide(0, k, 0) & p.pieces[e][1]) | (slide(1, k, 0) & p.pieces[e][2]);
        out[s][15] = -(lines.count_ones() as i32);
        if rules.checking_drops {
            let open = !occupied & !once[s];
            for piece in 1..4 { if p.bank[e][piece] > 0 { out[s][20] -= (reach(piece, k, occupied) & open).count_ones() as i32; } }
        }
        if rules.line {
            for l in LINES {
                if p.all[e] & l != 0 { continue; }
                match (p.all[s] & l).count_ones() { 3 => out[s][18] += 1, 2 => out[s][19] += 1, _ => {} }
            }
        }
        out[s][16] = -((ring & !occupied & !once[s]).count_ones() as i32) * out[e][17];
    }
    if rules.crossing { for s in 0..2 { let row = p.king(s) as i32 >> 2; out[s][22] = if s == 0 { 3 - row } else { row }; } }
    out
}

/// What a ruleset is made of, for `weigh`: every ruleset, then one entry a switch.
pub const TRAITS: usize = 13;
pub fn traits(r: &Rules) -> [bool; TRAITS] {
    [true, r.capture == Capture::Bank, r.capture == Capture::Gone, r.capture == Capture::Turncoat, r.capture == Capture::Shove,
        r.tempo == Tempo::AlwaysTwice, r.line, r.checking_drops, r.checking_drops && r.limits != 0, r.setup,
        r.crossing, r.distinct, r.capture == Capture::Bank && r.tempo == Tempo::AlwaysTwice]
}
/// The weights for any combination of switches: the sum of what each contributes.
pub fn weigh(rules: &Rules) -> Weights {
    let mut w = [0; FEATURES];
    for (on, row) in traits(rules).iter().zip(&crate::weights::TABLE) { if *on { for i in 0..FEATURES { w[i] += row[i]; } } }
    w
}
