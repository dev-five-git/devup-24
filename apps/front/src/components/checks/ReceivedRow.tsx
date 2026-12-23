'use client'

import { Box } from '@devup-ui/react'
import { type ReactNode, useId, useState } from 'react'

import { CheckText } from './CheckText'
import { ReceivedPanel } from './ReceivedPanel'
import { ReceivedToggle } from './ReceivedToggle'

/**
 * A check that was not as expected, as a table row with [받은 내용 보기] after its 내용 (04
 * 49:47806): what was received opens under it, before the line to the next row. `children` are the
 * cells before 내용.
 */
export function ReceivedRow({
  after,
  children,
  columns,
  line,
  received,
  side,
  strong,
  text,
}: {
  /** What it did to an outage. */
  after?: string
  children: ReactNode
  columns: number
  /** Where the table draws the line between its rows. */
  line: 'top' | 'bottom'
  received: string
  /** The padding of the table's sides. */
  side: '20px' | '24px'
  strong?: boolean
  text: string
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <>
      <Box
        as="tr"
        borderBottom={
          line === 'bottom' && !open ? 'solid 1px $borderDefault' : undefined
        }
        borderTop={line === 'top' ? 'solid 1px $borderDefault' : undefined}
        h="44px"
      >
        {children}
        <Box
          as="td"
          p="0"
          pl={{ bottom: '0', top: '12px' }[line]}
          pr={{ '20px': '20px', '24px': '24px' }[side]}
        >
          <CheckText after={after} strong={strong} text={text}>
            {/* Its hit area is higher than its line; the row keeps its height. */}
            <Box mx="-2px" my="-4px">
              <ReceivedToggle
                onToggle={() => setOpen(!open)}
                open={open}
                panelId={id}
              />
            </Box>
          </CheckText>
        </Box>
      </Box>
      {open && (
        <Box
          as="tr"
          borderBottom={
            line === 'bottom' ? 'solid 1px $borderDefault' : undefined
          }
        >
          <Box
            as="td"
            colSpan={columns}
            pb="16px"
            pt="0"
            px={{ '20px': '20px', '24px': '24px' }[side]}
          >
            <ReceivedPanel id={id} received={received} />
          </Box>
        </Box>
      )}
    </>
  )
}
