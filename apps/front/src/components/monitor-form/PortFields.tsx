import { FormCard } from '@/components/common/FormCard'
import { TextField } from '@/components/common/TextField'
import type { FieldErrors, MonitorValues } from '@/lib/monitor-form'

import { FieldRow, NarrowField, WideField } from './FieldRow'

/** 포트 연결 (SCR-05-5-2 11:13070): the server and the port that must accept a connection. */
export function PortFields({
  values,
  errors,
}: {
  values: MonitorValues
  errors: FieldErrors
}) {
  return (
    <FormCard title="포트 연결">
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
        <NarrowField w={200}>
          <TextField
            defaultValue={values.port}
            error={errors.port}
            helper="1 ~ 65535"
            inputMode="numeric"
            label="포트"
            name="port"
            w="100%"
          />
        </NarrowField>
      </FieldRow>
    </FormCard>
  )
}
