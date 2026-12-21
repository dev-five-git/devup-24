//! What a failed send reads like on screens (SCR-06-2 보낸 알림, SCR-07 최근 발송, 07-5 시험 실패).
//! The notifier's error keeps the library's text for the record; screens get short Korean.

/// A failed send, worded for people.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Failure {
    /// Short, for lists: 채널을 찾을 수 없음, 응답 없음 (시간 초과), 응답 코드 500….
    pub reason: String,
    /// A sentence for 시험 실패: 채널을 찾을 수 없습니다 (404 channel_not_found).
    pub title: String,
    /// What to do about it; only the [시험 보내기] box shows it (lists keep the reason).
    pub hint: String,
    /// The fix is on /settings (the mail server): the box adds [설정에서 바꾸기] (07 명세).
    pub in_settings: bool,
}

fn failure(reason: &str, title: impl Into<String>, hint: &str) -> Failure {
    Failure {
        reason: reason.to_string(),
        title: title.into(),
        hint: hint.to_string(),
        in_settings: false,
    }
}

fn mail_server(reason: &str, title: &str, hint: &str) -> Failure {
    Failure {
        in_settings: true,
        ..failure(reason, title, hint)
    }
}

/// The status code and the short word the service answered with, from
/// "발송 실패: 응답 코드 404 (channel_not_found)".
fn answer(error: &str) -> Option<(u16, Option<&str>)> {
    let rest = &error[error.find("응답 코드 ")? + "응답 코드 ".len()..];
    let digits: String = rest.chars().take_while(char::is_ascii_digit).collect();
    let code = digits.parse().ok()?;
    let word = rest
        .split_once('(')
        .and_then(|(_, w)| w.split_once(')'))
        .map(|(w, _)| w.trim())
        .filter(|w| !w.is_empty());
    Some((code, word))
}

pub fn describe(error: &str) -> Failure {
    const CHECK_URL: &str = "웹훅 주소가 맞는지 확인해 주세요.";
    if let Some((code, word)) = answer(error) {
        let shown = match word {
            Some(w) => format!("{code} {w}"),
            None => code.to_string(),
        };
        return match (code, word) {
            (404, Some("channel_not_found")) => failure(
                "채널을 찾을 수 없음",
                format!("채널을 찾을 수 없습니다 ({shown})"),
                "Slack에서 채널이 지워졌거나 웹훅이 꺼졌을 수 있습니다. 주소를 확인해 주세요.",
            ),
            (404, _) => failure(
                "웹훅을 찾을 수 없음",
                format!("웹훅을 찾을 수 없습니다 ({shown})"),
                CHECK_URL,
            ),
            (403 | 410, _) => failure(
                "웹훅이 꺼져 있음",
                format!("웹훅이 꺼져 있습니다 ({shown})"),
                "웹훅이 꺼졌거나 지워졌습니다. 새 웹훅 주소를 넣어 주세요.",
            ),
            _ => failure(
                &format!("응답 코드 {code}"),
                format!("받는 쪽이 거절했습니다 ({shown})"),
                "잠시 뒤 다시 시험해 주세요. 계속되면 주소를 확인해 주세요.",
            ),
        };
    }
    let lower = error.to_lowercase();
    if lower.contains("timed out") || lower.contains("timeout") {
        return failure(
            "응답 없음 (시간 초과)",
            "받는 쪽이 응답하지 않았습니다 (시간 초과)",
            "잠시 뒤 다시 시험해 주세요.",
        );
    }
    if lower.contains("connection refused") {
        return failure("연결 거부", "받는 쪽이 연결을 거부했습니다", CHECK_URL);
    }
    if lower.contains("dns error") || lower.contains("failed to lookup address") {
        return failure(
            "주소를 찾을 수 없음",
            "웹훅 주소를 찾을 수 없습니다",
            CHECK_URL,
        );
    }
    if error.contains("메일 서버(SMTP)가 설정되지 않았습니다") {
        return failure(
            "메일 서버 없음",
            "메일 서버가 아직 없습니다",
            "메일 서버(SMTP)를 먼저 정해 주세요.",
        );
    }
    if let Some(mail) = mail_failure(&lower) {
        return mail;
    }
    if error.contains("메일") || lower.contains("smtp") {
        return failure(
            "메일을 보내지 못함",
            "메일을 보내지 못했습니다",
            "설정에서 메일 서버 정보를 확인해 주세요.",
        );
    }
    failure(
        "보내지 못함",
        "보내지 못했습니다",
        "주소를 확인한 뒤 다시 시험해 주세요.",
    )
}

