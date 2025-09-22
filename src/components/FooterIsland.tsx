import React from 'react'
import LanguageProvider, { I18nCtx } from './i18n/LanguageProvider'

function FooterInner() {
  const { t } = React.useContext(I18nCtx)
  
  return (
    <footer className="border-t py-6 md:py-0">
      <div className="container flex flex-col items-center justify-between gap-4 md:h-24 md:flex-row">
        <div className="flex flex-col items-center gap-4 px-8 md:flex-row md:gap-2 md:px-0">
          <p className="text-center text-sm leading-loose text-muted-foreground md:text-left">
            {t('footer.disclaimer')}
          </p>
        </div>
        <div className="flex items-center space-x-4 text-sm text-muted-foreground">
          <span>{t('footer.version')}</span>
        </div>
      </div>
    </footer>
  )
}

export default function FooterIsland() {
  return (
    <LanguageProvider>
      <FooterInner />
    </LanguageProvider>
  )
}
