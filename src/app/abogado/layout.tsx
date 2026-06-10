'use client'

import { AbogadoProvider, useAbogado } from './_components/abogado-context'
import { Sidebar, TopBar } from './_components/shell'

function Shell({ children }: { children: React.ReactNode }) {
  const { dark } = useAbogado()
  return (
    <div className={`abg ${dark ? 'abg-dark' : ''}`}>
      <Sidebar />
      <div className="main">
        <TopBar />
        <div className="content">{children}</div>
      </div>
    </div>
  )
}

export default function AbogadoLayout({ children }: { children: React.ReactNode }) {
  // El middleware ya garantiza role='abogado' en /abogado/*.
  return (
    <AbogadoProvider>
      <Shell>{children}</Shell>
    </AbogadoProvider>
  )
}
