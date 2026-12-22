'use client'

import { Box, Flex, Grid, Text, VStack } from '@devup-ui/react'
import { type ChangeEvent, type SyntheticEvent, useState } from 'react'

import { Checkbox } from '@/components/common/Checkbox'
import { Icon } from '@/components/common/Icon'
import { SelectField } from '@/components/common/SelectField'
import { TextAreaField } from '@/components/common/TextAreaField'
import { TextField } from '@/components/common/TextField'
import { Toggle } from '@/components/common/Toggle'
import {
  AUTH_KINDS,
  CERT_DAYS,
  DOTS,
  type FieldErrors,
  METHODS,
  type MonitorValues,
  REDIRECTS,
} from '@/lib/monitor-form'

/** Methods that carry a body (요청 본문 (POST일 때)). */
const WITH_BODY = new Set(['post', 'put', 'patch'])

/**
 * 고급 설정 (SCR-05-2 4:4311): request details and certificates, folded by default and opened
 * when one of its fields has an error (명세 11:13604).
 */
const SAVED = '••••••••  저장됨'
const KEEP = '비워 두면 저장된 값을 그대로 씁니다'
const notCopied = (what: string) =>
  `원래 감시의 ${what} 복사되지 않습니다. 다시 넣어 주세요.`

/**
 * Under 요청 머리글 (명세 56:57327): how to type it, or what became of the secret values in it
 * (49:48414, 31:57640). A lost one is an error.
 */
function headersHelper(values: MonitorValues): string {
  if (values.headersWhy === 'copied')
    return '원래 감시의 비밀값은 복사되지 않습니다. 값을 다시 넣어 주세요.'
  return values.requestHeaders.includes(DOTS)
    ? '점으로 보이는 값은 저장되어 있습니다. 바꿀 때만 새로 넣어 주세요.'
    : '한 줄에 하나씩 넣어 주세요'
}

