'use server'

/**
 * Project server actions barrel — call sites import from here.
 * Next/Turbopack drops `export { x } from` for server actions, so we
 * re-export via thin wrappers that keep action metadata on this module.
 */
import {
  createProject as createProjectImpl,
  addProjectUpdate as addProjectUpdateImpl,
  updateProjectWhatsAppGroup as updateProjectWhatsAppGroupImpl,
  updateProjectOwner as updateProjectOwnerImpl,
  updateProjectCustomer as updateProjectCustomerImpl,
  updateProjectStatus as updateProjectStatusImpl,
} from './projects/core'
import {
  addProjectScheduleItem as addProjectScheduleItemImpl,
  updateProjectScheduleItem as updateProjectScheduleItemImpl,
  toggleProjectScheduleComplete as toggleProjectScheduleCompleteImpl,
  deleteProjectScheduleItem as deleteProjectScheduleItemImpl,
  uploadScheduleItemAttachments as uploadScheduleItemAttachmentsImpl,
  deleteScheduleItemAttachment as deleteScheduleItemAttachmentImpl,
} from './projects/schedule'

export async function createProject(...args: Parameters<typeof createProjectImpl>) {
  return createProjectImpl(...args)
}

export async function addProjectUpdate(...args: Parameters<typeof addProjectUpdateImpl>) {
  return addProjectUpdateImpl(...args)
}

export async function updateProjectWhatsAppGroup(
  ...args: Parameters<typeof updateProjectWhatsAppGroupImpl>
) {
  return updateProjectWhatsAppGroupImpl(...args)
}

export async function updateProjectOwner(
  ...args: Parameters<typeof updateProjectOwnerImpl>
) {
  return updateProjectOwnerImpl(...args)
}

export async function updateProjectCustomer(
  ...args: Parameters<typeof updateProjectCustomerImpl>
) {
  return updateProjectCustomerImpl(...args)
}

export async function updateProjectStatus(
  ...args: Parameters<typeof updateProjectStatusImpl>
) {
  return updateProjectStatusImpl(...args)
}

export async function addProjectScheduleItem(
  ...args: Parameters<typeof addProjectScheduleItemImpl>
) {
  return addProjectScheduleItemImpl(...args)
}

export async function updateProjectScheduleItem(
  ...args: Parameters<typeof updateProjectScheduleItemImpl>
) {
  return updateProjectScheduleItemImpl(...args)
}

export async function toggleProjectScheduleComplete(
  ...args: Parameters<typeof toggleProjectScheduleCompleteImpl>
) {
  return toggleProjectScheduleCompleteImpl(...args)
}

export async function deleteProjectScheduleItem(
  ...args: Parameters<typeof deleteProjectScheduleItemImpl>
) {
  return deleteProjectScheduleItemImpl(...args)
}

export async function uploadScheduleItemAttachments(
  ...args: Parameters<typeof uploadScheduleItemAttachmentsImpl>
) {
  return uploadScheduleItemAttachmentsImpl(...args)
}

export async function deleteScheduleItemAttachment(
  ...args: Parameters<typeof deleteScheduleItemAttachmentImpl>
) {
  return deleteScheduleItemAttachmentImpl(...args)
}
