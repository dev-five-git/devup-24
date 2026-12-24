'use client'

import { Flex, Text } from '@devup-ui/react'
import { useState, useTransition } from 'react'

import { Button } from '@/components/common/Button'
import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { withBase } from '@/lib/base-path'
import { saveFile } from '@/lib/save-file'

/**
 * [지금 만들어 내려받기] (08-X1 30:13710), and while the file is made (30:16092). `why`: it cannot be,
 * for a page not published (08-X1-3 123:35707) or 비공개 (08-X1-2 30:14168).
 */
export function DownloadRow({ id, why }: { id: number; why?: string }) {
  const [failed, setFailed] = useState(0)
  const [pending, start] = useTransition()
  function make() {
    setFailed(0)
    start(async () => {
      try {
        const res = await fetch(withBase(`/status-pages/${id}/static/download`))
        const name = /filename="([^"]+)"/.exec(
          res.headers.get('content-disposition') ?? '',
        )?.[1]
        // A login page of a proxy in between answers 200 too, and is no file.
        if (!res.ok || !name) throw new Error(String(res.status))
        saveFile(name, await res.blob())
      } catch {
        setFailed((n) => n + 1)
      }
    })
  }
  return (
    <>
      <Flex
        alignItems={['stretch', null, 'center']}
        flexDirection={['column', null, 'row']}
        gap={['20px', null, '16px']}
      >
        <Button
          aria-busy={pending}
          disabled={pending || why !== undefined}
          icon="download-simple"
          onClick={make}
          stacked
          variant="secondary"
        >
          {pending ? '만드는 중…' : '지금 만들어 내려받기'}
        </Button>
        <Text
          aria-live="polite"
          color="$sub"
          flex={['none', null, '1']}
          textWrap="pretty"
          typography="devup24Caption12Regular"
          wordBreak="keep-all"
        >
          {why ??
            (pending
              ? '파일을 만들고 있습니다. 다 되면 바로 내려받습니다.'
              : 'zip 파일을 풀어 아무 웹 서버에 올리면 같은 화면이 열립니다. 올린 뒤에는 저절로 바뀌지 않습니다.')}
        </Text>
      </Flex>
      <ToastRegion>
        {failed > 0 && (
          <Toast
            key={failed}
            detail="잠시 뒤 다시 해 주세요."
            onClose={() => setFailed(0)}
            text="파일을 만들지 못했습니다"
            tone="danger"
          />
        )}
      </ToastRegion>
    </>
  )
}
