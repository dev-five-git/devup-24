import { Box, Flex } from '@devup-ui/react'

import { FormCard } from '@/components/common/FormCard'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import {
  DNS_TYPES,
  type FieldErrors,
  type MonitorValues,
} from '@/lib/monitor-form'

/**
 * DNS 조회 (SCR-05-5 11:12756): the domain, the record to ask for and the server to ask; with
 * 기대값 the answer must hold one of the listed values.
 */
export function DnsFields({
  values,
  errors,
}: {
  values: MonitorValues
  errors: FieldErrors
}) {
  return (
    <FormCard title="DNS 조회">
      <Flex gap="16px">
        <Box flex="1" minW="0">
          <TextField
            defaultValue={values.target}
            error={errors.target}
            label="도메인"
            name="target"
            w="100%"
          />
        </Box>
        <SelectField
          defaultValue={values.dnsRecordType}
          helper="A · AAAA · CNAME · MX · TXT · NS"
          label="레코드 종류"
          name="dnsRecordType"
          options={DNS_TYPES}
          w="200px"
        />
        <TextField
          defaultValue={values.dnsResolver}
          error={errors.dnsResolver}
          inputMode="decimal"
          label="DNS 서버"
          name="dnsResolver"
          w="200px"
        />
      </Flex>
      <TextField
        defaultValue={values.dnsExpected}
        error={errors.dnsExpected}
        helper="여러 값이면 쉼표로 구분합니다"
        label="기대값 (선택)"
        name="dnsExpected"
        placeholder="비우면 결과가 하나라도 있으면 성공"
        w="100%"
      />
    </FormCard>
  )
}
