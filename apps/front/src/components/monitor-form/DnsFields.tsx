'use client'

import { useState } from 'react'

import { FormCard } from '@/components/common/FormCard'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import {
  DNS_TYPES,
  dnsExpectedHelp,
  type FieldErrors,
  type MonitorValues,
} from '@/lib/monitor-form'

import { FieldRow, NarrowField, WideField } from './FieldRow'

/**
 * DNS 조회 (SCR-05-5 11:12756): the domain, the record to ask for and the server to ask; with
 * 기대값 every value listed must be answered. How they are compared depends on the record, and the
 * line under it says so as the record is picked (유진 12/23).
 */
export function DnsFields({
  values,
  errors,
}: {
  values: MonitorValues
  errors: FieldErrors
}) {
  const [type, setType] = useState(values.dnsRecordType)
  return (
    <FormCard title="DNS 조회">
      <FieldRow>
        <WideField>
          <TextField
            defaultValue={values.target}
            error={errors.target}
            label="도메인"
            name="target"
            w="100%"
          />
        </WideField>
        <NarrowField w={200}>
          <SelectField
            defaultValue={values.dnsRecordType}
            helper="A · AAAA · CNAME · MX · TXT · NS"
            label="레코드 종류"
            name="dnsRecordType"
            onChange={(event) => setType(event.currentTarget.value)}
            options={DNS_TYPES}
          />
        </NarrowField>
        <NarrowField w={200}>
          <TextField
            defaultValue={values.dnsResolver}
            error={errors.dnsResolver}
            inputMode="decimal"
            label="DNS 서버"
            name="dnsResolver"
            w="100%"
          />
        </NarrowField>
      </FieldRow>
      <TextField
        defaultValue={values.dnsExpected}
        error={errors.dnsExpected}
        exact
        helper={dnsExpectedHelp(type)}
        label="기대값 (선택)"
        name="dnsExpected"
        placeholder="비우면 결과가 하나라도 있으면 성공"
        w="100%"
      />
    </FormCard>
  )
}
