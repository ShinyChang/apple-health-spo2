import React from 'react'
import LanguageProvider, { I18nCtx } from './i18n/LanguageProvider'

function HeroInner() {
  const { t } = React.useContext(I18nCtx)
  
  return (
    <div className="flex flex-col items-center space-y-4 text-center">
      <h1 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl lg:text-6xl/none">
        {t('hero.title')}
      </h1>
      <p className="mx-auto max-w-[700px] text-gray-500 md:text-xl dark:text-gray-400">
        {t('hero.description')}
      </p>
      <div className="flex items-center space-x-2 text-sm text-muted-foreground">
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
        </svg>
        <span>{t('hero.privacy')}</span>
      </div>
    </div>
  )
}

export default function HeroIsland() {
  return (
    <LanguageProvider>
      <HeroInner />
    </LanguageProvider>
  )
}
