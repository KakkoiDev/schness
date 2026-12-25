//! Old and new engine, same positions, one operation at a time.
#![allow(dead_code)]
#[path = "../../../engine-rust/src/rules.rs"]
mod rules;
use schness_deep::position::{self as deep, Position, Rules};
use schness_deep::search::{Limits, Search};
use std::alloc::{GlobalAlloc, Layout, System};
use std::hint::black_box;
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::time::Instant;

struct Counting;
static ALLOCATIONS: AtomicU64 = AtomicU64::new(0);
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, l: Layout) -> *mut u8 { ALLOCATIONS.fetch_add(1, Relaxed); System.alloc(l) }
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

fn main() {
    deep::init();
    let saved: Vec<serde_json::Value> = serde_json::from_str(&std::fs::read_to_string("positions.json").unwrap()).unwrap();
    let mut old: Vec<_> = saved.iter().map(|v| rules::Position::parse(v).unwrap()).collect();
    let new: Vec<_> = old.iter().map(convert).collect();
    // The six-slot capture bank with quiet drops, the ruleset of the Fairy-Stockfish matches.
    let r = Rules::from_codes(1, 0, 0, 0, 6);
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
