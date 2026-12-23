import { Grid } from '@devup-ui/react'

import { TextField } from '@/components/common/TextField'
import type { NaverWorks, NaverWorksField } from '@/lib/naver-works'

import { KeyFileField } from './KeyFileField'

/**
 * What 네이버웍스 asks for (07-4 31:45949), two to a line from 768. The two secrets are never shown
 * again: left empty, the saved ones stay (07-4-3).
 */
export function NaverWorksFields({
  saved,
  keeps,
  errors,
}: {
  /** Editing; a new channel has none. */
  saved?: NaverWorks | null
  /** Its secrets are saved, and can be read. */
  keeps: boolean
  errors: Partial<Record<NaverWorksField, string>>
}) {
  return (
    <>
      <Grid
        alignItems="start"
        gap="16px"
        gridTemplateColumns={[
          'minmax(0, 1fr)',
          null,
          'minmax(0, 1fr) minmax(0, 1fr)',
        ]}
      >
        <TextField
          autoComplete="off"
          defaultValue={saved?.clientId}
          error={errors.clientId}
          exact
          label="Client ID"
          maxLength={200}
          name="clientId"
          w="100%"
        />
        <TextField
          autoComplete="new-password"
          error={errors.clientSecret}
          label="Client Secret"
          maxLength={200}
          name="clientSecret"
          placeholder={keeps ? '저장됨 · 바꿀 때만 입력' : undefined}
          type="password"
          w="100%"
        />
        <TextField
          autoComplete="off"
          defaultValue={saved?.serviceAccount}
          error={errors.serviceAccount}
          exact
          label="서비스 계정"
          maxLength={200}
          name="serviceAccount"
          w="100%"
        />
        <TextField
          autoComplete="off"
          defaultValue={saved?.botId}
          error={errors.botId}
          inputMode="numeric"
          label="봇 ID"
          maxLength={20}
          name="botId"
          w="100%"
        />
      </Grid>
      <TextField
        autoComplete="off"
        defaultValue={saved?.channelId}
        error={errors.channelId}
        exact
        helper="봇을 초대한 채널의 ID입니다."
        label="받을 채널 ID"
        maxLength={200}
        name="channelId"
        w="100%"
      />
      <KeyFileField error={errors.privateKey} saved={keeps} />
    </>
  )
}
