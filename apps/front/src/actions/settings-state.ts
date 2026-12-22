/** What answered at the 외부 접속 주소, and when it was asked. */
export interface AddressCheck {
  result: 'reachable' | 'unreachable' | 'otherServer'
  checkedAt: string
}
