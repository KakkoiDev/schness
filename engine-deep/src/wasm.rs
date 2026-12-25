use crate::mate::Proof;
use crate::position::*;
use crate::search::*;

#[link(wasm_import_module = "env")]
extern "C" { fn now() -> f64; }
fn clock() -> f64 { unsafe { now() } }

/// Position: 16 squares (1-4 White K R B N, 5-8 Black), reserves R B N for each side, turn, phase, extra actions,
/// and two bytes of memory for the drop limits.
const SIZE: usize = 27;
static mut BUFFER: [u8; 65536] = [0; 65536];
static mut OUT: [i32; 4] = [0; 4];
static mut SEARCH: Option<Search> = None;

fn read(b: &[u8]) -> Position {
    let mut p = Position::start();
    p.bank = [[0; 4]; 2];
    for i in 0..16 {
        if b[i] == 0 { continue; }
        let (side, piece) = ((b[i] as usize - 1) / 4, (b[i] as usize - 1) % 4);
        p.pieces[side][piece] |= 1 << i;
        p.all[side] |= 1 << i;
    }
    for side in 0..2 { for piece in 1..4 { p.bank[side][piece] = b[15 + side * 3 + piece]; } }
    p.turn = b[22] as usize;
    p.phase = b[23];
    p.more = b[24];
    p.memory = b[25] as u16 | (b[26] as u16) << 8;
    p
}
/// The caller sends everything it remembers; keep what these rules use.
fn tracked(mut p: Position, rules: &Rules) -> Position { p.memory = p.tracked(rules); p }
fn write(p: &Position, b: &mut [u8]) {
    for i in 0..16 {
        b[i] = 0;
        for side in 0..2 { if p.all[side] >> i & 1 != 0 { b[i] = (side * 4 + p.piece_at(side, 1 << i) + 1) as u8; } }
    }
    for side in 0..2 { for piece in 1..4 { b[15 + side * 3 + piece] = p.bank[side][piece]; } }
    b[22] = p.turn as u8;
    b[23] = p.phase;
    b[24] = p.more;
    b[25] = p.memory as u8;
    b[26] = (p.memory >> 8) as u8;
}
#[no_mangle]
pub extern "C" fn buffer() -> *mut u8 { std::ptr::addr_of_mut!(BUFFER) as *mut u8 }
#[no_mangle]
pub extern "C" fn out() -> *const i32 { std::ptr::addr_of!(OUT) as *const i32 }

#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn new_game(capture: u32, flags: u32, tempo: u32, limits: u32, capacity: u32) {
    let r = Rules::from_codes(capture, flags, tempo, limits, capacity);
    match SEARCH.as_mut() { Some(s) => { s.rules = r; s.weights = weigh(&r); s.clear(); } None => SEARCH = Some(Search::new(r, clock)) }
}
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn set_weight(index: usize, value: i32) { SEARCH.as_mut().unwrap().weights[index] = value; }

/// Buffer: position, then how many earlier positions (2 bytes), each with its count. Returns the move.
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn think(millis: f64, depth: i32) -> u32 {
    let deadline = clock() + millis;
    let s = SEARCH.as_mut().unwrap();
    let b = &BUFFER;
    s.past.clear();
    let known = b[SIZE] as usize | (b[SIZE + 1] as usize) << 8;
    for i in 0..known {
        let at = SIZE + 2 + i * (SIZE + 1);
        s.past.push((tracked(read(&b[at..]), &s.rules).key(), b[at + SIZE] as u32));
    }
    let found = s.think(&tracked(read(&b[..]), &s.rules), Limits { depth, nodes: 0, deadline });
    OUT = [found.score, found.depth, found.nodes.min(i32::MAX as u64) as i32, 0];
    found.best.0 as u32
}
/// Whether one action (a square, 16 for a reserve; a piece for a drop) forces mate within `actions` of the mover's
/// own actions. Writes a line of play that does, 2 bytes a move, and returns its length; 0 if it does not.
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn mate_line(from: usize, to: usize, piece: usize, actions: i32) -> usize {
    let rules = SEARCH.as_ref().unwrap().rules;
    let p = tracked(read(&BUFFER), &rules);
    let moves = p.legal(&rules);
    let Some(&first) = moves.all().iter().find(|m| m.from() as usize == from && m.to() as usize == to && (from != 16 || m.piece() as usize == piece)) else { return 0 };
    let mut proof = Proof::new(rules, p.turn, false);
    if !proof.forces(&p.play(first, &rules), actions as i8 - 1) { return 0; }
    let line = proof.line(&p, first, actions as i8, None).unwrap_or_default();
    for (i, m) in line.iter().enumerate() { BUFFER[i * 2] = m.0 as u8; BUFFER[i * 2 + 1] = (m.0 >> 8) as u8; }
    line.len()
}
/// Rewrites the position in the buffer the way the engine holds it.
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn normalize() {
    let p = tracked(read(&BUFFER), &SEARCH.as_ref().unwrap().rules);
    write(&p, &mut BUFFER[..]);
}
/// Writes each legal move (2 bytes) and the position after it; returns how many. For comparing rules with JavaScript.
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn expand() -> usize {
    let s = SEARCH.as_mut().unwrap();
    let p = tracked(read(&BUFFER), &s.rules);
    let moves = p.legal(&s.rules);
    for (i, &m) in moves.all().iter().enumerate() {
        let at = i * (SIZE + 2);
        BUFFER[at] = m.0 as u8;
        BUFFER[at + 1] = (m.0 >> 8) as u8;
        write(&p.play(m, &s.rules), &mut BUFFER[at + 2..at + 2 + SIZE]);
    }
    moves.n
}
