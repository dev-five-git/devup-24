//! Admin commands run beside the server: "devup24 setup-code", "devup24 reset-password <id>",
//! "devup24 disable-2fa <id>".

use chrono::Utc;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, DbErr, EntityTrait, IntoActiveModel,
    QueryFilter, Set, TransactionTrait,
};

use crate::auth;
use crate::models::login_event::LoginEventKind;
use crate::models::{admin_session, admin_user};
use crate::services::{login_log, two_factor};

pub enum Command {
    Serve,
    SetupCode,
    ResetPassword(String),
    DisableTwoFactor(String),
    Help,
    /// Windows only (service.rs): "devup24 service install|uninstall"; the SCM runs "service run".
    Service(ServiceCommand),
}

#[derive(Debug, PartialEq, Eq)]
pub enum ServiceCommand {
    Install,
    Uninstall,
    Run,
}

pub fn parse(args: &[String]) -> Result<Command, String> {
    match args.get(1).map(String::as_str) {
        None | Some("serve") => Ok(Command::Serve),
        Some("setup-code") => Ok(Command::SetupCode),
        Some("reset-password") => args
            .get(2)
            .filter(|u| !u.is_empty())
            .map(|u| Command::ResetPassword(u.clone()))
            .ok_or_else(|| "사용법: devup24 reset-password <아이디>".to_string()),
        Some("disable-2fa") => args
            .get(2)
            .filter(|u| !u.is_empty())
            .map(|u| Command::DisableTwoFactor(u.clone()))
            .ok_or_else(|| "사용법: devup24 disable-2fa <아이디>".to_string()),
        Some("help" | "-h" | "--help") => Ok(Command::Help),
        Some("service") => match args.get(2).map(String::as_str) {
            Some("install") => Ok(Command::Service(ServiceCommand::Install)),
            Some("uninstall") => Ok(Command::Service(ServiceCommand::Uninstall)),
            Some("run") => Ok(Command::Service(ServiceCommand::Run)),
            _ => Err("사용법: devup24 service install | uninstall".to_string()),
        },
        Some(other) => Err(format!("알 수 없는 명령입니다: {other}\n{HELP}")),
    }
}

pub const HELP: &str = "devup24            서버 실행\n\
devup24 setup-code            첫 설정 코드를 새로 만듭니다 (관리자가 없을 때만)\n\
devup24 reset-password <아이디>  임시 비밀번호를 만들고 그 계정의 로그인을 모두 끊습니다\n\
devup24 disable-2fa <아이디>  그 계정의 2단계 인증을 끕니다 (인증 앱과 복구 코드를 모두 잃었을 때)\n\
devup24 service install       Windows 서비스로 등록하고 시작합니다 (관리자 권한)\n\
devup24 service uninstall     Windows 서비스를 멈추고 지웁니다 (데이터는 남깁니다)";

/// 16 characters without look-alikes (0/O, 1/l/I).
pub fn temp_password() -> String {
    const SET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    let mut buf = [0u8; 16];
    getrandom::fill(&mut buf).expect("OS random source available");
    buf.iter()
        .map(|b| SET[usize::from(*b) % SET.len()] as char)
        .collect()
}

pub async fn setup_code(db: &DatabaseConnection) -> Result<(), String> {
    if auth::admin_exists(db).await.map_err(|e| e.to_string())? {
        return Err(
            "이미 관리자가 있습니다. 비밀번호를 잊었다면 reset-password를 쓰세요".to_string(),
        );
    }
    auth::ensure_setup_code(db).await.map_err(|e| e.to_string())
}

pub async fn reset_password(db: &DatabaseConnection, username: &str) -> Result<String, String> {
    let user = admin_user::Entity::find()
        .filter(admin_user::Column::Username.eq(username))
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("{username} 계정이 없습니다"))?;
    let password = temp_password();
    let id = user.id;
    let mut am = user.into_active_model();
    am.password_hash = Set(auth::hash_password(&password).map_err(|e| e.message)?);
    am.failed_login_count = Set(0);
    am.locked_until = Set(None);
    am.updated_at = Set(Some(Utc::now().fixed_offset()));
    am.update(db).await.map_err(|e| e.to_string())?;
    admin_session::Entity::delete_many()
        .filter(admin_session::Column::AdminUserId.eq(id))
        .exec(db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(password)
}

/// For someone who lost both the authenticator app and the recovery codes (SCR-02-14).
pub async fn disable_two_factor(db: &DatabaseConnection, username: &str) -> Result<(), String> {
    let user = admin_user::Entity::find()
        .filter(admin_user::Column::Username.eq(username))
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("{username} 계정이 없습니다"))?;
    if user.totp_secret.is_none() {
        return Err(format!("{username} 계정은 2단계 인증이 꺼져 있습니다"));
    }
    let off = async {
        let txn = db.begin().await?;
        two_factor::turn_off(&txn, user.id).await?;
        let note = Some("서버 명령".to_string());
        login_log::record(&txn, user.id, LoginEventKind::TwoFactorOff, None, note).await?;
        txn.commit().await
    };
    off.await.map_err(|e: DbErr| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn commands_parse() {
        assert!(matches!(parse(&args(&["devup24"])), Ok(Command::Serve)));
        assert!(matches!(
            parse(&args(&["devup24", "setup-code"])),
            Ok(Command::SetupCode)
        ));
        assert!(
            matches!(parse(&args(&["devup24", "reset-password", "admin"])), Ok(Command::ResetPassword(u)) if u == "admin")
        );
        assert!(parse(&args(&["devup24", "reset-password"])).is_err());
        assert!(
            matches!(parse(&args(&["devup24", "disable-2fa", "admin"])), Ok(Command::DisableTwoFactor(u)) if u == "admin")
        );
        assert_eq!(
            parse(&args(&["devup24", "disable-2fa"])).err().as_deref(),
            Some("사용법: devup24 disable-2fa <아이디>")
        );
        assert!(parse(&args(&["devup24", "oops"])).is_err());
        for (word, want) in [
            ("install", ServiceCommand::Install),
            ("uninstall", ServiceCommand::Uninstall),
            ("run", ServiceCommand::Run),
        ] {
            assert!(
                matches!(parse(&args(&["devup24", "service", word])), Ok(Command::Service(c)) if c == want)
            );
        }
        assert_eq!(
            parse(&args(&["devup24", "service"])).err().as_deref(),
            Some("사용법: devup24 service install | uninstall")
        );
        assert!(parse(&args(&["devup24", "service", "start"])).is_err());
    }

    #[test]
    fn temp_passwords_avoid_look_alikes() {
        let p = temp_password();
        assert_eq!(p.len(), 16);
        assert!(!p.contains(['0', 'O', '1', 'l', 'I']));
        assert_ne!(p, temp_password());
    }
}
