'use server'

/**
 * Quote server actions barrel — call sites import from here.
 * Next/Turbopack drops `export { x } from` for server actions, so we
 * re-export via thin wrappers that keep action metadata on this module.
 */
import {
  createQuote as createQuoteImpl,
  updateQuote as updateQuoteImpl,
  setQuoteStatus as setQuoteStatusImpl,
} from './quotes/crud'
import {
  acceptQuote as acceptQuoteImpl,
  promoteOrderToProject as promoteOrderToProjectImpl,
} from './quotes/lifecycle'

export type { QuoteLineInput } from './quotes/quotes-shared'

export async function createQuote(...args: Parameters<typeof createQuoteImpl>) {
  return createQuoteImpl(...args)
}

export async function updateQuote(...args: Parameters<typeof updateQuoteImpl>) {
  return updateQuoteImpl(...args)
}

export async function setQuoteStatus(...args: Parameters<typeof setQuoteStatusImpl>) {
  return setQuoteStatusImpl(...args)
}

export async function acceptQuote(...args: Parameters<typeof acceptQuoteImpl>) {
  return acceptQuoteImpl(...args)
}

export async function promoteOrderToProject(
  ...args: Parameters<typeof promoteOrderToProjectImpl>
) {
  return promoteOrderToProjectImpl(...args)
}
