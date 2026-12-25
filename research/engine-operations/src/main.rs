//! Old and new engine, same positions, one operation at a time.
#![allow(dead_code)]
#[path = "../../../engine-rust/src/rules.rs"]
mod rules;
use schness_deep::position::{self as deep, Position, Rules};
use schness_deep::search::{Limits, Search};
use std::alloc::{GlobalAlloc, Layout, System};
use std::hint::black_box;
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::sync::OnceLock;
use std::time::Instant;

struct Counting;
static ALLOCATIONS: AtomicU64 = AtomicU64::new(0);
static BYTES: AtomicU64 = AtomicU64::new(0);
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, l: Layout) -> *mut u8 { ALLOCATIONS.fetch_add(1, Relaxed); BYTES.fetch_add(l.size() as u64, Relaxed); System.alloc(l) }
    unsafe fn dealloc(&self, p: *mut u8, l: Layout) { System.dealloc(p, l) }
    unsafe fn realloc(&self, p: *mut u8, l: Layout, n: usize) -> *mut u8 { ALLOCATIONS.fetch_add(1, Relaxed); System.realloc(p, l, n) }
}
#[global_allocator]
static GLOBAL: Counting = Counting;

/// Best of seven runs, divided by how many operations one call of `f` does.
fn time(name: &str, operations: f64, repeats: usize, mut f: impl FnMut()) {
    f();
    let (mut best, mut allocations) = (f64::MAX, 0);
    for _ in 0..7 {
        let before = ALLOCATIONS.load(Relaxed);
        let start = Instant::now();
        for _ in 0..repeats { f() }
        best = best.min(start.elapsed().as_secs_f64());
        allocations = ALLOCATIONS.load(Relaxed) - before;
    }
    let each = repeats as f64 * operations;
    println!("{name:28} {:9.1} ns  {:6.1} allocations", best * 1e9 / each, allocations as f64 / each);
}
fn convert(old: &rules::Position) -> Position {
    let mut p = Position { phase: deep::PLAY, turn: old.turn, bank: [[0; 4]; 2], ..Position::start() };
    for i in 0..16 {
        let occupant = old.board[i];
        if occupant == 0 { continue; }
        let (side, piece) = (rules::owner(occupant), rules::kind(occupant) as usize - 1);
        p.pieces[side][piece] |= 1 << i;
        p.all[side] |= 1 << i;
    }
    for side in 0..2 { for &k in &old.banks[side] { p.bank[side][k as usize - 1] += 1; } }
    p
}
fn still() -> f64 { 0.0 }
fn clock() -> f64 {
    static START: OnceLock<Instant> = OnceLock::new();
    START.get_or_init(Instant::now).elapsed().as_secs_f64() * 1e3
}

/// `ops [positions.json]` times the operations. `ops positions.json depth milliseconds` searches each position with
/// the new engine and prints how many positions it looked at, the depth, the time and the score. `ops positions.json show` prints how both engines hold the first one.
fn main() {
    deep::init();
    let args: Vec<String> = std::env::args().skip(1).collect();
    let file = args.first().map_or("positions.json", |x| x);
    let saved: Vec<serde_json::Value> = serde_json::from_str(&std::fs::read_to_string(file).unwrap()).unwrap();
    let mut old: Vec<_> = saved.iter().map(|v| rules::Position::parse(v).unwrap()).collect();
    let new: Vec<_> = old.iter().map(convert).collect();
    // The six-slot capture bank with quiet drops, the ruleset of the Fairy-Stockfish matches.
    let r = Rules::from_codes(1, 0, 0, 0, 6);
    if args.len() == 2 {
        let (o, n) = (&old[0], &new[0]);
        let before = (BYTES.load(Relaxed), ALLOCATIONS.load(Relaxed));
        let copy = black_box(o.clone());
        let held = (BYTES.load(Relaxed) - before.0, ALLOCATIONS.load(Relaxed) - before.1);
        println!("old: board {:?}, banks {:?}, turn {}, phase {:?}", copy.board, copy.banks, copy.turn, copy.phase);
        println!("old: {} bytes, and {} more in {} pieces elsewhere", std::mem::size_of::<rules::Position>(), held.0, held.1);
        println!("old key, {} bytes: {}", o.key().len(), o.key());
        println!("new: pieces {:04x?}, all {:04x?}, bank {:?}, turn {}, phase {}, more {}, memory {}", n.pieces, n.all, n.bank, n.turn, n.phase, n.more, n.memory);
        println!("new: {} bytes, nothing elsewhere", std::mem::size_of::<Position>());
        println!("new key, 8 bytes: {:016x}", n.key());
        return;
    }
    if let [_, depth, millis] = &args[..] {
        let mut search = Search::new(r, clock);
        for p in &new {
            search.clear();
            let start = clock();
            let found = search.think(p, Limits { depth: depth.parse().unwrap(), nodes: 0, deadline: start + millis.parse::<f64>().unwrap() });
            println!("{} {} {} {}", found.nodes, found.depth, clock() - start, found.score);
        }
        return;
    }
    let old_moves: Vec<_> = old.iter().map(|p| p.actions()).collect();
    let new_moves: Vec<_> = new.iter().map(|p| p.legal(&r)).collect();
    let (count, moves) = (old.len() as f64, old_moves.iter().map(|m| m.len()).sum::<usize>());
    assert_eq!(moves, new_moves.iter().map(|m| m.n).sum::<usize>());
    println!("{count} positions, {:.1} legal moves each", moves as f64 / count);

    time("old: list legal moves", count, 2000, || for p in &old { black_box(p.actions()); });
    time("new: list legal moves", count, 20000, || for p in &new { black_box(p.legal(&r).n); });
    time("old: identify position", count, 2000, || for p in &old { black_box(p.key()); });
    time("new: identify position", count, 20000, || for p in &new { black_box(p.key()); });
    time("old: make and undo a move", moves as f64, 300, || for (p, list) in old.iter_mut().zip(&old_moves) {
        for &m in list { let undo = p.push_search(m); black_box(p.turn); p.pop_search(undo); }
    });
    time("new: make a move (copy)", moves as f64, 3000, || for (p, list) in new.iter().zip(&new_moves) {
        for &m in list.all() { black_box(p.play(m, &r)); }
    });
    time("old: is the king in check", count, 5000, || for p in &old { black_box(p.check(p.turn)); });
    time("new: is the king in check", count, 50000, || for p in &new { black_box(p.in_check(black_box(p.turn))); });
    println!("position size: old {} bytes and more on the heap, new {} bytes", std::mem::size_of::<rules::Position>(), std::mem::size_of::<Position>());

    for nodes in [12_800, 400_000] {
        let mut depths: Vec<i32> = new.iter().map(|p| Search::new(r, still).think(p, Limits { depth: 60, nodes, deadline: 1e18 }).depth).collect();
        depths.sort();
        println!("new engine, {nodes} positions at most: median depth {}", depths[depths.len() / 2]);
    }
}
