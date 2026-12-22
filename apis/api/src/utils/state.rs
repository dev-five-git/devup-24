use crate::config::Config;
use crate::engine::EngineHandle;
use crate::services::address_lock::AddressLock;
use crate::services::day_counts::DayCounts;
use crate::services::unknown_names::UnknownNames;

#[derive(Clone)]
pub struct AppState {
    pub db: sea_orm::DatabaseConnection,
    pub config: Config,
    pub engine: EngineHandle,
    pub day_counts: DayCounts,
    pub address_lock: AddressLock,
    pub unknown_names: UnknownNames,
}
