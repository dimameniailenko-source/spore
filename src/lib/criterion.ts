export const methods = {source:'По источнику',link:'По конкретной ссылке',mutual:'По понятиям'} as const
export type ResolutionMethod = keyof typeof methods
export const sources = ['Reuters','BBC News','РБК','FIFA','УЕФА','ЦБ РФ','Росстат','Мосбиржа']
export function safeLink(raw: string | null | undefined) {
  if (!raw || raw.length > 1000 || /[\s<>]/.test(raw) || !/^https?:\/\//i.test(raw)) return null
  try {
    const url = new URL(raw)
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null
    return url.href.length <= 1000 ? url.href : null
  } catch { return null }
}
