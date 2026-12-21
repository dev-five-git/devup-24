//! Monitoring engine: schedules checks, applies the status rules and raises alerts.

pub mod check;
mod runner;
pub mod state;

pub use runner::{EngineHandle, start};
