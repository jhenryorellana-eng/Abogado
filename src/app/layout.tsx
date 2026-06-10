import type { Metadata } from 'next'
import { Nunito } from 'next/font/google'
import 'material-symbols/rounded.css'
import './globals.css'

const nunito = Nunito({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-nunito',
})

export const metadata: Metadata = {
  title: 'UsaLatinoPrime · Revisión Legal',
  description:
    'Panel del abogado revisor — validación de cumplimiento de expedientes migratorios. No constituye representación legal.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={nunito.variable}>{children}</body>
    </html>
  )
}
