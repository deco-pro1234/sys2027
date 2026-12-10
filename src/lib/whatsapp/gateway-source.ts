/**
 * Cloud Gateway project identity (管理台 id / name).
 * Used so multi-source WhatsApp operators can tell which deco sys replied.
 */

export function gatewayProjectId(): string | null {
  return process.env.WA_PROJECT_ID?.trim() || null
}

/** Optional display name matching Gateway admin「name」field. */
export function gatewayProjectName(): string | null {
  return process.env.WA_PROJECT_NAME?.trim() || null
}

/** Compact stamp e.g. 【deco1】 or 【deco sys｜deco1】 */
export function gatewaySourceStamp(): string | null {
  const id = gatewayProjectId()
  const name = gatewayProjectName()
  if (!id && !name) return null
  if (id && name) return `【${name}｜${id}】`
  return `【${id || name}】`
}

/** Prepend Gateway id/name once; keep under WhatsApp text cap. */
export function withGatewaySourceStamp(text: string, maxLen = 4000): string {
  const stamp = gatewaySourceStamp()
  const body = String(text || '')
  if (!stamp) return body.slice(0, maxLen)

  const trimmed = body.trimStart()
  const stamped = trimmed.startsWith(stamp) ? trimmed : `${stamp}\n${trimmed}`
  return stamped.slice(0, maxLen)
}
