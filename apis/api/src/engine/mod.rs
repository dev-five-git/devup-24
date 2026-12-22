//! Monitoring engine: schedules checks, applies the status rules and raises alerts.

pub mod check;
pub mod probe;
mod runner;
pub mod state;

#[cfg(any(test, feature = "demo"))]
pub use runner::idle;
#[cfg(feature = "demo")]
pub use runner::lasted;
pub use runner::{EngineHandle, Signal, same_lookup, start};
