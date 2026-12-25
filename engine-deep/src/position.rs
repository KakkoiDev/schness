use std::sync::OnceLock;

const fn step(from: usize, dy: i32, dx: i32) -> u16 {
    let y = (from as i32 >> 2) + dy;
    let x = (from as i32 & 3) + dx;
    if y < 0 || y > 3 || x < 0 || x > 3 { 0 } else { 1 << (y * 4 + x) }
}
const AROUND: [(i32, i32); 8] = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)];
const JUMPS: [(i32, i32); 8] = [(-2, -1), (-2, 1), (-1, -2), (-1, 2), (1, -2), (1, 2), (2, -1), (2, 1)];
const fn leapers(deltas: [(i32, i32); 8]) -> [u16; 16] {
    let mut t = [0; 16];
    let mut i = 0;
    while i < 16 {
        let mut j = 0;
        while j < 8 { t[i] |= step(i, deltas[j].0, deltas[j].1); j += 1; }
        i += 1;
    }
    t
}
pub static KING: [u16; 16] = leapers(AROUND);
pub static KNIGHT: [u16; 16] = leapers(JUMPS);
pub const LINES: [u16; 10] = [0xf, 0xf0, 0xf00, 0xf000, 0x1111, 0x2222, 0x4444, 0x8888, 0x8421, 0x1248];

pub struct Tables { slide: [[[u16; 65536]; 16]; 2], between: [[u16; 16]; 16] }
static TABLES: OnceLock<Box<Tables>> = OnceLock::new();
static mut FAST: *const Tables = std::ptr::null();

