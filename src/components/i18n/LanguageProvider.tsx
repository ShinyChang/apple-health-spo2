import React from 'react'
import { dicts, get, formatTemplate, type Lang } from '../../i18n'
import { zhTW, enUS } from 'date-fns/locale'

export type I18nContextValue = {
  lang: Lang
  setLang: (l: Lang) => void
  t: (key: string, params?: Record<string, any>) => string
  locale: Locale
}

export const I18nCtx = React.createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => {},
  t: (k: string) => k,
  locale: enUS,
})

const LANG_STORAGE_KEY = 'app.lang'

export function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY)
    if (saved === 'zh' || saved === 'en') return saved
  } catch {}
  const nav = (typeof navigator !== 'undefined' && (navigator.language || '')) || ''
  return /^zh/i.test(nav) ? 'zh' : 'en'
}

export default function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = React.useState<Lang>(() => detectLang())

  const setLang = React.useCallback((l: Lang) => {
    setLangState(l)
    try {
      localStorage.setItem(LANG_STORAGE_KEY, l)
    } catch {}
    // sync other islands
    try {
      window.dispatchEvent(new CustomEvent('i18n:lang-changed', { detail: { lang: l } }))
    } catch {}
  }, [])

  React.useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LANG_STORAGE_KEY && (e.newValue === 'zh' || e.newValue === 'en')) {
        setLangState(e.newValue)
      }
    }
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent).detail
      if (detail?.lang === 'zh' || detail?.lang === 'en') setLangState(detail.lang)
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('i18n:lang-changed', onCustom as any)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('i18n:lang-changed', onCustom as any)
    }
  }, [])

  const dict = dicts[lang]
  const locale = lang === 'zh' ? zhTW : enUS

  const t = React.useCallback((key: string, params?: Record<string, any>) => {
    const val = get(dict, key)
    if (typeof val === 'string') return formatTemplate(val, params)
    if (val !== undefined) return formatTemplate(String(val), params)
    console.warn(`Missing translation key: ${key} in lang: ${lang}`)
    return key
  }, [dict, lang])

  const value = React.useMemo(() => ({ lang, setLang, t, locale }), [lang, setLang, t, locale])

  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>
}

