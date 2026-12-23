'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'

import { Button } from '@/components/common/Button'
import { FormCard } from '@/components/common/FormCard'
import { Icon } from '@/components/common/Icon'
import { Notice } from '@/components/common/Notice'
import { Radio } from '@/components/common/Radio'
import { SelectField } from '@/components/common/SelectField'
import { TextField } from '@/components/common/TextField'
import { useConfirm } from '@/components/common/useConfirm'
import { askConfigFile, type Problem } from '@/lib/config-client'
import {
  type CheckedFile,
  type ImportedFile,
  overwriteQuestion,
  planRows,
  refusedFile,
  type SameName,
  sum,
} from '@/lib/config-file'
import { keepResult, useKeptResult } from '@/lib/config-result'
import { type Customer, CUSTOMER_NAME_MAX } from '@/lib/customer'
import type { SecretsWarning } from '@/lib/lost'

import { ChosenFile } from './ChosenFile'
import { FileDrop } from './FileDrop'
import { ImportResult } from './ImportResult'
import { PlanTable } from './PlanTable'

/** 새 고객으로 만들기 in the list of customers. */
const NEW = 'new'

const NAME_TAKEN = '같은 이름의 고객이 이미 있습니다'

interface Chosen {
  name: string
  size: number
  content: string
}

interface Said {
  tone: 'danger' | 'warning'
  title: string
  detail: string
}

const CHANGED: Said = {
  detail: '바뀐 내용으로 다시 확인했습니다. 보고 다시 눌러 주세요.',
  title: '그 사이 설정이 바뀌었습니다',
  tone: 'warning',
}
const NOT_IMPORTED: Said = {
  detail: '아무것도 바뀌지 않았습니다. 잠시 뒤 다시 시도해 주세요.',
  title: '반영하지 못했습니다',
  tone: 'danger',
}

/** Why the file could not be read (13-5-3, 13-5-3-2). */
function unread({ code, message }: Problem): Said {
  if (code === 'newer_file')
    return {
      detail: '이 서버를 먼저 업데이트해 주세요. 아무것도 반영하지 않았습니다.',
      title: '더 새 버전의 Devup24에서 만든 파일입니다',
      tone: 'danger',
    }
  return {
    detail: message
      ? `${message.replace(/\.$/, '')}. 아무것도 반영하지 않았습니다.`
      : '잠시 뒤 다시 올려 주세요. 아무것도 반영하지 않았습니다.',
    title: '파일을 읽지 못했습니다',
    tone: 'danger',
  }
}

/**
 * 가져오기 (SCR-13-5 31:38482): a file is looked at first (13-5-2) and put in as a whole, into a customer
 * or a new one.
 */
