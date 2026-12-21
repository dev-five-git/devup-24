//! Windows service. "devup24 service install" registers and starts it (auto start, restart on
//! failure), "devup24 service uninstall" stops and removes it, and the service control manager
//! runs "devup24 service run". Data stays beside the binary (web.rs), so the installer's folder
//! keeps it over updates and uninstalls.

use crate::cli::ServiceCommand;

/// Exit code for the process.
#[cfg(not(windows))]
pub fn run(_: ServiceCommand) -> i32 {
    say_err!(
        "Windows에서만 쓰는 명령입니다. Linux는 sudo ./install.sh로 서비스를 등록하고, 그 밖에는 ./devup24를 실행하세요."
    );
    2
}

/// Exit code for the process.
#[cfg(windows)]
pub fn run(command: ServiceCommand) -> i32 {
    let result = match command {
        ServiceCommand::Install => windows::install(),
        ServiceCommand::Uninstall => windows::uninstall(),
        ServiceCommand::Run => windows::dispatch(),
    };
    match result {
        Ok(()) => 0,
        Err(e) => {
            say_err!("{e}");
            1
        }
    }
}

#[cfg(windows)]
mod windows {
    use std::ffi::OsString;
    use std::sync::Mutex;
    use std::time::Duration;

    use windows_service::service::{
        ServiceAccess, ServiceAction, ServiceActionType, ServiceControl, ServiceControlAccept,
        ServiceErrorControl, ServiceExitCode, ServiceFailureActions, ServiceFailureResetPeriod,
        ServiceInfo, ServiceStartType, ServiceState, ServiceStatus, ServiceType,
    };
    use windows_service::service_control_handler::{self, ServiceControlHandlerResult};
    use windows_service::service_manager::{ServiceManager, ServiceManagerAccess};
    use windows_service::{define_windows_service, service_dispatcher};

    /// The service's key, written as people should see it. The service manager keeps a display
    /// name that differs from the key only in case as the key itself (the last installer showed
    /// 'devup24'), so the key carries the capital. Service names are case-insensitive, so
    /// `sc stop devup24` and `Get-Service devup24` keep working as typed (검수 00:16).
    const NAME: &str = "Devup24";

    fn failed(e: windows_service::Error) -> String {
        format!("Windows 서비스 관리자가 거절했습니다: {e}. 관리자 권한으로 실행했는지 확인하세요.")
    }

    pub fn install() -> Result<(), String> {
        let manager = ServiceManager::local_computer(
            None::<&str>,
            ServiceManagerAccess::CONNECT | ServiceManagerAccess::CREATE_SERVICE,
        )
        .map_err(failed)?;
        let info = ServiceInfo {
            name: OsString::from(NAME),
            display_name: OsString::from("Devup24"),
            service_type: ServiceType::OWN_PROCESS,
            start_type: ServiceStartType::AutoStart,
            error_control: ServiceErrorControl::Normal,
            executable_path: std::env::current_exe().map_err(|e| e.to_string())?,
            launch_arguments: vec![OsString::from("service"), OsString::from("run")],
            dependencies: vec![],
            account_name: None,
            account_password: None,
        };
        let access =
            ServiceAccess::QUERY_STATUS | ServiceAccess::START | ServiceAccess::CHANGE_CONFIG;
        // Installing over an older copy updates it in place.
        let service = match manager.open_service(NAME, access) {
            Ok(service) => {
                service.change_config(&info).map_err(failed)?;
                service
            }
            Err(_) => manager.create_service(&info, access).map_err(failed)?,
        };
        service
            .set_description("서비스 상태 확인과 장애 알림 (관리 화면 http://localhost:3000)")
            .map_err(failed)?;
        // Like systemd Restart=always: the screens or the API stopping ends the process.
        service
            .update_failure_actions(ServiceFailureActions {
                reset_period: ServiceFailureResetPeriod::After(Duration::from_secs(86_400)),
                reboot_msg: None,
                command: None,
                actions: Some(vec![
                    ServiceAction {
                        action_type: ServiceActionType::Restart,
                        delay: Duration::from_secs(3),
                    };
                    3
                ]),
            })
            .map_err(failed)?;
        service
            .set_failure_actions_on_non_crash_failures(true)
            .map_err(failed)?;
        if service.query_status().map_err(failed)?.current_state == ServiceState::Stopped {
            service.start::<&str>(&[]).map_err(failed)?;
        }
        say!("Devup24 서비스를 등록하고 시작했습니다. 관리 화면: http://localhost:3000");
        Ok(())
    }

    pub fn uninstall() -> Result<(), String> {
        let manager = ServiceManager::local_computer(None::<&str>, ServiceManagerAccess::CONNECT)
            .map_err(failed)?;
        let Ok(service) = manager.open_service(
            NAME,
            ServiceAccess::QUERY_STATUS | ServiceAccess::STOP | ServiceAccess::DELETE,
        ) else {
            say!("등록된 Devup24 서비스가 없습니다.");
            return Ok(());
        };
        if service.query_status().map_err(failed)?.current_state != ServiceState::Stopped {
            let _ = service.stop();
            for _ in 0..30 {
                if service.query_status().map_err(failed)?.current_state == ServiceState::Stopped {
                    break;
                }
                std::thread::sleep(Duration::from_secs(1));
            }
        }
        service.delete().map_err(failed)?;
        say!("Devup24 서비스를 지웠습니다. 데이터(data 폴더)는 남아 있습니다.");
        Ok(())
    }

    define_windows_service!(ffi_service_main, service_main);

    pub fn dispatch() -> Result<(), String> {
        service_dispatcher::start(NAME, ffi_service_main).map_err(failed)
    }

    fn service_main(_arguments: Vec<OsString>) {
        let (stop, stopped) = tokio::sync::oneshot::channel::<()>();
        let stop = Mutex::new(Some(stop));
        let handler = move |control| match control {
            ServiceControl::Stop | ServiceControl::Shutdown => {
                if let Some(stop) = stop.lock().ok().and_then(|mut s| s.take()) {
                    let _ = stop.send(());
                }
                ServiceControlHandlerResult::NoError
            }
            ServiceControl::Interrogate => ServiceControlHandlerResult::NoError,
            _ => ServiceControlHandlerResult::NotImplemented,
        };
        let Ok(status) = service_control_handler::register(NAME, handler) else {
            return;
        };
        let report = |state, accepted| {
            let _ = status.set_service_status(ServiceStatus {
                service_type: ServiceType::OWN_PROCESS,
                current_state: state,
                controls_accepted: accepted,
                exit_code: ServiceExitCode::Win32(0),
                checkpoint: 0,
                wait_hint: Duration::from_secs(10),
                process_id: None,
            });
        };
        // No console here: the lines (the first setup code too) go to data\devup24.log.
        if let Some(bundle) = std::env::current_exe()
            .ok()
            .and_then(|exe| crate::web::Bundle::beside(&exe))
        {
            let data = bundle.data_dir();
            let _ = std::fs::create_dir_all(&data);
            crate::out::log_to(&data.join("devup24.log"));
        }
        report(
            ServiceState::Running,
            ServiceControlAccept::STOP | ServiceControlAccept::SHUTDOWN,
        );
        crate::runtime().block_on(crate::app(crate::cli::Command::Serve, async {
            let _ = stopped.await;
        }));
        report(ServiceState::Stopped, ServiceControlAccept::empty());
    }
}
