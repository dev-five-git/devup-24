//! Output that never panics. println! and eprintln! panic when the reader of stdout or stderr
//! is gone ("devup24 setup-code | head -1", a restarted log collector), and inside the server
//! that panic would take monitoring down with it. These drop the line instead.
//!
//! A Windows service has no console: it sets a log file (data\devup24.log) and every line goes
//! there with its time, so the first setup code can still be found.

use std::fs::File;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

static LOG_FILE: OnceLock<Mutex<File>> = OnceLock::new();
static LOG_PATH: OnceLock<PathBuf> = OnceLock::new();

/// Sends say!/say_err! to `path` (appending) from now on; false when it cannot be opened.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn log_to(path: &Path) -> bool {
    let Ok(file) = File::options().create(true).append(true).open(path) else {
        return false;
    };
    let _ = LOG_PATH.set(path.to_path_buf());
    LOG_FILE.set(Mutex::new(file)).is_ok()
}

/// The log file, when there is one: the screens' process writes its output there too, since
/// without a console its writes to stdout fail.
pub(crate) fn log_path() -> Option<&'static Path> {
    LOG_PATH.get().map(PathBuf::as_path)
}

pub(crate) fn write_line(error: bool, line: std::fmt::Arguments) {
    write_to(LOG_FILE.get(), error, line);
}

fn write_to(file: Option<&Mutex<File>>, error: bool, line: std::fmt::Arguments) {
    if let Some(file) = file {
        if let Ok(mut file) = file.lock() {
            let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S%:z");
            let _ = writeln!(file, "{now} {line}");
        }
        return;
    }
    let _ = if error {
        writeln!(std::io::stderr().lock(), "{line}")
    } else {
        writeln!(std::io::stdout().lock(), "{line}")
    };
}

/// println! that ignores a closed stdout.
macro_rules! say {
    ($($arg:tt)*) => {
        $crate::out::write_line(false, format_args!($($arg)*))
    };
}

/// eprintln! that ignores a closed stderr.
macro_rules! say_err {
    ($($arg:tt)*) => {
        $crate::out::write_line(true, format_args!($($arg)*))
    };
}

#[cfg(test)]
mod tests {
    use super::write_to;
    use std::sync::Mutex;

    #[test]
    fn a_log_file_gets_the_lines_with_their_time() {
        let path = std::env::temp_dir().join(format!("devup24-log-{}.log", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let file = std::fs::File::options()
            .create(true)
            .append(true)
            .open(&path)
            .unwrap();
        let sink = Mutex::new(file);
        write_to(
            Some(&sink),
            false,
            format_args!("첫 설정 코드: {}", 12345678),
        );
        write_to(Some(&sink), true, format_args!("실패"));
        let text = std::fs::read_to_string(&path).unwrap();
        let lines: Vec<_> = text.lines().collect();
        assert_eq!(lines.len(), 2);
        assert!(lines[0].ends_with(" 첫 설정 코드: 12345678"), "{text}");
        assert!(lines[1].ends_with(" 실패"));
        // "2026-12-22 00:30:00+09:00 …"
        assert_eq!(lines[0].as_bytes()[4], b'-');
        std::fs::remove_file(&path).unwrap();
    }

    #[test]
    fn without_a_file_lines_go_to_the_console() {
        // Nothing to assert on the console itself; it must not panic.
        write_to(None, false, format_args!("ok"));
        write_to(None, true, format_args!("ok"));
    }
}
