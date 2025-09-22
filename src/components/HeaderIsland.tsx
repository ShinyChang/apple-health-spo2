import React from 'react'
import LanguageProvider, { I18nCtx } from './i18n/LanguageProvider'
import LanguageToggle from './LanguageToggle'

export default function HeaderIsland() {
  return (
    <LanguageProvider>
      <HeaderInner />
    </LanguageProvider>
  )
}

function HeaderInner() {
  const { t } = React.useContext(I18nCtx)
  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center">
        <div className="mr-4 flex">
          <a className="mr-6 flex items-center space-x-2" href="/">
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
            </svg>
            <span className="hidden font-bold sm:inline-block">
              {t('header.title')}
            </span>
          </a>
        </div>
        <div className="flex flex-1 items-center justify-end space-x-2">
          <nav className="flex items-center space-x-2">
            <button
              id="help-button"
              className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background hover:bg-accent hover:text-accent-foreground h-9 py-2 px-3"
              onClick={() => window.open('/offline/help.html', '_blank')}
            >
              {t('header.help')}
            </button>
            <LanguageToggle />
          </nav>
        </div>
      </div>
    </header>
  )
}

