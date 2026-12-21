import type { IconName } from '@/components/common/Icon'
import type { MonitorKind } from '@/components/dashboard/labels'

/** The kinds on 감시 종류 고르기 (SCR-05 11:11614), in its order. */
export const KINDS: {
  kind: MonitorKind
  icon: IconName
  title: string
  description: string
}[] = [
  {
    description: '응답 코드와 응답 시간, 화면 속 글자(키워드)를 봅니다',
    icon: 'globe-simple',
    kind: 'http',
    title: '웹',
  },
  {
    description: 'API 응답 속 값이 기대값과 같은지 봅니다',
    icon: 'code',
    kind: 'json',
    title: 'JSON 값',
  },
  {
    description: '서버의 특정 포트가 열려 있는지 봅니다',
    icon: 'plugs-connected',
    kind: 'port',
    title: '포트',
  },
  {
    description: '서버가 네트워크에 살아 있는지 봅니다',
    icon: 'heartbeat',
    kind: 'ping',
    title: 'Ping',
  },
  {
    description: '도메인 주소가 바르게 연결되는지 봅니다',
    icon: 'link-simple',
    kind: 'dns',
    title: 'DNS',
  },
  {
    description:
      '백업 같은 예약 작업이 제때 끝났는지, 작업이 보내는 신호로 봅니다',
    icon: 'clock-countdown',
    kind: 'heartbeat',
    title: '배치 작업',
  },
]

export function isKind(value: string | undefined): value is MonitorKind {
  return KINDS.some((k) => k.kind === value)
}
