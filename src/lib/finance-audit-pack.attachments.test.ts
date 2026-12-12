import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import {
  packAuditAttachments,
  type AuditPackPayload,
} from '@/lib/finance-audit-pack'

function samplePayload(): AuditPackPayload {
  const fileUrl = `data:image/webp;base64,${Buffer.from('voucher-bytes').toString('base64')}`
  return {
    scope: 'company',
    scopeLabel: '公司',
    companyName: '測試公司',
    periodLabel: '2026 年 3 月',
    periodFromLabel: '2026-03-01',
    periodToLabel: '2026-03-31',
    issuedAtLabel: '2026-12-11',
    incomeTotal: 0,
    expenseTotal: 100,
    balance: -100,
    lineCount: 1,
    categories: [{ category: '交通', income: 0, expense: 100 }],
    zipFileName: 'audit_company_test.zip',
    attachmentsNote: 'test',
    lines: [
      {
        lineNo: 1,
        lineKey: '0001',
        id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        dateLabel: '2026-03-15',
        type: 'EXPENSE',
        typeLabel: '支出',
        amount: 100,
        amountBase: 100,
        currency: 'HKD',
        fxRate: null,
        fundPool: '',
        category: '交通',
        content: '的士',
        note: '',
        paymentMethod: '',
        projectCode: '',
        projectTitle: '',
        entityName: '',
        entityCode: '',
        reducesReceivable: false,
        isPayable: false,
        payableOpen: false,
        createdByName: 'Admin',
        attachmentCount: 1,
        folderName: '0001_2026-03-15_aaaaaaaa',
        attachments: [
          {
            id: 'att-1',
            exportName: '01_receipt.webp',
            sourceName: 'receipt.webp',
            fileName: 'receipt.webp',
            mimeType: 'image/webp',
            zipPath: 'attachments/0001_2026-03-15_aaaaaaaa/01_receipt.webp',
            fileUrl,
            included: false,
          },
        ],
      },
    ],
  }
}

describe('packAuditAttachments', () => {
  it('packs attachment bytes under line-keyed folders', async () => {
    const payload = samplePayload()
    const zip = new JSZip()
    await packAuditAttachments(payload, zip)
    expect(payload.lines[0].attachments[0].included).toBe(true)
    const path = 'attachments/0001_2026-03-15_aaaaaaaa/01_receipt.webp'
    const file = zip.file(path)
    expect(file).toBeTruthy()
    const bytes = await file!.async('nodebuffer')
    expect(bytes.toString('utf8')).toBe('voucher-bytes')
  })
})
