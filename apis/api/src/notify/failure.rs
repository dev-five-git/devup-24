//! What a failed send reads like on screens (SCR-06-2 보낸 알림, SCR-07 최근 발송, 07-5 시험 실패).
//! The notifier's error keeps the library's text for the record; screens get short Korean.

use super::naver_works::{EMPTY, LOST, Step, out_of_reach, stopped_at};
use super::webhook;

use serde::Serialize;
use vespera::Schema;

/// A failed send, worded for people.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Failure {
    /// Short, for lists: 채널을 찾을 수 없음, 응답 없음 (시간 초과), 응답 코드 500….
    pub reason: String,
    /// A sentence for 시험 실패: 채널을 찾을 수 없습니다 (404 channel_not_found).
    pub title: String,
    /// What to do about it; only the [시험 보내기] box shows it (lists keep the reason).
    pub hint: String,
}

fn failure(reason: &str, title: impl Into<String>, hint: &str) -> Failure {
    Failure {
        reason: reason.to_string(),
        title: title.into(),
        hint: hint.to_string(),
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

/// 네이버웍스 (07-4-2, 07-4-6, 07-4-7): the step it stopped at says what to look at.
fn works_failure(error: &str, step: Step) -> Failure {
    if out_of_reach(error) {
        return failure(
            "네이버웍스에 연결하지 못함",
            "네이버웍스에 연결하지 못했습니다",
            "서버의 인터넷 연결을 확인하고 잠시 뒤 다시 시험해 주세요.",
        );
    }
    // Without a code it stopped here: a key that does not sign, or an answer without a token.
    let (code, word) = answer(error).unwrap_or((400, None));
    let (reason, check) = match step {
        Step::Token => (
            "토큰을 받지 못함",
            "Client Secret과 Private Key가 같은 앱의 것인지 확인해 주세요.",
        ),
        Step::Channel => (
            "채널을 찾을 수 없음",
            "받을 채널 ID가 맞는지, 그 채널에 봇을 초대했는지 확인해 주세요.",
        ),
        Step::Message => (
            "메시지를 보내지 못함",
            "앱에 bot 권한이 켜져 있는지, 봇이 아직 그 채널에 있는지 확인해 주세요.",
        ),
    };
    let stopped = format!("{}에서 멈췄습니다.", step.label());
    // Neither is about what was typed.
    if code == 429 {
        return failure(
            "요청이 너무 많음",
            TEST_FAILED,
            &format!(
                "{stopped} 네이버웍스의 1분 호출 횟수를 넘었습니다. 잠시 뒤 다시 시험해 주세요."
            ),
        );
    }
    if code >= 500 {
        return failure(
            &format!("응답 코드 {code}"),
            TEST_FAILED,
            &format!(
                "{stopped} 네이버웍스가 응답 코드 {code}로 답했습니다. 잠시 뒤 다시 시험해 주세요."
            ),
        );
    }
    // An alert goes straight to the 메시지방, so that it is gone shows here.
    let gone =
        step == Step::Message && (code == 404 || word.is_some_and(|w| w.contains("CHANNEL")));
    failure(
        if gone {
            "채널을 찾을 수 없음"
        } else {
            reason
        },
        TEST_FAILED,
        &format!("{stopped} {check}"),
    )
}

const TEST_FAILED: &str = "시험 메시지를 보내지 못했습니다";

/// 웹훅 (07-10-6, 명세 99:22474): the address and what listens there are the customer's own, so a 403
/// is about the token and not a webhook turned off.
fn webhook_failure(error: &str) -> Failure {
    const CHECK_ADDRESS: &str = "주소가 맞는지 확인해 주세요.";
    if error.contains(webhook::LOST) {
        return failure(
            "받을 주소를 읽지 못함",
            webhook::LOST,
            "열쇠 파일(secret.key)이 바뀌었습니다. 받을 주소와 요청 머리글을 다시 넣어 주세요.",
        );
    }
    // 13-5-9: the 설정 파일 had none.
    if error.contains(webhook::EMPTY) {
        return failure(
            "받을 주소가 비어 있음",
            webhook::EMPTY,
            "가져온 설정에 값이 없습니다. 받을 주소와 요청 머리글을 다시 넣어 주세요.",
        );
    }
    if let Some((code, _)) = answer(error) {
        return match code {
            300..=399 => failure(
                "주소가 옮겨짐",
                format!("주소가 다른 곳으로 옮겨졌습니다 ({code})"),
                "새 주소로 바꿔 주세요.",
            ),
            401 | 403 => failure(
                "받는 쪽이 거절함",
                format!("받는 쪽이 거절했습니다 ({code})"),
                "요청 머리글의 토큰을 확인해 주세요.",
            ),
            404 | 410 => failure(
                "받을 주소를 찾을 수 없음",
                format!("받을 주소를 찾을 수 없습니다 ({code})"),
                CHECK_ADDRESS,
            ),
            429 | 500.. => failure(
                &format!("응답 코드 {code}"),
                format!("받는 쪽에서 문제가 났습니다 ({code})"),
                "받는 쪽의 기록을 확인하고 다시 시험해 주세요.",
            ),
            _ => failure(
                &format!("응답 코드 {code}"),
                format!("받는 쪽이 이 내용을 받지 않았습니다 ({code})"),
                "받는 쪽이 이 JSON을 받도록 되어 있는지 확인해 주세요.",
            ),
        };
    }
    let lower = error.to_lowercase();
    if lower.contains("timed out") || lower.contains("timeout") {
        return failure(
            "응답 없음 (시간 초과)",
            "받는 쪽이 응답하지 않았습니다 (시간 초과)",
            "받는 쪽은 15초 안에 답해야 합니다.",
        );
    }
    if lower.contains("certificate") {
        return failure(
            "인증서를 믿을 수 없음",
            "받는 쪽의 인증서를 믿을 수 없습니다",
            "인증서가 만료됐거나 사내에서 만든 것인지 확인해 주세요.",
        );
    }
    if lower.contains("connection refused") {
        return failure("연결 거부", "받는 쪽이 연결을 거부했습니다", CHECK_ADDRESS);
    }
    if lower.contains("dns error") || lower.contains("failed to lookup address") {
        return failure(
            "주소를 찾을 수 없음",
            "주소를 찾을 수 없습니다",
            CHECK_ADDRESS,
        );
    }
    failure(
        "보내지 못함",
        "보내지 못했습니다",
        "주소를 확인한 뒤 다시 시험해 주세요.",
    )
}

/// The value of a 웹훅 that a failed test puts in question (명세 99:22474).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Schema)]
#[serde(rename_all = "camelCase")]
pub enum InQuestion {
    WebhookUrl,
    RequestHeaders,
}

pub fn in_question(error: &str) -> Option<InQuestion> {
    let error = error.strip_prefix(webhook::MARK)?;
    match answer(error) {
        Some((401 | 403, _)) => Some(InQuestion::RequestHeaders),
        Some((300..=399 | 404 | 410, _)) => Some(InQuestion::WebhookUrl),
        Some(_) => None,
        None => {
            let lower = error.to_lowercase();
            [
                "connection refused",
                "dns error",
                "failed to lookup address",
            ]
            .iter()
            .any(|w| lower.contains(w))
            .then_some(InQuestion::WebhookUrl)
        }
    }
}

pub fn describe(error: &str) -> Failure {
    const CHECK_URL: &str = "웹훅 주소가 맞는지 확인해 주세요.";
    if let Some(error) = error.strip_prefix(webhook::MARK) {
        return webhook_failure(error);
    }
    if let Some(step) = stopped_at(error) {
        return works_failure(error, step);
    }
    if error.contains(LOST) {
        return failure(
            "인증 값을 읽지 못함",
            LOST,
            "열쇠 파일(secret.key)이 바뀌었습니다. Client Secret과 Private Key를 다시 넣어 주세요.",
        );
    }
    // 13-5-9: the 설정 파일 had none.
    if error.contains(EMPTY) {
        return failure(
            "인증 값이 비어 있음",
            EMPTY,
            "가져온 설정에 값이 없습니다. Client Secret과 Private Key를 다시 넣어 주세요.",
        );
    }
    if error.contains(super::WEBHOOK_EMPTY) {
        return failure(
            "웹훅 주소가 비어 있음",
            super::WEBHOOK_EMPTY,
            "가져온 설정에 값이 없습니다. 웹훅 주소를 다시 넣어 주세요.",
        );
    }
    if let Some((code, word)) = answer(error) {
        let shown = match word {
            Some(w) => format!("{code} {w}"),
            None => code.to_string(),
        };
        return match (code, word) {
            // Neither service moves its webhooks: a part of the address is wrong or missing (유진 12/23).
            (300..=399, _) => failure(
                "웹훅 주소가 맞지 않음",
                format!("웹훅 주소가 맞지 않습니다 ({code})"),
                "웹훅 주소를 다시 복사해서 처음부터 끝까지 넣어 주세요.",
            ),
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
    if error.contains(super::WEBHOOK_LOST) {
        return failure(
            "저장한 주소를 읽지 못함",
            "저장한 웹훅 주소를 읽지 못했습니다",
            "열쇠 파일(secret.key)이 바뀌었습니다. 웹훅 주소를 다시 넣어 주세요.",
        );
    }
    if error.contains(super::PASSWORD_LOST) {
        return failure(
            "저장한 비밀번호를 읽지 못함",
            "저장한 메일 비밀번호를 읽지 못했습니다",
            "열쇠 파일(secret.key)이 바뀌었습니다. 설정에서 메일 비밀번호를 다시 넣어 주세요.",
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
        return Some(failure(
            "메일 서버 로그인 실패",
            "메일 서버가 로그인을 받아 주지 않았습니다",
            CHECK_LOGIN,
        ));
    }
    if lower.contains("certificate expired") {
        return Some(failure(
            "인증서 만료",
            "메일 서버의 인증서가 만료됐습니다",
            CHECK_CERT,
        ));
    }
    if lower.contains("notvalidforname") || lower.contains("not valid for name") {
        return Some(failure(
            "인증서 주소 불일치",
            "메일 서버의 인증서가 이 주소의 것이 아닙니다",
            CHECK_CERT,
        ));
    }
    if lower.contains("invalid peer certificate") {
        return Some(failure(
            "믿을 수 없는 인증서",
            "메일 서버의 인증서를 믿을 수 없습니다",
            CHECK_CERT,
        ));
    }
    // TLS spoken to a STARTTLS port (or the other way round).
    if lower.contains("corrupt message") || lower.contains("wrong version number") {
        return Some(failure(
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

    /// 07-4-2, 07-4-6, 07-4-7: where it stopped says what to look at.
    #[rstest::rstest]
    #[case::secret(
        "네이버웍스 토큰 받기: 응답 코드 401 (invalid_client)",
        "토큰을 받지 못함",
        "토큰 받기에서 멈췄습니다. Client Secret과 Private Key가 같은 앱의 것인지 확인해 주세요."
    )]
    #[case::signing(
        "네이버웍스 토큰 받기: Private Key로 서명하지 못했습니다",
        "토큰을 받지 못함",
        "토큰 받기에서 멈췄습니다. Client Secret"
    )]
    #[case::channel(
        "네이버웍스 채널 찾기: 응답 코드 404 (CHANNEL_NOT_EXIST)",
        "채널을 찾을 수 없음",
        "채널 찾기에서 멈췄습니다. 받을 채널 ID가 맞는지, 그 채널에 봇을 초대했는지 확인해 주세요."
    )]
    #[case::scope(
        "네이버웍스 메시지 보내기: 응답 코드 403 (FORBIDDEN)",
        "메시지를 보내지 못함",
        "메시지 보내기에서 멈췄습니다. 앱에 bot 권한이 켜져 있는지"
    )]
    #[case::gone(
        "네이버웍스 메시지 보내기: 응답 코드 404 (CHANNEL_NOT_EXIST)",
        "채널을 찾을 수 없음",
        "메시지 보내기에서 멈췄습니다."
    )]
    #[case::too_many(
        "네이버웍스 메시지 보내기: 응답 코드 429 (TOO_MANY_REQUESTS)",
        "요청이 너무 많음",
        "메시지 보내기에서 멈췄습니다. 네이버웍스의 1분 호출 횟수"
    )]
    #[case::theirs(
        "네이버웍스 채널 찾기: 응답 코드 503",
        "응답 코드 503",
        "채널 찾기에서 멈췄습니다. 네이버웍스가 응답 코드 503"
    )]
    fn naver_works_stops(#[case] error: &str, #[case] reason: &str, #[case] hint: &str) {
        let f = describe(error);
        assert_eq!((f.reason.as_str(), f.title.as_str()), (reason, TEST_FAILED));
        assert!(f.hint.starts_with(hint), "{}", f.hint);
    }

    #[test]
    fn naver_works_out_of_reach_and_lost() {
        let away = describe(
            "네이버웍스 토큰 받기: 발송 실패: error sending request: tcp connect error: Connection refused",
        );
        assert_eq!(away.title, "네이버웍스에 연결하지 못했습니다");
        assert_eq!(describe(LOST).reason, "인증 값을 읽지 못함");
        assert_eq!(describe(EMPTY).reason, "인증 값이 비어 있음");
        let webhook = describe(crate::notify::WEBHOOK_EMPTY);
        assert_eq!(webhook.reason, "웹훅 주소가 비어 있음");
        assert!(webhook.hint.starts_with("가져온 설정에 값이 없습니다"));
    }

    #[test]
    fn webhook_answers() {
        let of = |error: &str| {
            let error = format!("{}{error}", webhook::MARK);
            let f = describe(&error);
            (f.reason, f.title, f.hint, in_question(&error))
        };
        let words = |reason: &str, title: &str, hint: &str, at| {
            (reason.to_string(), title.to_string(), hint.to_string(), at)
        };
        const URL: Option<InQuestion> = Some(InQuestion::WebhookUrl);
        const HEADERS: Option<InQuestion> = Some(InQuestion::RequestHeaders);
        // 07-10-6, 명세 99:22474.
        for (error, wanted) in [
            (
                "발송 실패: 응답 코드 301",
                words(
                    "주소가 옮겨짐",
                    "주소가 다른 곳으로 옮겨졌습니다 (301)",
                    "새 주소로 바꿔 주세요.",
                    URL,
                ),
            ),
            (
                "발송 실패: 응답 코드 403",
                words(
                    "받는 쪽이 거절함",
                    "받는 쪽이 거절했습니다 (403)",
                    "요청 머리글의 토큰을 확인해 주세요.",
                    HEADERS,
                ),
            ),
            (
                "발송 실패: 응답 코드 410",
                words(
                    "받을 주소를 찾을 수 없음",
                    "받을 주소를 찾을 수 없습니다 (410)",
                    "주소가 맞는지 확인해 주세요.",
                    URL,
                ),
            ),
            (
                "발송 실패: 응답 코드 400",
                words(
                    "응답 코드 400",
                    "받는 쪽이 이 내용을 받지 않았습니다 (400)",
                    "받는 쪽이 이 JSON을 받도록 되어 있는지 확인해 주세요.",
                    None,
                ),
            ),
            (
                "발송 실패: 응답 코드 500",
                words(
                    "응답 코드 500",
                    "받는 쪽에서 문제가 났습니다 (500)",
                    "받는 쪽의 기록을 확인하고 다시 시험해 주세요.",
                    None,
                ),
            ),
            (
                "발송 실패: error sending request: operation timed out",
                words(
                    "응답 없음 (시간 초과)",
                    "받는 쪽이 응답하지 않았습니다 (시간 초과)",
                    "받는 쪽은 15초 안에 답해야 합니다.",
                    None,
                ),
            ),
            (
                "발송 실패: client error (Connect): invalid peer certificate: UnknownIssuer",
                words(
                    "인증서를 믿을 수 없음",
                    "받는 쪽의 인증서를 믿을 수 없습니다",
                    "인증서가 만료됐거나 사내에서 만든 것인지 확인해 주세요.",
                    None,
                ),
            ),
        ] {
            assert_eq!(of(error), wanted);
        }
        for (error, reason, at) in [
            (
                "tcp connect error: Connection refused (os error 61)",
                "연결 거부",
                URL,
            ),
            (
                "dns error: failed to lookup address",
                "주소를 찾을 수 없음",
                URL,
            ),
            (webhook::LOST, "받을 주소를 읽지 못함", None),
            (webhook::EMPTY, "받을 주소가 비어 있음", None),
        ] {
            let (told, _, _, asked) = of(error);
            assert_eq!((told.as_str(), asked), (reason, at));
        }
        // Only of a 웹훅.
        assert_eq!(in_question("발송 실패: 응답 코드 404"), None);
    }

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
        for error in [
            "발송 실패: 응답 코드 302",
            "발송 실패: 응답 코드 302 (Found)",
        ] {
            assert_eq!(
                describe(error),
                failure(
                    "웹훅 주소가 맞지 않음",
                    "웹훅 주소가 맞지 않습니다 (302)",
                    "웹훅 주소를 다시 복사해서 처음부터 끝까지 넣어 주세요."
                )
            );
        }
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
        let cert = mail("Connection error: invalid peer certificate: UnknownIssuer");
        assert_eq!(cert.hint, "메일 서버의 인증서를 확인해 주세요.");
        let other = mail("permanent error (550): mailbox unavailable");
        assert_eq!(other.reason, "메일을 보내지 못함");
        assert_eq!(describe("응답 코드 abc").reason, "보내지 못함");
    }
}
