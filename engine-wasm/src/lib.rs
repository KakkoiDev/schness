//! Fixed-depth search for the shipped bot levels, Classic and unrestricted-drop rules only.
//! Piece order everywhere: king, rook, bishop, knight. Squares 0..16, a4 first.

const VALUES: [i32; 4] = [0, 500, 320, 300];
const MATE: i32 = 1_000_000;
const INF: i32 = i32::MAX - 1;
const TABLE: usize = 1 << 16;
const PLAY: u8 = 2;

const fn step(from: usize, dy: i32, dx: i32) -> u16 {
    let y = (from as i32 >> 2) + dy;
    let x = (from as i32 & 3) + dx;
    if y < 0 || y > 3 || x < 0 || x > 3 { 0 } else { 1 << (y * 4 + x) }
}
const fn steps(from: usize, deltas: [(i32, i32); 8]) -> u16 {
    let mut out = 0;
    let mut i = 0;
    while i < 8 { out |= step(from, deltas[i].0, deltas[i].1); i += 1; }
    out
}
const AROUND: [(i32, i32); 8] = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)];
const JUMPS: [(i32, i32); 8] = [(-2, -1), (-2, 1), (-1, -2), (-1, 2), (1, -2), (1, 2), (2, -1), (2, 1)];
const fn leapers(deltas: [(i32, i32); 8]) -> [u16; 16] {
    let mut t = [0; 16];
    let mut i = 0;
    while i < 16 { t[i] = steps(i, deltas); i += 1; }
    t
}
static KING: [u16; 16] = leapers(AROUND);
static KNIGHT: [u16; 16] = leapers(JUMPS);
/// Slider attacks by occupancy, filled once: [rook, bishop][square][occupancy].
static mut SLIDE: [[[u16; 65536]; 16]; 2] = [[[0; 65536]; 16]; 2];
static mut BETWEEN: [[u16; 16]; 16] = [[0; 16]; 16];

