//! Monitoring engine: schedules checks, applies the status rules and raises alerts.

pub mod check;
pub mod probe;
mod runner;
pub mod state;

pub use runner::{EngineHandle, Signal, start};
#[cfg(feature = "demo")]
pub use runner::{idle, lasted};
