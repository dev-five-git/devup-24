//! What an alert goes to. The column `kind` takes the three it was made with (a fourth would rebuild
//! the table on SQLite), so a later one stands in `service` beside it.

use serde::{Deserialize, Serialize};
use vespera::Schema;

use crate::models::notification_channel::{Model, NotificationKind};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum ChannelKind {
    Slack,
    Jandi,
    Email,
    NaverWorks,
    Webhook,
}

const NAVER_WORKS: &str = "naverWorks";
const WEBHOOK: &str = "webhook";

impl ChannelKind {
    pub fn of(c: &Model) -> Self {
        match (c.service.as_deref(), &c.kind) {
            (Some(NAVER_WORKS), _) => Self::NaverWorks,
            (Some(WEBHOOK), _) => Self::Webhook,
            (_, NotificationKind::Slack) => Self::Slack,
            (_, NotificationKind::Jandi) => Self::Jandi,
            (_, NotificationKind::Email) => Self::Email,
        }
    }

    /// The columns `kind` and `service`. With a service, `kind` says nothing.
    pub fn stored(self) -> (NotificationKind, Option<String>) {
        match self {
            Self::Slack => (NotificationKind::Slack, None),
            Self::Jandi => (NotificationKind::Jandi, None),
            Self::Email => (NotificationKind::Email, None),
            Self::NaverWorks => (NotificationKind::Jandi, Some(NAVER_WORKS.to_string())),
            Self::Webhook => (NotificationKind::Jandi, Some(WEBHOOK.to_string())),
        }
    }
}
