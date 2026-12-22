import { Grid } from '@devup-ui/react'

import { FormCard } from '@/components/common/FormCard'
import { SelectField } from '@/components/common/SelectField'
import {
  COUNTS,
  type FieldErrors,
  INTERVALS,
  type MonitorValues,
  RENOTIFY,
  TIMEOUTS,
} from '@/lib/monitor-form'

/** 확인 방법 (SCR-05-2 4:4311): how often, how long to wait, and how many misses make an outage. */
export function CheckFields({
  values,
  errors,
}: {
  values: MonitorValues
  errors: FieldErrors
}) {
  return (
    <FormCard
      description="한 번 실패로 바로 알림이 가지 않도록 연속 실패 횟수를 정합니다."
      title="확인 방법"
    >
      <Grid
        gap="16px"
        gridTemplateColumns={['1fr', '1fr 1fr', 'repeat(4, 1fr)']}
      >
        <SelectField
          defaultValue={values.intervalSeconds}
          helper="최소 20초 · 최대 24시간"
          label="확인 주기"
          name="intervalSeconds"
          options={INTERVALS}
        />
        <SelectField
          defaultValue={values.timeoutSeconds}
          error={errors.timeoutSeconds}
          helper="주기보다 짧아야 합니다"
          label="시간 제한"
          name="timeoutSeconds"
          options={TIMEOUTS}
        />
        <SelectField
          defaultValue={values.failureThreshold}
          helper="1~10번"
          label="장애로 볼 연속 실패"
          name="failureThreshold"
          options={COUNTS}
        />
        <SelectField
          defaultValue={values.recoveryThreshold}
          helper="1~10번"
          label="회복으로 볼 연속 성공"
          name="recoveryThreshold"
          options={COUNTS}
        />
      </Grid>
      <Grid gap="16px" gridTemplateColumns={['1fr', null, 'repeat(2, 1fr)']}>
        <SelectField
          defaultValue={values.renotifyMinutes}
          helper="끔 · 10분 · 30분 · 1시간 · 6시간 · 24시간"
          label="장애가 이어질 때 다시 알림"
          name="renotifyMinutes"
          options={RENOTIFY}
        />
      </Grid>
    </FormCard>
  )
}
