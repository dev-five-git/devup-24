import { TextLink } from '@/components/common/TextLink'

/** [받은 내용 보기] and [받은 내용 접기] (04 49:47827, 49:47846). */
export function ReceivedToggle({
  onToggle,
  open,
  panelId,
}: {
  onToggle: () => void
  open: boolean
  panelId: string
}) {
  return (
    <TextLink
      aria-controls={open ? panelId : undefined}
      aria-expanded={open}
      icon={open ? 'caret-up' : 'caret-down'}
      onClick={onToggle}
      size="touch"
      type="button"
    >
      {open ? '받은 내용 접기' : '받은 내용 보기'}
    </TextLink>
  )
}
