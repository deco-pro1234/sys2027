'use server'

/**
 * Entity server actions barrel — prefer importing from here so call sites stay stable.
 * Implementation: ./entities/core.ts, tasks.ts, contracts.ts, contacts.ts
 */
export {
  createEntity,
  updateEntity,
  setEntityCategoryBinding,
  deleteEntityAttachment,
  upsertEntityMember,
  removeEntityMember,
} from './entities/core'

export {
  createEntityTask,
  updateEntityTask,
  toggleEntityTaskComplete,
  deleteEntityTask,
  deleteEntityTaskAttachment,
  applyEntityTaskOcr,
} from './entities/tasks'

export {
  createEntityContract,
  updateEntityContract,
  deleteEntityContract,
  deleteEntityContractAttachment,
  applyEntityContractOcr,
} from './entities/contracts'

export {
  createEntityContact,
  linkEntityContact,
  unlinkEntityContact,
} from './entities/contacts'
