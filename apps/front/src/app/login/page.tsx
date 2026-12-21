import { redirect } from 'next/navigation'

import { AuthShell } from '@/components/layout/AuthShell'
import { serverApi } from '@/lib/api'

import { LoginForm } from './LoginForm'

export const dynamic = 'force-dynamic'

/** SCR-02 로그인 (Figma 11:1006 PC 1440, 11:1062 Mobile 360). */
export default async function LoginPage() {
  const api = await serverApi()
  const [setup, me] = await Promise.all([
    api.get('/api/setup'),
    api.get('/api/auth/me'),
  ])
  if (setup.data?.needsSetup) redirect('/setup')
  if (me.data) redirect('/')
  return (
    <AuthShell>
      <LoginForm
        resetCommand={
          setup.data?.resetPasswordCommand ?? 'devup24 reset-password'
        }
      />
    </AuthShell>
  )
}
