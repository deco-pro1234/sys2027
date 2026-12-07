import type { Metadata } from 'next'
import './globals.css'
import AppNav from '@/components/AppNav'
import { getSession } from '@/lib/auth'

export const metadata: Metadata = {
  title: 'sys2027 工程作業系統',
  description: '報價、訂單、項目日誌、財務與 WhatsApp 催收',
}

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  let user = null
  try {
    user = await getSession()
  } catch {
    user = null
  }

  return (
    <html lang="zh-HK" className="h-full">
      <body className="min-h-full flex flex-col antialiased">
        <AppNav user={user} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      </body>
    </html>
  )
}
