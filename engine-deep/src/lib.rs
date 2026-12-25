//! Time-limited deep search over bitboards, for engine matches and variant self-play.
//! Piece order everywhere: king, rook, bishop, knight. Squares 0..16, a4 first.
pub mod mate;
pub mod position;
pub mod search;
pub mod weights;
#[cfg(target_arch = "wasm32")]
mod wasm;
