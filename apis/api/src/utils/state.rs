use crate::config::Config;
use crate::engine::EngineHandle;
use crate::services::day_counts::DayCounts;

#[derive(Clone)]
pub struct AppState {
    pub db: sea_orm::DatabaseConnection,
    pub config: Config,
    pub engine: EngineHandle,
    pub day_counts: DayCounts,
}
