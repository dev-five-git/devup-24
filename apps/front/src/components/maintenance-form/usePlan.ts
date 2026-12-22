import { useEffect, useState } from 'react'

import { planTurns } from '@/actions/maintenances'
import type { DraftBody, Plan } from '@/lib/maintenance-form'

/** A pause in typing before the server is asked. */
export const PLAN_WAIT_MS = 300

/** 앞으로 5번 and 겹침 (SCR-10-3) for the times as they stand; null when there is no telling. */
export function usePlan(
  id: number | null,
  body: DraftBody,
  initial: Plan | null,
): Plan | null {
  // Only what the times depend on, so that writing the title asks nothing.
  const asked = JSON.stringify({
    ...body,
    byTag: false,
    description: null,
    monitorIds: [],
    pageIds: [],
    tagNames: [],
    title: '',
  })
  const [known, setKnown] = useState({
    asked: initial ? asked : '',
    plan: initial,
  })
  useEffect(() => {
    if (known.asked === asked) return
    let here = true
    const timer = setTimeout(async () => {
      const plan = await planTurns(id, JSON.parse(asked)).catch(() => null)
      if (here) setKnown({ asked, plan })
    }, PLAN_WAIT_MS)
    return () => {
      here = false
      clearTimeout(timer)
    }
  }, [asked, id, known.asked])
  return known.plan
}
