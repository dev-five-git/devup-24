//! The screens in an installed copy. The release folder keeps `web/` (Node and the vinext
//! standalone server) next to the devup24 binary, and `devup24` starts it beside the API:
//!
//!     devup24(.exe)
//!     web/node(.exe)
//!     web/server.js, web/dist, web/node_modules
//!     data/devup24.db
//!
//! Development (`cargo run`) and the container image have no `web/` beside the binary and
//! start the screens themselves, so nothing changes there.

use std::path::{Path, PathBuf};
use std::process::Stdio;
use tokio::process::{Child, Command};

#[derive(Debug, PartialEq, Eq)]
pub struct Bundle {
    pub root: PathBuf,
    node: PathBuf,
    server: PathBuf,
}

/// Where the screens and the API listen when bundled.
#[derive(Debug, PartialEq, Eq)]
pub struct Ports {
    /// The address people open: PORT, 3000 by default.
    pub web: u16,
    /// Only the screens call the API, on 127.0.0.1: DEVUP24_API_PORT, 8000 by default.
    pub api: u16,
}

impl Bundle {
    /// The bundle beside `exe`, or None when `web/node` or `web/server.js` is missing.
    pub fn beside(exe: &Path) -> Option<Self> {
        let root = exe.parent()?.to_path_buf();
        let web = root.join("web");
        let node = web.join(if cfg!(windows) { "node.exe" } else { "node" });
        let server = web.join("server.js");
        (node.is_file() && server.is_file()).then_some(Self { root, node, server })
    }

    /// `data/` beside the binary, so a service started from another folder finds the same file.
    pub fn data_dir(&self) -> PathBuf {
        self.root.join("data")
    }

    /// `log`: where the screens' output goes when devup24 has no console (the Windows service);
    /// None shares devup24's own stdout and stderr.
    pub fn spawn(&self, ports: &Ports, host: &str, log: Option<&Path>) -> std::io::Result<Child> {
        let mut command = Command::new(&self.node);
        command
            .arg(&self.server)
            .env("NODE_ENV", "production")
            .env("PORT", ports.web.to_string())
            .env("HOST", host)
            .env("DEVUP24_API_URL", format!("http://127.0.0.1:{}", ports.api))
            .stdin(Stdio::null())
            .kill_on_drop(true);
        if let Some(path) = log {
            let file = std::fs::File::options()
                .create(true)
                .append(true)
                .open(path)?;
            command.stdout(file.try_clone()?).stderr(file);
        }
        command.spawn()
    }
}

/// Resolves with the exit status when the screens stop; never without a bundle.
pub async fn exited(child: &mut Option<Child>) -> String {
    match child {
        Some(child) => match child.wait().await {
            Ok(status) => status.to_string(),
            Err(e) => e.to_string(),
        },
        None => std::future::pending().await,
    }
}

/// Ctrl+C, or SIGTERM from a service manager. Returning drops the screens' process
/// (kill_on_drop) before devup24 exits.
pub async fn stop_requested() {
    #[cfg(unix)]
    {
        use tokio::signal::unix::{SignalKind, signal};
        let mut term = signal(SignalKind::terminate()).expect("SIGTERM handler");
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {}
            _ = term.recv() => {}
        }
    }
    #[cfg(not(unix))]
    {
        let _ = tokio::signal::ctrl_c().await;
    }
}

/// PORT is the screens' port when bundled; the API moves to DEVUP24_API_PORT.
pub fn ports(port: Option<&str>, api_port: Option<&str>) -> Result<Ports, String> {
    let parse = |value: Option<&str>, name: &str, default: u16| match value {
        None | Some("") => Ok(default),
        Some(v) => v
            .parse::<u16>()
            .ok()
            .filter(|p| *p > 0)
            .ok_or_else(|| format!("{name}는 1~65535 사이의 숫자여야 합니다: {v}")),
    };
    let ports = Ports {
        web: parse(port, "PORT", 3000)?,
        api: parse(api_port, "DEVUP24_API_PORT", 8000)?,
    };
    if ports.web == ports.api {
        return Err(format!(
            "PORT와 DEVUP24_API_PORT가 같습니다({}). 서로 다른 포트를 쓰세요",
            ports.web
        ));
    }
    Ok(ports)
}

#[cfg(test)]
mod tests {
    use super::{Bundle, Ports, exited, ports};
    use std::fs;

