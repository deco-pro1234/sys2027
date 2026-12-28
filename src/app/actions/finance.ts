'use server'

/**
 * Finance server actions barrel — call sites import from here.
 * Next/Turbopack drops `export { x } from` for server actions, so we
 * re-export via thin wrappers that keep action metadata on this module.
 */
import {
  updateReceivableDueDate as updateReceivableDueDateImpl,
  recordPayment as recordPaymentImpl,
  createPaymentBatch as createPaymentBatchImpl,
} from './finance/payments'
import {
  createLedgerEntry as createLedgerEntryImpl,
  voidLedgerEntry as voidLedgerEntryImpl,
  markLedgerPayablePaid as markLedgerPayablePaidImpl,
  payEntityPayables as payEntityPayablesImpl,
  updateLedgerPaymentMethod as updateLedgerPaymentMethodImpl,
  updateLedgerCurrencyMeta as updateLedgerCurrencyMetaImpl,
  deleteLedgerAttachment as deleteLedgerAttachmentImpl,
  addLedgerEntryUpdate as addLedgerEntryUpdateImpl,
  applyLedgerOcrFields as applyLedgerOcrFieldsImpl,
  importCompanyLedgerCsv as importCompanyLedgerCsvImpl,
} from './finance/ledger'

export async function updateReceivableDueDate(
  ...args: Parameters<typeof updateReceivableDueDateImpl>
) {
  return updateReceivableDueDateImpl(...args)
}

export async function recordPayment(...args: Parameters<typeof recordPaymentImpl>) {
  return recordPaymentImpl(...args)
}

export async function createPaymentBatch(
  ...args: Parameters<typeof createPaymentBatchImpl>
) {
  return createPaymentBatchImpl(...args)
}

export async function createLedgerEntry(
  ...args: Parameters<typeof createLedgerEntryImpl>
) {
  return createLedgerEntryImpl(...args)
}

export async function voidLedgerEntry(
  ...args: Parameters<typeof voidLedgerEntryImpl>
) {
  return voidLedgerEntryImpl(...args)
}

export async function markLedgerPayablePaid(
  ...args: Parameters<typeof markLedgerPayablePaidImpl>
) {
  return markLedgerPayablePaidImpl(...args)
}

export async function payEntityPayables(
  ...args: Parameters<typeof payEntityPayablesImpl>
) {
  return payEntityPayablesImpl(...args)
}

export async function updateLedgerPaymentMethod(
  ...args: Parameters<typeof updateLedgerPaymentMethodImpl>
) {
  return updateLedgerPaymentMethodImpl(...args)
}

export async function updateLedgerCurrencyMeta(
  ...args: Parameters<typeof updateLedgerCurrencyMetaImpl>
) {
  return updateLedgerCurrencyMetaImpl(...args)
}

export async function deleteLedgerAttachment(
  ...args: Parameters<typeof deleteLedgerAttachmentImpl>
) {
  return deleteLedgerAttachmentImpl(...args)
}

export async function addLedgerEntryUpdate(
  ...args: Parameters<typeof addLedgerEntryUpdateImpl>
) {
  return addLedgerEntryUpdateImpl(...args)
}

export async function applyLedgerOcrFields(
  ...args: Parameters<typeof applyLedgerOcrFieldsImpl>
) {
  return applyLedgerOcrFieldsImpl(...args)
}

export async function importCompanyLedgerCsv(
  ...args: Parameters<typeof importCompanyLedgerCsvImpl>
) {
  return importCompanyLedgerCsvImpl(...args)
}
