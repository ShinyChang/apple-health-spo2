import en from './en'
import zh from './zh'

export type Lang = 'en' | 'zh'
export type Dict = typeof en

export const dicts: Record<Lang, Dict> = { en, zh }

export function get(obj: any, path: string): any {
  return path.split('.').reduce((o, k) => (o && k in o ? o[k] : undefined), obj)
}

export function formatTemplate(str: string, params?: Record<string, any>) {
  if (!params) return str
  return str.replace(/\{(.*?)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`))
}

