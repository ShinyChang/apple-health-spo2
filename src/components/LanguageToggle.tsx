import React from 'react'
import LanguageProvider, { I18nCtx } from './i18n/LanguageProvider'

export default function LanguageToggle() {
  const { lang, setLang, t } = React.useContext(I18nCtx)
  return (
    <button
      onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
      className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background border px-2 h-8 hover:bg-accent hover:text-accent-foreground"
      aria-label={t('common.switchLang')}
      title={t('common.switchLang')}
    >
      {lang === 'zh' ? 'EN' : '繁中'}
    </button>
  )
}