export function ImportCard({
  customer,
  customers,
  secrets,
}: {
  customer: Customer | null
  customers: Customer[]
  secrets: SecretsWarning | null
}) {
  const [target, setTarget] = useState(customer ? String(customer.id) : '')
  const [name, setName] = useState('')
  const [file, setFile] = useState<Chosen | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [checked, setChecked] = useState<CheckedFile | null>(null)
  const [said, setSaid] = useState<Said | null>(null)
  const [how, setHow] = useState<SameName>('skip')
  const result = useKeptResult()
  const [fresh, setFresh] = useState(false)
  const [checking, startCheck] = useTransition()
  const [importing, startImport] = useTransition()
  const { confirm, dialog } = useConfirm()
  const router = useRouter()
  /** Of the last question: an answer to one before it no longer counts. */
  const asked = useRef(0)

  const creating = target === NEW
  const plan = checked?.plan
  const totals = plan?.[creating ? 'skip' : how]
  const trimmed = name.trim()
  const nameError =
    creating && checked
      ? trimmed
        ? customers.some((c) => c.name === trimmed)
          ? NAME_TAKEN
          : undefined
        : '고객 이름을 넣어 주세요'
      : undefined
  const nothing = !totals || sum(totals, 'added') + sum(totals, 'changed') === 0

  function check(chosen: Chosen, into: string, after: Said | null = null) {
    const mine = ++asked.current
    setSaid(null)
    startCheck(async () => {
      const { data, problem } = await askConfigFile<CheckedFile>('check', {
        content: chosen.content,
        customerId: into && into !== NEW ? Number(into) : null,
        newCustomer: into === NEW,
      })
      if (mine !== asked.current) return
      setChecked(data ?? null)
      setSaid(problem ? unread(problem) : after)
      // The first name for a new customer is the one in the file.
      if (data) setName((typed) => typed || data.customerName)
    })
  }
  async function take(picked: File) {
    const why = refusedFile(picked)
    setRefused(why)
    if (why) return
    keepResult(null)
    setFresh(false)
    const chosen = {
      content: await picked.text(),
      name: picked.name,
      size: picked.size,
    }
    setFile(chosen)
    check(chosen, target)
  }
  function clear() {
    asked.current += 1
    setFile(null)
    setChecked(null)
    setSaid(null)
    setName('')
    setHow('skip')
  }
  function into(value: string) {
    setTarget(value)
    setChecked(null)
    if (file) check(file, value)
  }
  async function submit() {
    if (!file || !plan || !totals || nothing || nameError) return
    if (sum(totals, 'changed') && !(await confirm(overwriteQuestion(totals))))
      return
    setSaid(null)
    startImport(async () => {
      const { data, problem } = await askConfigFile<ImportedFile>('import', {
        content: file.content,
        customerId: creating ? null : Number(target),
        fingerprint: plan.fingerprint,
        newCustomerName: creating ? trimmed : null,
        sameName: creating ? 'skip' : how,
      })
      if (data) {
        clear()
        keepResult(data)
        setFresh(true)
        setTarget(String(data.customerId))
        router.refresh()
        return
      }
      if (problem.code === 'settings_changed') check(file, target, CHANGED)
      else if (problem.code === 'duplicate_name') {
        // Made by somebody else just now: the list knows it after this.
        router.refresh()
        setSaid({ ...NOT_IMPORTED, detail: `${NAME_TAKEN}.` })
      } else setSaid(NOT_IMPORTED)
    })
  }

  return (
    <FormCard
      description="파일을 올리면 바뀔 내용을 먼저 보여 주고, 확인한 뒤 반영합니다."
      title="가져오기"
    >
      {result && (
        <ImportResult fresh={fresh} result={result} secrets={secrets} />
      )}
      <VStack
        as="form"
        gap="20px"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Flex
          alignItems={['stretch', null, 'flex-start']}
          flexDirection={['column', null, 'row']}
          gap="16px"
        >
          <Box flex="1" minW="0">
            <SelectField
              disabled={importing}
              empty={!target}
              error={file && !target ? '고객을 골라 주세요.' : undefined}
              helper={
                creating || !target
                  ? undefined
                  : '고객의 이름과 시간대는 바뀌지 않습니다.'
              }
              label="넣을 고객"
              name="target"
              onChange={(event) => into(event.currentTarget.value)}
              options={[
                ...(target ? [] : [{ label: '고객을 골라 주세요', value: '' }]),
                ...customers.map((c) => ({
                  label: c.name,
                  value: String(c.id),
                })),
                { label: '새 고객으로 만들기', value: NEW },
              ]}
              value={target}
            />
          </Box>
          <Box
            display={creating && checked ? 'block' : ['none', null, 'block']}
            flex="1"
            minW="0"
          >
            {creating && checked && (
              <TextField
                autoComplete="off"
                disabled={importing}
                error={nameError}
                helper="파일에 적힌 이름입니다. 시간대는 파일을 따릅니다."
                label="새 고객 이름"
                maxLength={CUSTOMER_NAME_MAX}
                name="newCustomer"
                onChange={(event) => setName(event.currentTarget.value)}
                value={name}
                w="100%"
              />
            )}
          </Box>
        </Flex>
        {file ? (
          <ChosenFile
            name={file.name}
            onRemove={importing ? undefined : clear}
            size={file.size}
          />
        ) : (
          <FileDrop error={refused} onFile={(picked) => void take(picked)} />
        )}
        {checking && (
          <Flex alignItems="center" as="output" gap="6px">
            <Icon bg="$sub" name="arrows-clockwise" size="16px" />
            <Text color="$sub" typography="devup24Body14Medium">
              파일을 읽고 바뀔 내용을 확인하는 중입니다
            </Text>
          </Flex>
        )}
        {plan && !checking && (
          <>
            <PlanTable rows={planRows(plan, creating ? 'skip' : how)} />
            {/* A new customer has nothing of the same name. */}
            {!creating && (
              <VStack
                aria-labelledby="config-same-name"
                as="fieldset"
                border="none"
                gap="8px"
                m="0"
                p="0"
                role="radiogroup"
              >
                <Text
                  color="$title"
                  id="config-same-name"
                  typography="devup24Body14SemiBold"
                >
                  같은 이름이 있을 때
                </Text>
                <VStack>
                  <Flex gap="24px">
                    <Radio
                      checked={how === 'skip'}
                      disabled={importing}
                      label="건너뛰기"
                      name="how"
                      onChange={() => setHow('skip')}
                    />
                    <Radio
                      checked={how === 'overwrite'}
                      disabled={importing}
                      label="덮어쓰기"
                      name="how"
                      onChange={() => setHow('overwrite')}
                    />
                  </Flex>
                  {how === 'overwrite' && (
                    <Text
                      color="$sub"
                      typography="devup24Caption12Regular"
                      wordBreak="keep-all"
                    >
                      감시의 일시 정지 여부와 상태 페이지의 게시·비공개 여부는
                      바뀌지 않습니다.
                    </Text>
                  )}
                </VStack>
              </VStack>
            )}
          </>
        )}
        {said && !checking && (
          <Notice title={said.title} tone={said.tone}>
            {said.detail}
          </Notice>
        )}
        {plan && !checking && (
          <>
            <Box bg="$borderDefault" h="1px" />
            <Flex
              gap="8px"
              justifyContent="flex-end"
              selectors={{ '& > *': { flex: ['1', null, 'none'] } }}
            >
              <Button
                boxed
                disabled={importing}
                onClick={clear}
                touch
                variant="ghost"
              >
                취소
              </Button>
              <Button
                aria-busy={importing}
                disabled={importing || nothing || Boolean(nameError)}
                touch
                type="submit"
              >
                {importing ? '반영하는 중…' : '반영하기'}
              </Button>
            </Flex>
          </>
        )}
      </VStack>
      {dialog}
    </FormCard>
  )
}
