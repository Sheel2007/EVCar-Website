import type { Metadata, Viewport } from 'next'
import { Archivo, Yesteryear } from 'next/font/google'
import './globals.css'

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--archivo', display: 'swap' })
// Only used for the lettering on the car's windscreen
const script = Yesteryear({ subsets: ['latin'], weight: '400', variable: '--script', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL('https://sheel2007.github.io'),
  title: 'Career Center EV',
  description: 'A three-wheeled electric car built by students at Arlington Career Center, being taught to drive itself one control at a time.',
  openGraph: { title: 'Career Center EV', description: 'A student-built electric car, learning to drive itself.', images: ['/EVCar-Website/og.jpg'], type: 'website' },
  twitter: { card: 'summary_large_image' },
}
export const viewport: Viewport = { themeColor: '#17111f', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scene="hero" className={`${archivo.variable} ${script.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  )
}
