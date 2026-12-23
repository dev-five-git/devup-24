import { Box, Flex, Grid, Text, VStack } from '@devup-ui/react'
import { Fragment } from 'react'

import { CodeBlock } from '@/components/api-docs/CodeBlock'
import { DocTable } from '@/components/api-docs/DocTable'
import { DocText } from '@/components/api-docs/DocText'
import { Fold } from '@/components/common/Fold'
import { Icon } from '@/components/common/Icon'
import { Notice } from '@/components/common/Notice'
import { TextLink } from '@/components/common/TextLink'
import {
  type ApiOp,
  curl,
  inputOf,
  opId,
  toldTitle,
  type ValuePart,
} from '@/lib/api-docs'

import { MethodBadge } from './MethodBadge'
import { OpDetails } from './OpDetails'

const HEAD: [string, string, string] = ['이름', '형식', '설명']

function heading(children: string) {
  return (
    <Text as="h4" color="$title" m="0" typography="devup24Body14SemiBold">
      {children}
    </Text>
  )
}

/** The values of an answer: a table each, since one of them can be of what is in another (14-3-8). */
function answers(parts: ValuePart[]) {
  return parts.map((part) => (
    <VStack key={part.title ?? ''} gap="16px">
      {part.title && heading(part.title)}
      {part.note && <DocText>{part.note}</DocText>}
      <DocTable
        code
        head={HEAD}
        label={part.title ?? '응답 값'}
        parts={[{ rows: part.rows }]}
      />
    </VStack>
  ))
}

/**
 * An address of /api/v1 and all there is to know of it (14-3 99:26073, 14-3-2 99:40964): the
 * orange box, what is sent, an example, what is told, the errors.
 */
export function OpRow({ op, address }: { op: ApiOp; address: string }) {
  const input = inputOf(op)
  return (
    <OpDetails id={opId(op)}>
      <Grid
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
        _hover={{ bg: '$subtle' }}
        alignItems="center"
        as="summary"
        columnGap={['10px', null, '12px']}
        cursor="pointer"
        gridTemplateAreas={[
          '"method path path caret" "name name mark mark"',
          null,
          '"method path name mark caret"',
        ]}
        gridTemplateColumns={[
          '64px 1fr auto 16px',
          null,
          '64px auto 1fr auto 16px',
        ]}
        listStyle="none"
        minH="56px"
        px={['16px', null, '20px']}
        py={['14px', null, '0']}
        rowGap="6px"
        selectors={{ '&::-webkit-details-marker': { display: 'none' } }}
      >
        <Box gridArea="method">
          <MethodBadge method={op.method} />
        </Box>
        <Text
          as="code"
          color="$title"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontSize="12px"
          fontVariantLigatures="none"
          gridArea="path"
          lineHeight="18px"
          minW="0"
          overflowWrap="anywhere"
        >
          {/* A long one goes on in the next line at a /, not within a word. */}
          {op.path.split('/').map((part, i) =>
            i === 0 ? (
              part
            ) : (
              <Fragment key={`${i}${part}`}>
                <wbr />/{part}
              </Fragment>
            ),
          )}
        </Text>
        <Text
          as="h3"
          color="$sub"
          gridArea="name"
          m="0"
          minW="0"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {op.name}
        </Text>
        {op.method !== 'GET' && (
          <Flex
            alignItems="center"
            bg="$muted"
            borderRadius="12px"
            gridArea="mark"
            h="24px"
            justifySelf="end"
            px="10px"
          >
            <Text
              color="$textDefault"
              typography="devup24Caption12SemiBold"
              whiteSpace="nowrap"
            >
              편집 키
            </Text>
          </Flex>
        )}
        <Flex
          gridArea="caret"
          selectors={{
            'details[open] > summary > &': { transform: 'rotate(180deg)' },
          }}
        >
          <Icon bg="$sub" name="caret-down" size="16px" />
        </Flex>
      </Grid>
      <VStack
        gap="16px"
        pb={['20px', null, '24px']}
        pt="4px"
        px={['16px', null, '20px']}
      >
        {op.warn && (
          <Notice title={op.warn.title} tone="warning">
            {op.warn.text}
          </Notice>
        )}
        {op.about?.map((line) => (
          <DocText key={line}>{line}</DocText>
        ))}
        {op.asksNote && (
          <>
            {heading('보내는 조건')}
            <DocText>{op.asksNote}</DocText>
          </>
        )}
        {op.asks && op.asks.length > 0 && (
          <DocTable
            code
            head={HEAD}
            label="보내는 조건"
            parts={[{ rows: op.asks }]}
          />
        )}
        {input.shown.length > 0 && (
          <>
            {heading('입력')}
            <DocTable code head={HEAD} label="입력" parts={input.shown} />
            {op.firstNote && <DocText>{op.firstNote}</DocText>}
          </>
        )}
        {input.folded.length > 0 && (
          <Fold close={`${input.what} 접기`} open={`${input.rest} 보기`}>
            <DocTable
              code
              head={HEAD}
              label={input.what}
              parts={input.folded}
            />
          </Fold>
        )}
        {heading('요청 예시')}
        {op.example.note && <DocText>{op.example.note}</DocText>}
        <CodeBlock
          code={curl(address, op)}
          copies="명령"
          title={op.example.title ? `요청 · ${op.example.title}` : '요청'}
        />
        {heading('응답')}
        <CodeBlock
          code={JSON.stringify(op.example.told, null, 2)}
          title={toldTitle(op.example)}
        />
        {op.tellsNote ? (
          <Fold close="응답 값 접기" open="응답 값 모두 보기">
            <DocText>{op.tellsNote}</DocText>
            {answers(op.tells)}
          </Fold>
        ) : (
          answers(op.tells)
        )}
        {op.errors.length > 0 && (
          <>
            {heading('오류')}
            <DocTable
              head={['응답 코드', 'code', '뜻']}
              label="오류"
              parts={[
                {
                  rows: op.errors.map((e) => ({
                    form: e.code,
                    means: e.means,
                    name: String(e.status),
                  })),
                },
              ]}
            />
          </>
        )}
        <Flex>
          <TextLink
            href="/api-docs/rules#errors"
            icon="caret-right"
            size="touch"
          >
            모든 주소에 공통인 오류 보기
          </TextLink>
        </Flex>
      </VStack>
    </OpDetails>
  )
}