fn slide(piece: usize, from: usize, occupied: u16) -> u16 {
    unsafe { SLIDE[piece][from][occupied as usize] }
}
fn walk(piece: usize, from: usize, occupied: u16) -> u16 {
    let mut out = 0;
    for &(dy, dx) in &AROUND[piece * 4..piece * 4 + 4] {
        for d in 1..4 {
            let bit = step(from, dy * d, dx * d);
            out |= bit;
            if bit == 0 || occupied & bit != 0 { break; }
        }
    }
    out
}
fn reach(piece: usize, from: usize, occupied: u16) -> u16 {
    match piece { 0 => KING[from], 3 => KNIGHT[from], p => slide(p - 1, from, occupied) }
}
fn mix(mut x: u64) -> u64 {
    x = (x ^ (x >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94d049bb133111eb);
    x ^ (x >> 31)
}

#[derive(Clone, Copy, PartialEq)]
struct Move { from: u8, to: u8, drop: u8 } // from 16: drop of piece `drop`; from 17: king placement
const NONE: Move = Move { from: 255, to: 0, drop: 0 };

#[derive(Clone, Copy)]
struct Position { pieces: [[u16; 4]; 2], all: [u16; 2], bank: [[u8; 4]; 2], turn: usize, phase: u8, checking: bool, material: i32 }

impl Position {
    fn occupied(&self) -> u16 { self.all[0] | self.all[1] }
    /// Two mixed words cover every rule-relevant field; checking-drop policy is constant per search.
    fn key(&self) -> u64 {
        let p = &self.pieces;
        let word = |s: usize| p[s][0] as u64 | (p[s][1] as u64) << 16 | (p[s][2] as u64) << 32 | (p[s][3] as u64) << 48;
        let b = &self.bank;
        let rest = b[0][1] as u64 | (b[0][2] as u64) << 4 | (b[0][3] as u64) << 8 | (b[1][1] as u64) << 12
            | (b[1][2] as u64) << 16 | (b[1][3] as u64) << 20 | (self.turn as u64) << 24 | (self.phase as u64) << 25;
        mix(word(0) ^ 0x9e3779b97f4a7c15).wrapping_add(mix(word(1) ^ 0xd1b54a32d192ed03).rotate_left(23)) ^ mix(rest ^ 0x94d049bb133111eb)
    }
    fn attackers(&self, square: usize, by: usize, occupied: u16) -> u16 {
        let p = &self.pieces[by];
        KING[square] & p[0] | slide(0, square, occupied) & p[1] | slide(1, square, occupied) & p[2] | KNIGHT[square] & p[3]
    }
    fn in_check(&self, side: usize) -> bool {
        let king = self.pieces[side][0];
        king != 0 && self.attackers(king.trailing_zeros() as usize, 1 - side, self.occupied()) != 0
    }
    /// Visits (origin, piece, legal target mask) groups; origin 16 is a drop and 17 a king placement.
    fn groups(&self, side: usize, mut emit: impl FnMut(u8, usize, u16)) {
        let occupied = self.occupied();
        if self.phase != PLAY {
            emit(17, 0, if self.phase == 0 { 0xf000 } else { 0x000f } & !occupied);
            return;
        }
        let enemy = 1 - side;
        let king = self.pieces[side][0].trailing_zeros() as usize;
        let enemy_king = self.pieces[enemy][0];
        let (mut evade, mut block) = (0xffffu16, 0xffffu16);
        let mut checkers = self.attackers(king, enemy, occupied);
        while checkers != 0 {
            let from = checkers.trailing_zeros() as usize;
            let between = unsafe { BETWEEN[king][from] };
            evade &= between | 1 << from;
            block &= between;
            checkers &= checkers - 1;
        }
        let mut pins = [0xffffu16; 16];
        let mut sliders = slide(0, king, 0) & self.pieces[enemy][1] | slide(1, king, 0) & self.pieces[enemy][2];
        while sliders != 0 {
            let from = sliders.trailing_zeros() as usize;
            let between = unsafe { BETWEEN[king][from] };
            let blockers = between & occupied;
            if blockers.count_ones() == 1 && blockers & self.all[side] != 0 { pins[blockers.trailing_zeros() as usize] = between | 1 << from; }
            sliders &= sliders - 1;
        }
        let open = !self.all[side] & !enemy_king;
        for piece in 0..4 {
            let mut left = self.pieces[side][piece];
            while left != 0 {
                let from = left.trailing_zeros() as usize;
                left &= left - 1;
                let mut to = reach(piece, from, occupied) & open;
                if piece == 0 {
                    let mut candidates = to;
                    while candidates != 0 {
                        let square = candidates.trailing_zeros() as usize;
                        candidates &= candidates - 1;
                        // A captured piece cannot defend its own square, and the king leaves its origin.
                        let after = occupied & !(1 << from) | 1 << square;
                        if self.attackers(square, enemy, after) & !(1 << square) != 0 { to &= !(1 << square); }
                    }
                } else { to &= evade & pins[from]; }
                if to != 0 { emit(from as u8, piece, to); }
            }
        }
        let empty = !occupied & block;
        if empty == 0 { return; }
        let target = enemy_king.trailing_zeros() as usize;
        for piece in 1..4 {
            if self.bank[side][piece] == 0 { continue; }
            let mut to = empty;
            if !self.checking {
                to &= !reach(piece, target, occupied);
                // When counting for the side not on move, the enemy king may already be in check.
                if self.attackers(target, side, occupied) != 0 {
                    let mut rest = to;
                    while rest != 0 {
                        let bit = rest & rest.wrapping_neg();
                        rest ^= bit;
                        if self.attackers(target, side, occupied | bit) != 0 { to &= !bit; }
                    }
                }
            }
            if to != 0 { emit(16, piece, to); }
        }
    }
    fn count(&self, side: usize) -> i32 {
        let mut n = 0;
        self.groups(side, |_, _, to| n += to.count_ones() as i32);
        n
    }
    fn victim(&self, to: u8) -> usize {
        let bit = 1u16 << to;
        let enemy = &self.pieces[1 - self.turn];
        if self.all[1 - self.turn] & bit == 0 { return 0; }
        (1..4).find(|&p| enemy[p] & bit != 0).unwrap_or(0)
    }
    fn play(&self, m: Move) -> Position {
        let mut n = *self;
        let (side, enemy, bit) = (self.turn, 1 - self.turn, 1u16 << m.to);
        let sign = if side == 0 { 1 } else { -1 };
        n.turn = enemy;
        if m.from == 17 {
            n.pieces[side][0] |= bit;
            n.all[side] |= bit;
            n.phase += 1;
            return n;
        }
        if m.from == 16 {
            let piece = m.drop as usize;
            n.bank[side][piece] -= 1;
            n.pieces[side][piece] |= bit;
            n.all[side] |= bit;
            n.material += sign * (VALUES[piece] + 20);
            return n;
        }
        let from = 1u16 << m.from;
        let taken = self.victim(m.to);
        if taken != 0 {
            n.pieces[enemy][taken] &= !bit;
            n.all[enemy] &= !bit;
            n.bank[enemy][taken] += 1;
            n.material += sign * (VALUES[taken] + 20);
        }
        let piece = (0..4).find(|&p| self.pieces[side][p] & from != 0).unwrap_or(0);
        n.pieces[side][piece] ^= from | bit;
        n.all[side] ^= from | bit;
        n
    }
    /// Score for the side to move.
    fn evaluate(&self, moves: i32) -> i32 {
        let side = self.turn;
        let mut score = if side == 0 { self.material } else { -self.material };
        score += (moves - self.count(1 - side)) * 2;
        if self.in_check(1 - side) { score += 30; }
        if self.in_check(side) { score -= 30; }
        score
    }
}

#[derive(Clone, Copy)]
struct Entry { key: u64, value: i32, kind: u8, best: Move }
struct Search { nodes: u32, table: Vec<Entry>, seen: Vec<(u64, u32)>, path: u64, killers: [[Move; 2]; 32], history: [[[u32; 16]; 20]; 2] }

impl Search {
    fn repetitions(&self, key: u64) -> u32 { self.seen.iter().filter(|s| s.0 == key).map(|s| s.1).sum() }
    fn visit(&mut self, p: &Position, depth: usize, mut alpha: i32, mut beta: i32) -> i32 {
        self.nodes += 1;
        let key = p.key();
        if p.phase == PLAY && self.repetitions(key) >= 3 { return 0; }
        let count = p.count(p.turn);
        if p.phase == PLAY && count == 0 { return if p.in_check(p.turn) { -MATE - depth as i32 } else { 0 }; }
        if depth == 0 { return p.evaluate(count); }
        // Bounds are shared only between equal boards, depths and added repetition counts.
        let slot_key = key ^ mix(self.path ^ depth as u64);
        let slot = slot_key as usize & (TABLE - 1);
        let hint_slot = key as usize & (TABLE - 1) | TABLE;
        let entry = self.table[slot];
        if entry.key == slot_key {
            match entry.kind { 0 => return entry.value, 1 => alpha = alpha.max(entry.value), _ => beta = beta.min(entry.value) }
            if alpha >= beta { return entry.value; }
        }
        let hint = if self.table[hint_slot].key == key { self.table[hint_slot].best } else { NONE };
        let mut moves = [(0u32, NONE); 160];
        let mut n = 0;
        let killers = self.killers[depth];
        let history = &self.history[p.turn];
        p.groups(p.turn, |from, piece, mut to| while to != 0 {
            let m = Move { from, to: to.trailing_zeros() as u8, drop: if from == 16 { piece as u8 } else { 0 } };
            to &= to - 1;
            let victim = if from < 16 { p.victim(m.to) } else { 0 };
            let rank = if m == hint { 1 << 30 } else if victim != 0 { (1 << 28) + VALUES[victim] as u32 * 8 - VALUES[piece] as u32 / 100 }
                else if m == killers[0] { 1 << 27 } else if m == killers[1] { 1 << 26 }
                else { history[from as usize + if from == 16 { piece - 1 } else { 0 }][m.to as usize].min(1 << 25) + if from < 16 { 1 } else { 0 } };
            moves[n] = (rank, m);
            n += 1;
        });
        let (start_alpha, mut best, mut best_move) = (alpha, -INF, NONE);
        for i in 0..n {
            let mut top = i;
            for j in i + 1..n { if moves[j].0 > moves[top].0 { top = j; } }
            moves.swap(i, top);
            let m = moves[i].1;
            let child = p.play(m);
            let value = self.descend(&child, |s| {
                if i == 0 { return -s.visit(&child, depth - 1, -beta, -alpha); }
                let probe = -s.visit(&child, depth - 1, -alpha - 1, -alpha);
                if probe > alpha && probe < beta { -s.visit(&child, depth - 1, -beta, -alpha) } else { probe }
            });
            if value > best { best = value; best_move = m; }
            alpha = alpha.max(best);
            if alpha >= beta {
                if m.from >= 16 || p.victim(m.to) == 0 {
                    if self.killers[depth][0] != m { self.killers[depth] = [m, self.killers[depth][0]]; }
                    let from = m.from as usize + if m.from == 16 { m.drop as usize - 1 } else { 0 };
                    self.history[p.turn][from][m.to as usize] += (depth * depth) as u32;
                }
                break;
            }
        }
        let kind = if best <= start_alpha { 2 } else if best >= beta { 1 } else { 0 };
        self.table[slot] = Entry { key: slot_key, value: best, kind, best: best_move };
        self.table[hint_slot] = Entry { key, value: 0, kind: 3, best: best_move };
        best
    }
    /// Counts the child position as visited only while its subtree is searched.
    fn descend(&mut self, child: &Position, run: impl FnOnce(&mut Self) -> i32) -> i32 {
        if child.phase != PLAY { return run(self); }
        let (key, path) = (child.key(), self.path);
        self.seen.push((key, 1));
        self.path = path.wrapping_add(mix(key));
        let value = run(self);
        self.path = path;
        self.seen.pop();
        value
    }
}

/// Input: position (25 bytes), root move count, root moves (3 bytes each), history count, positions (25 bytes) each with a count.
static mut INPUT: [u8; 65536] = [0; 65536];
static mut SEARCH: Option<Search> = None;
static mut RESULT: [i32; 2] = [0; 2];

fn read(b: &[u8], checking: bool) -> Position {
    let mut p = Position { pieces: [[0; 4]; 2], all: [0; 2], bank: [[0; 4]; 2], turn: b[22] as usize, phase: b[23], checking, material: 0 };
    for i in 0..16 {
        if b[i] == 0 { continue; }
        let (side, piece) = ((b[i] as usize - 1) / 4, (b[i] as usize - 1) % 4);
        p.pieces[side][piece] |= 1 << i;
        p.all[side] |= 1 << i;
        if piece != 0 { p.material += if side == 0 { 1 } else { -1 } * (VALUES[piece] + 20); }
    }
    for side in 0..2 { for piece in 1..4 { p.bank[side][piece] = b[15 + side * 3 + piece]; } }
    p
}

#[no_mangle]
pub extern "C" fn input() -> *mut u8 { std::ptr::addr_of_mut!(INPUT) as *mut u8 }
#[no_mangle]
pub extern "C" fn result() -> *const i32 { std::ptr::addr_of!(RESULT) as *const i32 }

/// Index of the first supplied root move with the best score; fewer repetitions win ties when averse.
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn choose(depth: usize, averse: bool) -> i32 {
    if SEARCH.is_none() {
        for from in 0..16 {
            for piece in 0..2 { for occupied in 0..65536 { SLIDE[piece][from][occupied] = walk(piece, from, occupied as u16); } }
        }
        for a in 0..16 { for b in 0..16 { for piece in 0..2 {
            if walk(piece, a, 0) & 1 << b != 0 { BETWEEN[a][b] = walk(piece, a, 1 << b) & walk(piece, b, 1 << a); }
        } } }
        let empty = Entry { key: 0, value: 0, kind: 3, best: NONE };
        SEARCH = Some(Search { nodes: 0, table: vec![empty; TABLE * 2], seen: Vec::new(), path: 0, killers: [[NONE; 2]; 32], history: [[[0; 16]; 20]; 2] });
    }
    let s = SEARCH.as_mut().unwrap();
    // Scores depend on this root's repetition history, so nothing carries over between calls.
    for e in s.table.iter_mut() { e.key = 0; }
    s.nodes = 0; s.path = 0; s.seen.clear(); s.killers = [[NONE; 2]; 32]; s.history = [[[0; 16]; 20]; 2];
    let b = &INPUT;
    let checking = b[24] == 1;
    let root = read(&b[..25], checking);
    let moves = b[25] as usize;
    let mut at = 26 + moves * 3;
    let known = b[at] as usize | (b[at + 1] as usize) << 8;
    at += 2;
    for _ in 0..known { s.seen.push((read(&b[at..at + 25], checking).key(), b[at + 25] as u32)); at += 26; }
    let (mut best, mut chosen, mut fewest) = (-INF, -1, u32::MAX);
    for i in 0..moves {
        let r = 26 + i * 3;
        let child = root.play(Move { from: b[r], to: b[r + 1], drop: b[r + 2] });
        let repeated = if averse && child.phase == PLAY { s.repetitions(child.key()) + 1 } else { 0 };
        // Widened by one when this move would win a tie, so equality is exact rather than a bound.
        let floor = if best == -INF { -INF } else if repeated < fewest { best - 1 } else { best };
        let value = s.descend(&child, |s| -s.visit(&child, depth - 1, -INF, -floor));
        if value > best || value == best && repeated < fewest { best = value; chosen = i as i32; fewest = repeated; }
    }
    RESULT = [best, s.nodes as i32];
    chosen
}
