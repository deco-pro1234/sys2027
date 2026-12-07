import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const passwordHash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD || 'changeme123', 10)

  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {
      passwordHash,
      role: 'ADMIN',
      name: '系統管理員',
    },
    create: {
      email: 'admin@example.com',
      name: '系統管理員',
      role: 'ADMIN',
      passwordHash,
      phoneDigits: '85290000000',
    },
  })

  const customer = await prisma.customer.upsert({
    where: { id: '00000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000000001',
      name: '示範客戶',
      phone: '85291110001',
    },
  })

  const existingQuote = await prisma.quote.findUnique({ where: { number: 'Q-2027-0001' } })
  if (!existingQuote) {
    await prisma.quote.create({
      data: {
        number: 'Q-2027-0001',
        title: '示範報價：室內裝修',
        status: 'DRAFT',
        customerId: customer.id,
        createdById: admin.id,
        notes: 'seed 資料',
        lines: {
          create: [
            {
              sortOrder: 1,
              description: '泥水工程',
              quantity: 1,
              unitPrice: 8000,
              amount: 8000,
            },
            {
              sortOrder: 2,
              description: '油漆工程',
              quantity: 1,
              unitPrice: 4500,
              amount: 4500,
            },
          ],
        },
      },
    })
  }

  await prisma.notificationRule.upsert({
    where: { id: '00000000-0000-4000-8000-000000000010' },
    update: {},
    create: {
      id: '00000000-0000-4000-8000-000000000010',
      eventType: 'RECEIVABLE_DUE',
      name: '應收到期前 1 日',
      enabled: true,
      offsetDays: 1,
      priority: 'system',
      template: '【收款提醒】{{project}} {{label}} 尚欠 {{amount}}，到期 {{dueDate}}',
    },
  })

  console.log('Seed OK. Admin: admin@example.com / (SEED_ADMIN_PASSWORD or changeme123)')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
