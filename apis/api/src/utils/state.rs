use crate::config::Config;
use crate::engine::EngineHandle;

#[derive(Clone)]
pub struct AppState {
    pub db: sea_orm::DatabaseConnection,
    pub config: Config,
    pub engine: EngineHandle,
}
