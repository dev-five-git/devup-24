import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { AuthShell } from '@/components/layout/AuthShell'
import { LoginForm } from '@/components/pages/login/LoginForm'
import { LoginLocked } from '@/components/pages/login/LoginLocked'
import { serverApi } from '@/lib/api'
import { lockMinutesLeft } from '@/lib/lock'
import { PRIVATE_SCREEN } from '@/lib/metadata'

export const metadata: Metadata = { ...PRIVATE_SCREEN, title: '로그인' }

export const dynamic = 'force-dynamic'

interface LoginPageProps {
  searchParams?: Promise<{ lockedUntil?: string; username?: string }>
}

/** SCR-02 로그인 (Figma 11:1006 PC 1440, 11:1062 Mobile 360); SCR-02-3 while locked. */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const api = await serverApi()
  const [setup, me, query] = await Promise.all([
    api.get('/api/setup'),
    api.get('/api/auth/me'),
    searchParams,
  ])
  if (setup.data?.needsSetup) redirect('/setup')
  if (me.data) redirect('/')
  const resetCommand =
    setup.data?.resetPasswordCommand ?? 'devup24 reset-password'
  const lockedMinutes = lockMinutesLeft(query?.lockedUntil)
  return (
    <AuthShell>
      {lockedMinutes ? (
        <LoginLocked
          minutes={lockedMinutes}
          resetCommand={resetCommand}
          shell={setup.data?.adminShell}
          username={query?.username}
        />
      ) : (
        <LoginForm resetCommand={resetCommand} shell={setup.data?.adminShell} />
      )}
    </AuthShell>
  )
}
