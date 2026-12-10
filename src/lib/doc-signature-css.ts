/** Shared signature-block CSS fragments (hex-only for html2canvas). */
export function signatureBlockCss(prefix: string) {
  const p = prefix
  return `
#${p}-print-root .${p}-sign,
.${p}-sign {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px;
  margin-top: 28px;
  break-inside: avoid;
  page-break-inside: avoid;
}
#${p}-print-root .${p}-sign-box,
.${p}-sign-box {
  border: 1px solid #e4e4e7;
  border-radius: 8px;
  padding: 10px 12px 12px;
  min-height: 110px;
}
#${p}-print-root .${p}-sign-lbl,
.${p}-sign-lbl {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: #71717a;
}
#${p}-print-root .${p}-sign-space,
.${p}-sign-space {
  min-height: 56px;
  margin-top: 8px;
}
#${p}-print-root .${p}-sign-stamp,
.${p}-sign-stamp {
  display: block;
  margin-top: 8px;
  max-height: 72px;
  max-width: 160px;
  width: auto;
  object-fit: contain;
}
#${p}-print-root .${p}-sign-line,
.${p}-sign-line {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid #d4d4d8;
  font-size: 10px;
  color: #52525b;
}
#${p}-print-root .${p}-sign-single,
.${p}-sign-single {
  grid-template-columns: 1fr;
  max-width: 320px;
  margin-left: auto;
}
`
}

/** Brand header CSS for docs that don't yet define qp-/co- style heads. */
export function brandHeaderCss(prefix: string) {
  const p = prefix
  return `
#${p}-print-root .${p}-head,
.${p}-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid #e4e4e7;
  break-inside: avoid;
  page-break-inside: avoid;
}
#${p}-print-root .${p}-brand,
.${p}-brand {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
}
#${p}-print-root .${p}-logo,
.${p}-logo {
  display: block;
  height: 52px;
  width: auto;
  max-width: 140px;
  object-fit: contain;
}
#${p}-print-root .${p}-company-name,
.${p}-company-name {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #09090b;
}
#${p}-print-root .${p}-tagline,
.${p}-tagline {
  margin-top: 2px;
  font-size: 11px;
  font-weight: 400;
  color: #a1a1aa;
}
#${p}-print-root .${p}-company-meta,
.${p}-company-meta {
  margin-top: 6px;
  font-size: 10px;
  line-height: 1.5;
  color: #52525b;
}
#${p}-print-root .${p}-doc-title,
.${p}-doc-title {
  text-align: right;
  flex-shrink: 0;
}
#${p}-print-root .${p}-doc-title strong,
.${p}-doc-title strong {
  display: block;
  font-size: 18px;
  font-weight: 700;
  color: #18181b;
}
#${p}-print-root .${p}-doc-title span,
.${p}-doc-title span {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  font-weight: 400;
  color: #a1a1aa;
}
`
}
