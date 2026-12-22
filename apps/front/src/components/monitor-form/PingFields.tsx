import { FormCard } from '@/components/common/FormCard'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import {
  type FieldErrors,
  type MonitorValues,
  PING_COUNTS,
} from '@/lib/monitor-form'

import { FieldRow, NarrowField, WideField } from './FieldRow'

/** Ping (SCR-05-5-3 11:13338): the server, and how many pings to send — any reply passes. */
export function PingFields({
  values,
  errors,
}: {
  values: MonitorValues
  errors: FieldErrors
}) {
  return (
    <FormCard title="Ping">
      <FieldRow>
        <WideField>
          <TextField
            defaultValue={values.target}
            error={errors.target}
            helper="도메인 또는 IP(IPv4·IPv6)"
            label="서버 주소"
            name="target"
            w="100%"
          />
        </WideField>
        <NarrowField w={240}>
          <SelectField
            defaultValue={values.pingCount}
            helper="1 ~ 5번 · 하나라도 응답하면 성공"
            label="보낼 횟수"
            name="pingCount"
            options={PING_COUNTS}
          />
        </NarrowField>
      </FieldRow>
    </FormCard>
  )
}
