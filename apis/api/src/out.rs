//! Output that never panics. println! and eprintln! panic when the reader of stdout or stderr
//! is gone ("devup24 setup-code | head -1", a restarted log collector), and inside the server
//! that panic would take monitoring down with it. These drop the line instead.

/// println! that ignores a closed stdout.
macro_rules! say {
    ($($arg:tt)*) => {{
        use std::io::Write as _;
        let _ = writeln!(std::io::stdout().lock(), $($arg)*);
    }};
}

/// eprintln! that ignores a closed stderr.
macro_rules! say_err {
    ($($arg:tt)*) => {{
        use std::io::Write as _;
        let _ = writeln!(std::io::stderr().lock(), $($arg)*);
    }};
}
