import { NextResponse } from 'next/server'
import { loginWithPassword } from '@/lib/auth'

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const email = String(body?.email || '')
  const password = String(body?.password || '')
  if (!email || !password) {
    return NextResponse.json({ ok: false, error: '請輸入電郵與密碼' }, { status: 400 })
  }
  try {
    const result = await loginWithPassword(email, password)
    if (!result.ok) {
      return NextResponse.json(result, { status: 401 })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'login_failed'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
