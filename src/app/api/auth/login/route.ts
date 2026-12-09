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
      // Generic failure — do not reveal empty DB / bootstrap / config state.
      return NextResponse.json(
        { ok: false, error: '電郵或密碼不正確' },
        { status: 401 }
      )
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[auth/login]', error instanceof Error ? error.message : error)
    return NextResponse.json(
      { ok: false, error: '登入失敗，請稍後再試' },
      { status: 500 }
    )
  }
}