/// Mail failures seen against real servers (smtp.gmail.com 587/465, badssl.com): the login the
/// server asks for, its certificate, and a security setting that does not fit the port.
fn mail_failure(lower: &str) -> Option<Failure> {
    // Wording of the 07 명세 (검수 00:01).
    const CHECK_LOGIN: &str = "설정의 아이디와 비밀번호를 확인해 주세요.";
    const CHECK_CERT: &str = "메일 서버의 인증서를 확인해 주세요.";
    if lower.contains("authentication") || lower.contains("(530)") || lower.contains("(535)") {
        return Some(mail_server(
            "메일 서버 로그인 실패",
            "메일 서버가 로그인을 받아 주지 않았습니다",
            CHECK_LOGIN,
        ));
    }
    if lower.contains("certificate expired") {
        return Some(mail_server(
            "인증서 만료",
            "메일 서버의 인증서가 만료됐습니다",
            CHECK_CERT,
        ));
    }
    if lower.contains("notvalidforname") || lower.contains("not valid for name") {
        return Some(mail_server(
            "인증서 주소 불일치",
            "메일 서버의 인증서가 이 주소의 것이 아닙니다",
            CHECK_CERT,
        ));
    }
    if lower.contains("invalid peer certificate") {
        return Some(mail_server(
            "믿을 수 없는 인증서",
            "메일 서버의 인증서를 믿을 수 없습니다",
            CHECK_CERT,
        ));
    }
    // TLS spoken to a STARTTLS port (or the other way round).
    if lower.contains("corrupt message") || lower.contains("wrong version number") {
        return Some(mail_server(
            "보안 방식이 맞지 않음",
            "메일 서버와 보안 방식이 맞지 않습니다",
            "포트 587은 보통 STARTTLS, 465는 TLS를 씁니다.",
        ));
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slack_and_status_answers() {
        let gone = describe("발송 실패: 응답 코드 404 (channel_not_found)");
        assert_eq!(gone.reason, "채널을 찾을 수 없음");
        assert_eq!(
            gone.title,
            "채널을 찾을 수 없습니다 (404 channel_not_found)"
        );
        assert!(gone.hint.starts_with("Slack에서 채널이 지워졌거나"));
        assert_eq!(
            describe("발송 실패: 응답 코드 404").reason,
            "웹훅을 찾을 수 없음"
        );
        assert_eq!(
            describe("발송 실패: 응답 코드 403 (invalid_token)").title,
            "웹훅이 꺼져 있습니다 (403 invalid_token)"
        );
        assert_eq!(
            describe("발송 실패: 응답 코드 410").reason,
            "웹훅이 꺼져 있음"
        );
        let busy = describe("발송 실패: 응답 코드 500 ()");
        assert_eq!(busy.reason, "응답 코드 500");
        assert_eq!(busy.title, "받는 쪽이 거절했습니다 (500)");
    }

    #[test]
    fn network_and_mail_failures() {
        assert_eq!(
            describe("발송 실패: error sending request: operation timed out").reason,
            "응답 없음 (시간 초과)"
        );
        assert_eq!(
            describe("발송 실패: tcp connect error: Connection refused (os error 61)").reason,
            "연결 거부"
        );
        assert_eq!(
            describe("발송 실패: dns error: failed to lookup address information").reason,
            "주소를 찾을 수 없음"
        );
        assert_eq!(
            describe("메일 서버(SMTP)가 설정되지 않았습니다").reason,
            "메일 서버 없음"
        );
        assert_eq!(
            describe("SMTP 550 mailbox unavailable").reason,
            "메일을 보내지 못함"
        );
        assert_eq!(describe("알 수 없음").reason, "보내지 못함");
        // The library's words from real servers (smtp.gmail.com 587 and 465, expired.badssl.com).
        let mail = |e: &str| describe(&format!("메일 발송 실패: {e}"));
        let login = mail(
            "permanent error (530): 5.7.0 Authentication Required. For more information, go to https://support.google.com/",
        );
        assert_eq!(login.reason, "메일 서버 로그인 실패");
        assert_eq!(login.title, "메일 서버가 로그인을 받아 주지 않았습니다");
        assert_eq!(login.hint, "설정의 아이디와 비밀번호를 확인해 주세요.");
        assert!(login.in_settings);
        assert_eq!(
            mail("permanent error (535): 5.7.8 Username and Password not accepted").reason,
            "메일 서버 로그인 실패"
        );
        assert_eq!(
            mail("Connection error: Connection error: invalid peer certificate: certificate expired: verification time 1797865041 (UNIX)").reason,
            "인증서 만료"
        );
        assert_eq!(
            mail("Connection error: invalid peer certificate: NotValidForName").reason,
            "인증서 주소 불일치"
        );
        assert_eq!(
            mail("Connection error: invalid peer certificate: UnknownIssuer").reason,
            "믿을 수 없는 인증서"
        );
        let port = mail(
            "Connection error: Connection error: received corrupt message of type InvalidContentType",
        );
        assert_eq!(port.reason, "보안 방식이 맞지 않음");
        assert_eq!(port.hint, "포트 587은 보통 STARTTLS, 465는 TLS를 씁니다.");
        assert!(port.in_settings);
        let cert = mail("Connection error: invalid peer certificate: UnknownIssuer");
        assert_eq!(cert.hint, "메일 서버의 인증서를 확인해 주세요.");
        assert!(cert.in_settings);
        let other = mail("permanent error (550): mailbox unavailable");
        assert_eq!(other.reason, "메일을 보내지 못함");
        assert!(!other.in_settings);
        assert!(!describe("응답 코드 404 (channel_not_found)").in_settings);
        assert_eq!(describe("응답 코드 abc").reason, "보내지 못함");
    }
}
