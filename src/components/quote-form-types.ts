export type QuoteFormLine = {
  description: string
  quantity: number
  unitPrice: number
  /** Amber highlight: drafted from scope OCR (cleared on edit). */
  fromAi?: boolean
}

export type QuoteFormInstallment = {
  label: string
  percent: number
  amount?: number
}