/// Fills the slider tables. Every entry point calls this before touching a position.
pub fn init() {
    let t = TABLES.get_or_init(|| {
        // Built on the heap: the tables are 4 MB.
        let mut t: Box<Tables> = unsafe {
            let raw = std::alloc::alloc_zeroed(std::alloc::Layout::new::<Tables>()) as *mut Tables;
            Box::from_raw(raw)
        };
        for from in 0..16 {
            for piece in 0..2 { for occupied in 0..65536 { t.slide[piece][from][occupied] = walk(piece, from, occupied as u16); } }
        }
        for a in 0..16 { for b in 0..16 { for piece in 0..2 {
            if walk(piece, a, 0) & 1 << b != 0 { t.between[a][b] = walk(piece, a, 1 << b) & walk(piece, b, 1 << a); }
        } } }
        t
    });
    unsafe { FAST = &**t; }
}
#[inline(always)]
pub fn slide(piece: usize, from: usize, occupied: u16) -> u16 { unsafe { (*FAST).slide[piece][from][occupied as usize] } }
#[inline(always)]
fn between(a: usize, b: usize) -> u16 { unsafe { (*FAST).between[a][b] } }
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
#[inline(always)]
pub fn reach(piece: usize, from: usize, occupied: u16) -> u16 {
    match piece { 0 => KING[from], 3 => KNIGHT[from], p => slide(p - 1, from, occupied) }
}
#[inline(always)]
pub fn mix(mut x: u64) -> u64 {
    x = (x ^ (x >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94d049bb133111eb);
    x ^ (x >> 31)
}

/// What happens to a captured piece, or what replaces capturing.
#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u8)]
pub enum Capture { Return = 0, Bank = 1, Gone = 2, Turncoat = 3, Shove = 4 }
/// Who gets how many actions.
#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u8)]
pub enum Tempo { Single = 0, BlackOpensTwice = 1, AlwaysTwice = 2, BlackStarts = 3 }

/// Who places the kings. `OneForBoth`: White places both, then Black picks a side.
#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u8)]
pub enum Kings { WhiteFirst = 0, BlackFirst = 1, OneForBoth = 2 }
/// Under `Tempo::AlwaysTwice`, who has fewer or more actions on a first turn. Normally the starter has one.
#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u8)]
pub enum Opening { StarterOne = 0, BothOne = 1, BothTwo = 2 }

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Rules {
    pub capture: Capture,
    pub checking_drops: bool,
    pub line: bool,
    pub stalemate_loses: bool,
    pub repeat_loses: bool,
    pub tempo: Tempo,
    /// Both sides place their whole reserve before play; `hidden` keeps each to its own home row.
    pub setup: bool,
    pub hidden: bool,
    /// Whatever would be a draw is a win for Black.
    pub black_draws: bool,
    /// A king on the row where the enemy king was placed wins.
    pub crossing: bool,
    /// The piece of a turn's first action may not take the second, unless nothing else can.
    pub distinct: bool,
    /// `limit` bits: every one that is set must allow a drop that gives check.
    pub limits: u32,
    /// The most a reserve holds under `Capture::Bank`; the rest returns to its owner.
    pub capacity: u8,
    pub kings: Kings,
    pub opening: Opening,
    /// The parts of `Position::memory` these limits read. The rest stays zero, so it cannot tell positions apart.
    track: u16,
}
/// When a drop may give check. They combine; `checking_drops` must be on for any of them to matter.
pub mod limit {
    pub const OWN_HALF: u32 = 1;
    pub const DISTANT: u32 = 1 << 1;
    pub const SUPPORTED: u32 = 1 << 2;
    pub const WHEN_CHECKED: u32 = 1 << 3;
    pub const NOT_ROOK: u32 = 1 << 4;
    pub const NOT_BISHOP: u32 = 1 << 5;
    pub const NOT_KNIGHT: u32 = 1 << 6;
    pub const NOT_FIRST_TURN: u32 = 1 << 7;
    pub const ENEMY_ON_BOARD: u32 = 1 << 8;
    pub const ENEMY_HAS_DROPPED: u32 = 1 << 9;
    pub const BOTH_DROPPED_ONE: u32 = 1 << 10;
    pub const BOTH_DROPPED_TWO: u32 = 1 << 11;
    pub const ONCE: u32 = 1 << 12;
    pub const NOT_TWICE_RUNNING: u32 = 1 << 13;
    pub const NOT_MATE: u32 = 1 << 14;
    pub const AFTER_THREE_TURNS: u32 = 1 << 15;
    pub const FIRST_USE: u32 = 1 << 16;
}
/// `Position::memory`: turns taken (2 bits a side), kinds dropped (3), checked by a drop ever (1), last turn (1).
const TURNS: u16 = 0xf;
const DROPPED: u16 = 0x3f0;
const EVER: u16 = 0xc00;
const LAST: u16 = 0x3000;
impl Rules {
    pub const fn new(capture: Capture) -> Rules {
        Rules { capture, checking_drops: false, line: false, stalemate_loses: false, repeat_loses: false, tempo: Tempo::Single,
            setup: false, hidden: false, black_draws: false, crossing: false, distinct: false, limits: 0, capacity: 6, kings: Kings::WhiteFirst, opening: Opening::StarterOne, track: 0 }
    }
    /// `flags`: 1 checking drops, 2 four in line wins, 4 stalemate loses, 8 a third repetition loses,
    /// 16 setup phase, 32 setup on the home rows only, 64 both first turns have one action, 128 both have two,
    /// 256 Black places a king first, 512 White places both kings and Black picks a side, 1024 Black wins draws,
    /// 2048 a king that crosses the board wins, 4096 two different pieces a turn (not together with drop limits: both
    /// use `memory`).
    pub fn from_codes(capture: u32, flags: u32, tempo: u32, limits: u32, capacity: u32) -> Rules {
        Rules {
            capture: [Capture::Return, Capture::Bank, Capture::Gone, Capture::Turncoat, Capture::Shove][capture as usize],
            checking_drops: flags & 1 != 0, line: flags & 2 != 0, stalemate_loses: flags & 4 != 0, repeat_loses: flags & 8 != 0,
            tempo: [Tempo::Single, Tempo::BlackOpensTwice, Tempo::AlwaysTwice, Tempo::BlackStarts][tempo as usize],
            setup: flags & 16 != 0, hidden: flags & 32 != 0,
            black_draws: flags & 1024 != 0, crossing: flags & 2048 != 0, distinct: flags & 4096 != 0, limits, capacity: capacity as u8,
            kings: if flags & 256 != 0 { Kings::BlackFirst } else if flags & 512 != 0 { Kings::OneForBoth } else { Kings::WhiteFirst },
            opening: if flags & 64 != 0 { Opening::BothOne } else if flags & 128 != 0 { Opening::BothTwo } else { Opening::StarterOne },
            track: if limits & (limit::NOT_FIRST_TURN | limit::AFTER_THREE_TURNS) != 0 || flags & 64 != 0 { TURNS } else { 0 }
                | if limits & (limit::ENEMY_HAS_DROPPED | limit::BOTH_DROPPED_ONE | limit::BOTH_DROPPED_TWO | limit::FIRST_USE) != 0 { DROPPED } else { 0 }
                | if limits & limit::ONCE != 0 { EVER } else { 0 } | if limits & limit::NOT_TWICE_RUNNING != 0 { LAST } else { 0 },
        }
    }
    fn reshapes(&self) -> bool { matches!(self.capture, Capture::Turncoat | Capture::Shove) }
}

/// from 0..16 is a move, 16 a drop, 17 a king placement, 18 the king of the side Black picks.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Move(pub u16);
impl Move {
    pub const NONE: Move = Move(0xffff);
    #[inline(always)]
    pub fn new(from: usize, to: usize, piece: usize) -> Move { Move((from | to << 5 | piece << 9) as u16) }
    #[inline(always)]
    pub fn from(self) -> usize { (self.0 & 31) as usize }
    #[inline(always)]
    pub fn to(self) -> usize { (self.0 >> 5 & 15) as usize }
    #[inline(always)]
    pub fn piece(self) -> usize { (self.0 >> 9 & 3) as usize }
}
pub struct Moves { pub list: [Move; 160], pub n: usize }
impl Moves {
    #[inline(always)]
    pub fn new() -> Moves { Moves { list: [Move::NONE; 160], n: 0 } }
    #[inline(always)]
    fn add(&mut self, from: usize, piece: usize, mut to: u16) {
        while to != 0 { self.list[self.n] = Move::new(from, to.trailing_zeros() as usize, piece); self.n += 1; to &= to - 1; }
    }
    pub fn all(&self) -> &[Move] { &self.list[..self.n] }
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Position {
    pub pieces: [[u16; 4]; 2],
    pub all: [u16; 2],
    pub bank: [[u8; 4]; 2],
    pub turn: usize,
    /// 0 and 1 place the kings, 2 is setup, 3 is play, 4 is play after White's first turn (only under BlackOpensTwice),
    /// 5 is Black picking a side.
    pub phase: u8,
    /// Actions the side to move still has after this one.
    pub more: u8,
    /// What the drop limits need to know about earlier turns.
    pub memory: u16,
}
pub const SETUP: u8 = 2;
pub const PLAY: u8 = 3;
pub const CHOOSE: u8 = 5;
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Outcome { Win(usize, &'static str), Draw(&'static str) }

impl Position {
    /// Before any king is down. `Kings::BlackFirst` starts from the second phase instead; see `first`.
    pub fn start() -> Position {
        Position { pieces: [[0; 4]; 2], all: [0; 2], bank: [[0, 1, 1, 1]; 2], turn: 0, phase: 0, more: 0, memory: 0 }
    }
    pub fn first(rules: &Rules) -> Position {
        let mut p = Position::start();
        if rules.kings == Kings::BlackFirst { p.phase = 1; p.turn = 1; }
        p
    }
    #[inline(always)]
    pub fn playing(&self) -> bool { self.phase == PLAY || self.phase == PLAY + 1 }
    #[inline(always)]
    pub fn occupied(&self) -> u16 { self.all[0] | self.all[1] }
    #[inline(always)]
    pub fn king(&self, side: usize) -> usize { self.pieces[side][0].trailing_zeros() as usize }
    #[inline(always)]
    pub fn key(&self) -> u64 {
        let p = &self.pieces;
        let word = |s: usize| p[s][0] as u64 | (p[s][1] as u64) << 16 | (p[s][2] as u64) << 32 | (p[s][3] as u64) << 48;
        let b = &self.bank;
        let rest = b[0][1] as u64 | (b[0][2] as u64) << 4 | (b[0][3] as u64) << 8 | (b[1][1] as u64) << 12
            | (b[1][2] as u64) << 16 | (b[1][3] as u64) << 20 | (self.turn as u64) << 24 | (self.phase as u64) << 25 | (self.more as u64) << 28 | (self.memory as u64) << 32;
        mix(word(0) ^ 0x9e3779b97f4a7c15).wrapping_add(mix(word(1) ^ 0xd1b54a32d192ed03).rotate_left(23)) ^ mix(rest ^ 0x94d049bb133111eb)
    }
    #[inline(always)]
    pub fn attackers(&self, square: usize, by: usize, occupied: u16) -> u16 {
        let p = &self.pieces[by];
        KING[square] & p[0] | slide(0, square, occupied) & p[1] | slide(1, square, occupied) & p[2] | KNIGHT[square] & p[3]
    }
    #[inline(always)]
    pub fn in_check(&self, side: usize) -> bool {
        self.pieces[side][0] != 0 && self.attackers(self.king(side), 1 - side, self.occupied()) != 0
    }
    pub fn piece_at(&self, side: usize, bit: u16) -> usize {
        let p = &self.pieces[side];
        if p[1] & bit != 0 { 1 } else if p[2] & bit != 0 { 2 } else if p[3] & bit != 0 { 3 } else { 0 }
    }
    /// The captured piece, or 0.
    #[inline(always)]
    pub fn victim(&self, m: Move) -> usize {
        let bit = 1u16 << m.to();
        if m.from() >= 16 || self.all[1 - self.turn] & bit == 0 { 0 } else { self.piece_at(1 - self.turn, bit) }
    }
    pub fn legal(&self, rules: &Rules) -> Moves {
        let mut out = Moves::new();
        self.generate(rules, 0xffff, true, &mut out);
        if !rules.distinct || self.memory == 0 { return out; }
        let mut others = Moves::new();
        for &m in out.all() { if m.from() + 1 != self.memory as usize { others.list[others.n] = m; others.n += 1; } }
        if others.n > 0 { others } else { out }
    }
    pub fn captures(&self, rules: &Rules) -> Moves {
        let mut out = Moves::new();
        self.generate(rules, self.all[1 - self.turn], false, &mut out);
        out
    }
    fn generate(&self, rules: &Rules, targets: u16, drops: bool, out: &mut Moves) {
        let occupied = self.occupied();
        if self.phase < SETUP {
            out.add(17, 0, if self.phase == 0 { 0xf000 } else { 0x000f } & !occupied);
            return;
        }
        if self.phase == CHOOSE { out.add(18, 0, self.pieces[0][0] | self.pieces[1][0]); return; }
        let (side, enemy) = (self.turn, 1 - self.turn);
        let king = self.king(side);
        let enemy_king = self.pieces[enemy][0];
        let (mut evade, mut block) = (0xffffu16, 0xffffu16);
        let mut pins = [0xffffu16; 16];
        let mut checkers = self.attackers(king, enemy, occupied);
        while checkers != 0 {
            let from = checkers.trailing_zeros() as usize;
            evade &= between(king, from) | 1 << from;
            block &= between(king, from);
            checkers &= checkers - 1;
        }
        let open = targets & !self.all[side] & !enemy_king;
        if self.phase == SETUP {
            // Only drops.
        } else if rules.reshapes() {
            let open = if rules.capture == Capture::Turncoat { open & !occupied } else { open };
            for piece in 0..4 {
                let mut left = self.pieces[side][piece];
                while left != 0 {
                    let from = left.trailing_zeros() as usize;
                    left &= left - 1;
                    let mut to = reach(piece, from, occupied) & open;
                    while to != 0 {
                        let bit = to & to.wrapping_neg();
                        to ^= bit;
                        let m = Move::new(from, bit.trailing_zeros() as usize, piece);
                        if !self.play(m, rules).in_check(side) { out.list[out.n] = m; out.n += 1; }
                    }
                }
            }
        } else {
            let mut sliders = slide(0, king, 0) & self.pieces[enemy][1] | slide(1, king, 0) & self.pieces[enemy][2];
            while sliders != 0 {
                let from = sliders.trailing_zeros() as usize;
                let blockers = between(king, from) & occupied;
                if blockers.count_ones() == 1 && blockers & self.all[side] != 0 { pins[blockers.trailing_zeros() as usize] = between(king, from) | 1 << from; }
                sliders &= sliders - 1;
            }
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
                    out.add(from, piece, to);
                }
            }
        }
        if !drops { return; }
        let setting = self.phase == SETUP;
        let empty = !occupied & block & if setting && rules.hidden { [0xf000, 0x000f][side] } else { 0xffff };
        if empty == 0 { return; }
        let target = self.king(enemy);
        for piece in 1..4 {
            if self.bank[side][piece] == 0 { continue; }
            if rules.checking_drops && rules.limits == 0 && !setting { out.add(16, piece, empty); continue; }
            let checks = reach(piece, target, occupied);
            out.add(16, piece, empty & !checks);
            if !rules.checking_drops || setting { continue; }
            let mut left = empty & checks;
            while left != 0 {
                let bit = left & left.wrapping_neg();
                left ^= bit;
                if self.may_check(rules, piece, bit, block != 0xffff) { out.add(16, piece, bit); }
            }
        }
    }
    /// Whether the limits allow this drop, already known to give check.
    #[cold]
    fn may_check(&self, rules: &Rules, piece: usize, bit: u16, checked: bool) -> bool {
        use limit::*;
        let (l, side, enemy, to) = (rules.limits, self.turn, 1 - self.turn, bit.trailing_zeros() as usize);
        let turns = |s: usize| self.memory >> (s * 2) & 3;
        let dropped = |s: usize| self.memory >> (4 + s * 3) & 7;
        let fewest = dropped(0).count_ones().min(dropped(1).count_ones());
        !(l & OWN_HALF != 0 && bit & [0xff00, 0x00ff][side] == 0
            || l & DISTANT != 0 && KING[to] & self.pieces[enemy][0] != 0
            || l & SUPPORTED != 0 && self.attackers(to, side, self.occupied() | bit) == 0
            || l & WHEN_CHECKED != 0 && !checked
            || l & (NOT_ROOK << (piece - 1)) != 0
            || l & NOT_FIRST_TURN != 0 && turns(side) == 0
            || l & ENEMY_ON_BOARD != 0 && self.all[enemy] == self.pieces[enemy][0]
            || l & ENEMY_HAS_DROPPED != 0 && dropped(enemy) == 0
            || l & BOTH_DROPPED_ONE != 0 && fewest < 1
            || l & BOTH_DROPPED_TWO != 0 && fewest < 2
            || l & ONCE != 0 && self.memory >> (10 + side) & 1 != 0
            || l & NOT_TWICE_RUNNING != 0 && self.memory >> (12 + side) & 1 != 0
            || l & AFTER_THREE_TURNS != 0 && turns(0).min(turns(1)) < 3
            || l & FIRST_USE != 0 && dropped(side) >> (piece - 1) & 1 != 0
            || l & NOT_MATE != 0 && self.play(Move::new(16, to, piece), rules).legal(rules).n == 0)
    }
    /// Memory after `side` acted, reaching `self`.
    #[cold]
    fn remember(&mut self, rules: &Rules, side: usize, m: Move) {
        let dropped = m.from() == 16;
        let checks = dropped && self.in_check(1 - side);
        let turns = (self.memory >> (side * 2) & 3).min(2) + 1;
        self.memory = self.memory & !(3 << (side * 2)) | turns << (side * 2);
        if dropped { self.memory |= 1 << (4 + side * 3 + m.piece() - 1); }
        self.memory = self.memory & !(1 << (12 + side)) | (checks as u16) << (10 + side) | (checks as u16) << (12 + side);
        self.memory &= rules.track;
    }
    pub fn tracked(&self, rules: &Rules) -> u16 { if rules.distinct { self.memory } else { self.memory & rules.track } }
    pub fn play(&self, m: Move, rules: &Rules) -> Position {
        let mut n = *self;
        let (side, enemy, bit) = (self.turn, 1 - self.turn, 1u16 << m.to());
        if m.from() == 17 {
            // The phase names the king. The side placing it can be the other one.
            let owner = self.phase as usize;
            n.pieces[owner][0] |= bit;
            n.all[owner] |= bit;
            if n.pieces[1 - owner][0] == 0 {
                n.phase = 1 - self.phase;
                if rules.kings != Kings::OneForBoth { n.turn = enemy; }
            } else if rules.kings == Kings::OneForBoth {
                n.phase = CHOOSE;
                n.turn = 1;
            } else { n.begin(rules, (rules.tempo == Tempo::BlackStarts && !rules.setup) as usize); }
            return n;
        }
        if m.from() == 18 {
            let swap = self.pieces[0][0] & bit != 0;
            if swap {
                // Black takes the side that starts: the kings trade files, colours stay with the players.
                n.pieces = [[0; 4]; 2];
                n.pieces[0][0] = self.pieces[1][0] << 12;
                n.pieces[1][0] = self.pieces[0][0] >> 12;
                n.all = [n.pieces[0][0], n.pieces[1][0]];
            }
            n.begin(rules, swap as usize);
            return n;
        }
        let piece = m.piece();
        if m.from() == 16 {
            n.bank[side][piece] -= 1;
            n.pieces[side][piece] |= bit;
            n.all[side] |= bit;
        } else {
            let from = 1u16 << m.from();
            let taken = self.victim(m);
            n.pieces[side][piece] ^= from | bit;
            n.all[side] ^= from | bit;
            if taken != 0 {
                n.pieces[enemy][taken] &= !bit;
                n.all[enemy] &= !bit;
                match rules.capture {
                    Capture::Return => n.bank[enemy][taken] += 1,
                    Capture::Bank => {
                        let held = self.bank[side][1] + self.bank[side][2] + self.bank[side][3];
                        n.bank[if held < rules.capacity { side } else { enemy }][taken] += 1;
                    }
                    Capture::Gone | Capture::Turncoat => {}
                    Capture::Shove => {
                        let (fy, fx, ty, tx) = (m.from() as i32 >> 2, m.from() as i32 & 3, m.to() as i32 >> 2, m.to() as i32 & 3);
                        let (mut dy, mut dx) = (ty - fy, tx - fx);
                        if piece != 3 { dy = dy.signum(); dx = dx.signum(); }
                        let landing = step(m.to(), dy, dx);
                        if landing != 0 {
                            if n.occupied() & landing != 0 { n.bank[enemy][taken] += 1; }
                            else { n.pieces[enemy][taken] |= landing; n.all[enemy] |= landing; }
                        }
                    }
                }
            }
            if rules.capture == Capture::Turncoat {
                let turned = reach(piece, m.to(), n.occupied()) & n.all[enemy] & !n.pieces[enemy][0];
                for p in 1..4 {
                    let t = n.pieces[enemy][p] & turned;
                    n.pieces[enemy][p] ^= t;
                    n.pieces[side][p] |= t;
                }
                n.all[enemy] ^= turned;
                n.all[side] |= turned;
            }
        }
        if rules.track != 0 { n.remember(rules, side, m); }
        if self.phase == SETUP {
            n.turn = enemy;
            if n.bank == [[0; 4]; 2] {
                n.phase = PLAY;
                n.turn = (rules.tempo == Tempo::BlackStarts) as usize;
            }
            return n;
        }
        match rules.tempo {
            Tempo::Single | Tempo::BlackStarts => n.turn = enemy,
            _ if self.more > 0 && !n.in_check(enemy) => n.more -= 1,
            Tempo::BlackOpensTwice => { n.turn = enemy; n.more = (self.phase == PLAY) as u8; n.phase = PLAY + 1; }
            Tempo::AlwaysTwice => { n.turn = enemy; n.more = (rules.opening != Opening::BothOne || n.memory >> (enemy * 2) & 3 != 0) as u8; }
        }
        if rules.distinct { n.memory = if n.turn == side { m.to() as u16 + 1 } else { 0 }; }
        n
    }
    /// Both kings are down.
    fn begin(&mut self, rules: &Rules, first: usize) {
        self.phase = if rules.setup { SETUP } else { PLAY };
        self.turn = first;
        self.more = (rules.opening == Opening::BothTwo) as u8;
    }
    /// Who acted last: with one action left it is still that player's turn.
    #[inline(always)]
    pub fn mover(&self, rules: &Rules) -> usize { if rules.tempo == Tempo::AlwaysTwice && self.more == 0 { self.turn } else { 1 - self.turn } }
    /// Who has won without a checkmate. Only the player who just acted can have.
    pub fn arrived(&self, rules: &Rules) -> Option<(usize, &'static str)> {
        if rules.line { for side in 0..2 { if self.has_line(side) { return Some((side, "line")); } } }
        if rules.crossing { for side in 0..2 { if self.pieces[side][0] & [0x000f, 0xf000][side] != 0 { return Some((side, "crossing")); } } }
        None
    }
    pub fn has_line(&self, side: usize) -> bool { LINES.iter().any(|l| self.all[side] & l == *l) }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Kings on b1 and c4, White to begin a double turn with a rook in reserve.
    fn opened(flags: u32) -> (Position, Rules) {
        init();
        let rules = Rules::from_codes(1, flags, 2, 0, 6);
        let mut p = Position::start().play(Move::new(17, 13, 0), &rules).play(Move::new(17, 2, 0), &rules);
        p.more = 1;
        (p, rules)
    }

    #[test]
    fn a_piece_acts_once_a_turn_and_is_free_again_next_turn() {
        let (p, rules) = opened(8 | 4096);
        let after = p.play(Move::new(13, 9, 0), &rules);
        assert_eq!(after.turn, 0);
        assert!(after.legal(&rules).all().iter().all(|m| m.from() != 9));
        assert!(after.legal(&Rules::from_codes(1, 8, 2, 0, 6)).all().iter().any(|m| m.from() == 9));
        let passed = after.play(Move::new(16, 12, 3), &rules);
        assert_eq!((passed.turn, passed.memory), (1, 0));
    }

    #[test]
    fn the_only_piece_that_can_act_may_act_twice() {
        let (mut p, rules) = opened(8 | 4096);
        p.bank[0] = [0; 4];
        assert!(p.play(Move::new(13, 9, 0), &rules).legal(&rules).n > 0);
    }

    #[test]
    fn a_king_wins_on_the_far_row_and_not_before() {
        let (p, rules) = opened(8 | 2048);
        let near = p.play(Move::new(13, 8, 0), &rules).play(Move::new(8, 4, 0), &rules);
        assert_eq!(near.arrived(&rules), None);
        let mut far = near;
        (far.turn, far.more) = (0, 1);
        assert_eq!(far.play(Move::new(4, 0, 0), &rules).arrived(&rules), Some((0, "crossing")));
    }
}
