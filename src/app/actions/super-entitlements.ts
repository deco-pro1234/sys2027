'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import {
  MODULE_CATALOG,
  ensureEntitlementRowsSeeded,
  invalidateModuleEntitlementCache,
  isModuleId,
  type ModuleId,
} from '@/lib/modules'
import { requirePlatformAdmin } from '@/lib/modules/guard'
import { parseHkDateInput } from '@/lib/hk-date-input'

function parseOptionalDate(raw: FormDataEntryValue | null) {
  const s = String(raw || '').trim()
  if (!s) return null
  return parseHkDateInput(s)
}

function snapshot(row: {
  enabled: boolean
  startsAt: Date | null
  endsAt: Date | null
  note: string | null
}) {
  return {
    enabled: row.enabled,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    note: row.note,
  }
}

export async function applyEntitlementPreset(preset: 'finance-only' | 'finance-ops' | 'all') {
  await requirePlatformAdmin()
  await ensureEntitlementRowsSeeded(null)

  const enabledSet =
    preset === 'all'
      ? new Set<ModuleId>(['finance', 'quotes', 'contacts', 'projects', 'whatsapp'])
      : preset === 'finance-ops'
        ? new Set<ModuleId>(['finance', 'quotes', 'contacts', 'projects'])
        : new Set<ModuleId>(['finance'])

  for (const def of MODULE_CATALOG) {
    const enabled = enabledSet.has(def.id)
    const before = await prisma.moduleEntitlement.findUnique({ where: { moduleId: def.id } })
    const updated = await prisma.moduleEntitlement.upsert({
      where: { moduleId: def.id },
      create: {
        moduleId: def.id,
        enabled,
        note: `預設組合：${preset}`,
        updatedById: null,
      },
      update: {
        enabled,
        note: `預設組合：${preset}`,
        updatedById: null,
      },
    })
    await prisma.moduleEntitlementAudit.create({
      data: {
        moduleId: def.id,
        action: 'PRESET',
        beforeJson: before ? snapshot(before) : undefined,
        afterJson: snapshot(updated),
        note: preset,
        actorId: null,
      },
    })
  }

  invalidateModuleEntitlementCache()
  revalidatePath('/super')
  revalidatePath('/')
}

export async function updateModuleEntitlement(formData: FormData) {
  await requirePlatformAdmin()
  await ensureEntitlementRowsSeeded(null)

  const moduleIdRaw = String(formData.get('moduleId') || '').trim()
  if (!isModuleId(moduleIdRaw)) throw new Error('無效模組')
  const moduleId = moduleIdRaw

  const enabled =
    String(formData.get('enabled') || '') === 'on' ||
    String(formData.get('enabled') || '') === 'true'
  const startsAt = parseOptionalDate(formData.get('startsAt'))
  const endsAt = parseOptionalDate(formData.get('endsAt'))
  const note = String(formData.get('note') || '').trim() || null

  if (startsAt && endsAt && endsAt.getTime() < startsAt.getTime()) {
    throw new Error('到期日不可早於開始日')
  }

  const before = await prisma.moduleEntitlement.findUnique({ where: { moduleId } })
  const updated = await prisma.moduleEntitlement.upsert({
    where: { moduleId },
    create: {
      moduleId,
      enabled,
      startsAt,
      endsAt,
      note,
      updatedById: null,
    },
    update: {
      enabled,
      startsAt,
      endsAt,
      note,
      updatedById: null,
    },
  })

  await prisma.moduleEntitlementAudit.create({
    data: {
      moduleId,
      action: 'UPDATE',
      beforeJson: before ? snapshot(before) : undefined,
      afterJson: snapshot(updated),
      note,
      actorId: null,
    },
  })

  invalidateModuleEntitlementCache()
  revalidatePath('/super')
  revalidatePath('/')
}

/** Super storefront: hide unpurchased modules + sales contact blurb + personal seats. */
export async function updateModuleStorefront(formData: FormData) {
  await requirePlatformAdmin()

  const hideUnpurchasedModules =
    String(formData.get('hideUnpurchasedModules') || '') === 'on' ||
    String(formData.get('hideUnpurchasedModules') || '') === 'true'
  const moduleSalesMessage = String(formData.get('moduleSalesMessage') || '').trim() || null
  const seatRaw = String(formData.get('personalSeatLimit') || '').trim()
  let personalSeatLimit: number | null = null
  if (seatRaw) {
    const n = Number(seatRaw)
    if (!Number.isFinite(n) || n < 1) {
      throw new Error('個人域座位須為正整數，或留空表示不限')
    }
    personalSeatLimit = Math.floor(n)
  }

  await prisma.companyProfile.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      hideUnpurchasedModules,
      moduleSalesMessage,
      personalSeatLimit,
    },
    update: {
      hideUnpurchasedModules,
      moduleSalesMessage,
      personalSeatLimit,
    },
  })

  await prisma.moduleEntitlementAudit.create({
    data: {
      moduleId: 'platform',
      action: 'STOREFRONT',
      afterJson: {
        hideUnpurchasedModules,
        moduleSalesMessage,
        personalSeatLimit,
      },
      note: '更新櫥窗／銷售訊息／個人域座位',
      actorId: null,
    },
  })

  revalidatePath('/super')
  revalidatePath('/')
}