export function AdvancedFields({
  values,
  errors,
}: {
  values: MonitorValues
  errors: FieldErrors
}) {
  const [open, setOpen] = useState(
    Boolean(
      errors.acceptedStatusCodes ||
      errors.requestHeaders ||
      errors.authKind ||
      errors.authToken ||
      errors.authUser ||
      errors.authPassword ||
      values.authCopied ||
      values.headersBlank,
    ),
  )
  const [method, setMethod] = useState(values.httpMethod)
  const [auth, setAuth] = useState(values.authKind)
  // 05-7: a saved secret is never shown; the box says one is there (명세 11:23384).
  const kept = Boolean(values.authSaved) && auth === values.authSaved
  // 복제: the secret stays with the original (49:48418).
  const copied = Boolean(values.authCopied) && auth === values.authCopied

  function toggle(event: SyntheticEvent<HTMLDetailsElement>) {
    setOpen(event.currentTarget.open)
  }
  function pickMethod(event: ChangeEvent<HTMLSelectElement>) {
    setMethod(event.currentTarget.value)
  }
  function pickAuth(event: ChangeEvent<HTMLSelectElement>) {
    setAuth(event.currentTarget.value)
  }

  return (
    <Box
      as="details"
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      data-motion="details"
      onToggle={toggle}
      open={open}
      p="24px"
    >
      <Flex
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '4px' }}
        alignItems="center"
        as="summary"
        borderRadius="4px"
        cursor="pointer"
        gap="4px"
        listStyle="none"
        selectors={{ '&::-webkit-details-marker': { display: 'none' } }}
      >
        <Text
          as="h3"
          color="$title"
          flex="1"
          m="0"
          typography="devup24Heading16SemiBold"
        >
          고급 설정
        </Text>
        <Text color="$textDefault" typography="devup24Body14Medium">
          {open ? '접기' : '펼치기'}
        </Text>
        <Icon bg="$sub" name={open ? 'caret-up' : 'caret-down'} size="16px" />
      </Flex>
      <VStack gap="20px" mt="20px">
        <Grid gap="16px" gridTemplateColumns={['1fr', null, 'repeat(3, 1fr)']}>
          <SelectField
            defaultValue={values.httpMethod}
            label="요청 방식"
            name="httpMethod"
            onChange={pickMethod}
            options={METHODS}
          />
          <TextField
            defaultValue={values.acceptedStatusCodes}
            error={errors.acceptedStatusCodes}
            label="허용 응답 코드"
            name="acceptedStatusCodes"
            w="100%"
          />
          <SelectField
            defaultValue={values.maxRedirects}
            label="리다이렉션 따라가기"
            name="maxRedirects"
            options={REDIRECTS}
          />
        </Grid>
        <Grid gap="16px" gridTemplateColumns={['1fr', null, 'repeat(2, 1fr)']}>
          <TextAreaField
            defaultValue={values.requestHeaders}
            error={errors.requestHeaders}
            helper={headersHelper(values)}
            label="요청 머리글 (선택)"
            name="requestHeaders"
            placeholder="이름: 값"
          />
          <SelectField
            defaultValue={values.authKind}
            error={errors.authKind}
            label="인증"
            name="authKind"
            onChange={pickAuth}
            options={AUTH_KINDS}
          />
        </Grid>
        {values.authSaved && (
          <input name="authSaved" type="hidden" value={values.authSaved} />
        )}
        {values.headersBlank && (
          <>
            <input
              name="headersBlank"
              type="hidden"
              value={values.headersBlank}
            />
            <input name="headersWhy" type="hidden" value={values.headersWhy} />
          </>
        )}
        {values.authCopied && (
          <input name="authCopied" type="hidden" value={values.authCopied} />
        )}
        {auth === 'bearer' && (
          <TextField
            autoComplete="off"
            defaultValue={values.authToken}
            error={errors.authToken}
            helper={kept ? KEEP : copied ? notCopied('토큰은') : undefined}
            label="토큰"
            name="authToken"
            placeholder={kept ? SAVED : undefined}
            type="password"
            w="100%"
          />
        )}
        {auth === 'basic' && (
          <Grid
            gap="16px"
            gridTemplateColumns={['1fr', null, 'repeat(2, 1fr)']}
          >
            <TextField
              autoComplete="off"
              defaultValue={values.authUser}
              error={errors.authUser}
              label="아이디"
              name="authUser"
              w="100%"
            />
            <TextField
              autoComplete="new-password"
              defaultValue={values.authPassword}
              error={errors.authPassword}
              helper={
                kept ? KEEP : copied ? notCopied('비밀번호는') : undefined
              }
              label="비밀번호"
              name="authPassword"
              placeholder={kept ? SAVED : undefined}
              type="password"
              w="100%"
            />
          </Grid>
        )}
        <TextAreaField
          defaultValue={values.requestBody}
          disabled={!WITH_BODY.has(method)}
          label="요청 본문 (POST일 때)"
          name="requestBody"
          placeholder="{ }"
        />
        <VStack gap="4px">
          <Flex
            alignItems="center"
            as="label"
            cursor="pointer"
            gap="8px"
            w="fit-content"
          >
            <Toggle
              defaultChecked={values.ignoreTlsErrors}
              name="ignoreTlsErrors"
            />
            <Text color="$title" typography="devup24Body14SemiBold">
              인증서 오류 무시
            </Text>
          </Flex>
          <Text color="$sub" pl="44px" typography="devup24Caption12Regular">
            켜면 만료되거나 주소와 맞지 않는 인증서도 성공으로 봅니다. 보안상
            권하지 않습니다.
          </Text>
        </VStack>
        <VStack as="fieldset" border="none" gap="4px" m="0" p="0">
          <Text
            as="legend"
            color="$title"
            mb="4px"
            p="0"
            typography="devup24Body14SemiBold"
          >
            인증서 만료 알림
          </Text>
          <Flex columnGap="24px" flexWrap="wrap" rowGap="8px">
            {CERT_DAYS.map((d) => (
              <Checkbox
                key={d}
                defaultChecked={values.certAlertDays.includes(String(d))}
                label={`${d}일 전`}
                name="certAlertDays"
                value={String(d)}
              />
            ))}
          </Flex>
        </VStack>
      </VStack>
    </Box>
  )
}
