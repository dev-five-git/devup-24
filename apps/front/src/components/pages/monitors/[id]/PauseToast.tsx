import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'

import type { usePause } from './usePause'

/** 04-7 (49:47895): after [일시 정지]. Outside the form, whose reset would empty it. */
export function PauseToast({
  id,
  toast,
  onClose,
}: ReturnType<typeof usePause>['result']) {
  return (
    <ToastRegion>
      {toast && <Toast key={id} {...toast} onClose={onClose} />}
    </ToastRegion>
  )
}