    fn folder(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("devup24-web-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("web")).unwrap();
        dir
    }

    #[test]
    fn finds_node_and_server_beside_the_binary() {
        let dir = folder("found");
        let node = if cfg!(windows) { "node.exe" } else { "node" };
        fs::write(dir.join("web").join(node), "").unwrap();
        fs::write(dir.join("web/server.js"), "").unwrap();
        let bundle = Bundle::beside(&dir.join("devup24")).expect("bundle");
        assert_eq!(bundle.root, dir);
        assert_eq!(bundle.data_dir(), dir.join("data"));
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn no_bundle_without_node_or_server() {
        let dir = folder("missing");
        assert_eq!(Bundle::beside(&dir.join("devup24")), None);
        fs::write(dir.join("web/server.js"), "").unwrap();
        assert_eq!(Bundle::beside(&dir.join("devup24")), None);
        assert_eq!(Bundle::beside(std::path::Path::new("/")), None);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn port_is_the_screens_and_the_api_moves_aside() {
        assert_eq!(
            ports(None, None),
            Ok(Ports {
                web: 3000,
                api: 8000
            })
        );
        assert_eq!(
            ports(Some(""), Some("")),
            Ok(Ports {
                web: 3000,
                api: 8000
            })
        );
        assert_eq!(
            ports(Some("8080"), Some("18000")),
            Ok(Ports {
                web: 8080,
                api: 18000
            })
        );
        assert_eq!(
            ports(Some("0"), None),
            Err("PORT는 1~65535 사이의 숫자여야 합니다: 0".to_string())
        );
        assert_eq!(
            ports(None, Some("x")),
            Err("DEVUP24_API_PORT는 1~65535 사이의 숫자여야 합니다: x".to_string())
        );
        assert_eq!(
            ports(Some("8000"), None),
            Err("PORT와 DEVUP24_API_PORT가 같습니다(8000). 서로 다른 포트를 쓰세요".to_string())
        );
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn starts_the_screens_with_the_api_address() {
        use std::os::unix::fs::PermissionsExt;
        // A stand-in node that writes down what it was given.
        let dir = folder("spawn");
        let node = dir.join("web/node");
        fs::write(
            &node,
            "#!/bin/sh\necho \"$1 $PORT $HOST $DEVUP24_API_URL $NODE_ENV\" > \"$(dirname \"$0\")/seen\"\n",
        )
        .unwrap();
        fs::set_permissions(&node, fs::Permissions::from_mode(0o755)).unwrap();
        fs::write(dir.join("web/server.js"), "").unwrap();
        let bundle = Bundle::beside(&dir.join("devup24")).unwrap();
        let mut child = bundle
            .spawn(
                &Ports {
                    web: 3100,
                    api: 8100,
                },
                "0.0.0.0",
                None,
            )
            .unwrap();
        assert!(child.wait().await.unwrap().success());
        let seen = fs::read_to_string(dir.join("web/seen")).unwrap();
        assert_eq!(
            seen.trim(),
            format!(
                "{} 3100 0.0.0.0 http://127.0.0.1:8100 production",
                dir.join("web/server.js").display()
            )
        );
        fs::remove_dir_all(&dir).unwrap();
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn tells_when_the_screens_stop() {
        use std::os::unix::fs::PermissionsExt;
        let dir = folder("exit");
        let node = dir.join("web/node");
        fs::write(
            &node,
            "#!/bin/sh
exit 3
",
        )
        .unwrap();
        fs::set_permissions(&node, fs::Permissions::from_mode(0o755)).unwrap();
        fs::write(dir.join("web/server.js"), "").unwrap();
        let bundle = Bundle::beside(&dir.join("devup24")).unwrap();
        let mut child = Some(
            bundle
                .spawn(
                    &Ports {
                        web: 3100,
                        api: 8100,
                    },
                    "0.0.0.0",
                    None,
                )
                .unwrap(),
        );
        assert_eq!(exited(&mut child).await, "exit status: 3");
        // Without a bundle it never resolves.
        let none =
            tokio::time::timeout(std::time::Duration::from_millis(50), exited(&mut None)).await;
        assert!(none.is_err());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn without_a_console_the_screens_write_to_the_log() {
        use std::os::unix::fs::PermissionsExt;
        let dir = folder("log");
        let node = dir.join("web/node");
        fs::write(
            &node,
            "#!/bin/sh
echo started
echo broken >&2
",
        )
        .unwrap();
        fs::set_permissions(&node, fs::Permissions::from_mode(0o755)).unwrap();
        fs::write(dir.join("web/server.js"), "").unwrap();
        let log = dir.join("devup24.log");
        fs::write(
            &log, "before
",
        )
        .unwrap();
        let bundle = Bundle::beside(&dir.join("devup24")).unwrap();
        let mut child = bundle
            .spawn(
                &Ports {
                    web: 3100,
                    api: 8100,
                },
                "0.0.0.0",
                Some(&log),
            )
            .unwrap();
        assert!(child.wait().await.unwrap().success());
        // Appended after what was there, stdout and stderr both.
        assert_eq!(
            fs::read_to_string(&log).unwrap(),
            "before
started
broken
"
        );
        fs::remove_dir_all(&dir).unwrap();
    }
}
