'use server'

/**
 * Entity server actions barrel — call sites import from here.
 * Next/Turbopack drops `export { x } from` for server actions, so we
 * re-export via thin wrappers that keep action metadata on this module.
 */
import {
  createEntity as createEntityImpl,
  updateEntity as updateEntityImpl,
  setEntityCategoryBinding as setEntityCategoryBindingImpl,
  deleteEntityAttachment as deleteEntityAttachmentImpl,
  upsertEntityMember as upsertEntityMemberImpl,
  removeEntityMember as removeEntityMemberImpl,
} from './entities/core'
import {
  createEntityTask as createEntityTaskImpl,
  updateEntityTask as updateEntityTaskImpl,
  toggleEntityTaskComplete as toggleEntityTaskCompleteImpl,
  deleteEntityTask as deleteEntityTaskImpl,
  deleteEntityTaskAttachment as deleteEntityTaskAttachmentImpl,
  applyEntityTaskOcr as applyEntityTaskOcrImpl,
} from './entities/tasks'
import {
  createEntityContract as createEntityContractImpl,
  updateEntityContract as updateEntityContractImpl,
  deleteEntityContract as deleteEntityContractImpl,
  deleteEntityContractAttachment as deleteEntityContractAttachmentImpl,
  applyEntityContractOcr as applyEntityContractOcrImpl,
} from './entities/contracts'
import {
  createEntityContact as createEntityContactImpl,
  linkEntityContact as linkEntityContactImpl,
  unlinkEntityContact as unlinkEntityContactImpl,
} from './entities/contacts'

export async function createEntity(...args: Parameters<typeof createEntityImpl>) {
  return createEntityImpl(...args)
}

export async function updateEntity(...args: Parameters<typeof updateEntityImpl>) {
  return updateEntityImpl(...args)
}

export async function setEntityCategoryBinding(
  ...args: Parameters<typeof setEntityCategoryBindingImpl>
) {
  return setEntityCategoryBindingImpl(...args)
}

export async function deleteEntityAttachment(
  ...args: Parameters<typeof deleteEntityAttachmentImpl>
) {
  return deleteEntityAttachmentImpl(...args)
}

export async function upsertEntityMember(
  ...args: Parameters<typeof upsertEntityMemberImpl>
) {
  return upsertEntityMemberImpl(...args)
}

export async function removeEntityMember(
  ...args: Parameters<typeof removeEntityMemberImpl>
) {
  return removeEntityMemberImpl(...args)
}

export async function createEntityTask(
  ...args: Parameters<typeof createEntityTaskImpl>
) {
  return createEntityTaskImpl(...args)
}

export async function updateEntityTask(
  ...args: Parameters<typeof updateEntityTaskImpl>
) {
  return updateEntityTaskImpl(...args)
}

export async function toggleEntityTaskComplete(
  ...args: Parameters<typeof toggleEntityTaskCompleteImpl>
) {
  return toggleEntityTaskCompleteImpl(...args)
}

export async function deleteEntityTask(
  ...args: Parameters<typeof deleteEntityTaskImpl>
) {
  return deleteEntityTaskImpl(...args)
}

export async function deleteEntityTaskAttachment(
  ...args: Parameters<typeof deleteEntityTaskAttachmentImpl>
) {
  return deleteEntityTaskAttachmentImpl(...args)
}

export async function applyEntityTaskOcr(
  ...args: Parameters<typeof applyEntityTaskOcrImpl>
) {
  return applyEntityTaskOcrImpl(...args)
}

export async function createEntityContract(
  ...args: Parameters<typeof createEntityContractImpl>
) {
  return createEntityContractImpl(...args)
}

export async function updateEntityContract(
  ...args: Parameters<typeof updateEntityContractImpl>
) {
  return updateEntityContractImpl(...args)
}

export async function deleteEntityContract(
  ...args: Parameters<typeof deleteEntityContractImpl>
) {
  return deleteEntityContractImpl(...args)
}

export async function deleteEntityContractAttachment(
  ...args: Parameters<typeof deleteEntityContractAttachmentImpl>
) {
  return deleteEntityContractAttachmentImpl(...args)
}

export async function applyEntityContractOcr(
  ...args: Parameters<typeof applyEntityContractOcrImpl>
) {
  return applyEntityContractOcrImpl(...args)
}

export async function createEntityContact(
  ...args: Parameters<typeof createEntityContactImpl>
) {
  return createEntityContactImpl(...args)
}

export async function linkEntityContact(
  ...args: Parameters<typeof linkEntityContactImpl>
) {
  return linkEntityContactImpl(...args)
}

export async function unlinkEntityContact(
  ...args: Parameters<typeof unlinkEntityContactImpl>
) {
  return unlinkEntityContactImpl(...args)
}
