import { afterEach, describe, expect, it } from 'vitest'
import { gatewaySourceStamp, withGatewaySourceStamp } from './gateway-source'

const ORIG_ID = process.env.WA_PROJECT_ID
const ORIG_NAME = process.env.WA_PROJECT_NAME

afterEach(() => {
  if (ORIG_ID === undefined) delete process.env.WA_PROJECT_ID
  else process.env.WA_PROJECT_ID = ORIG_ID
  if (ORIG_NAME === undefined) delete process.env.WA_PROJECT_NAME
  else process.env.WA_PROJECT_NAME = ORIG_NAME
})

describe('gatewaySourceStamp', () => {
  it('uses id only', () => {
    process.env.WA_PROJECT_ID = 'deco1'
    delete process.env.WA_PROJECT_NAME
    expect(gatewaySourceStamp()).toBe('【deco1】')
  })

  it('combines name and id', () => {
    process.env.WA_PROJECT_ID = 'deco1'
    process.env.WA_PROJECT_NAME = 'deco sys'
    expect(gatewaySourceStamp()).toBe('【deco sys｜deco1】')
  })

  it('uses name only when id missing', () => {
    delete process.env.WA_PROJECT_ID
    process.env.WA_PROJECT_NAME = 'deco sys'
    expect(gatewaySourceStamp()).toBe('【deco sys】')
  })
})

describe('withGatewaySourceStamp', () => {
  it('prepends once and is idempotent', () => {
    process.env.WA_PROJECT_ID = 'deco1'
    delete process.env.WA_PROJECT_NAME
    const once = withGatewaySourceStamp('幫助選單')
    expect(once).toBe('【deco1】\n幫助選單')
    expect(withGatewaySourceStamp(once)).toBe(once)
  })
})
