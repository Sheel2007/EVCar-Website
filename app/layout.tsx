import type { Metadata, Viewport } from 'next'
import { Boldonse, Familjen_Grotesk, Yesteryear } from 'next/font/google'
import { Loader } from '@/components/loader'
import './globals.css'

// Round letters like the wheels, tight uprights like the tubing
const display = Boldonse({ subsets: ['latin'], weight: '400', variable: '--display', display: 'swap' })
const text = Familjen_Grotesk({ subsets: ['latin'], variable: '--text', display: 'swap' })
// Only used for the lettering on the car's windscreen
const script = Yesteryear({ subsets: ['latin'], weight: '400', variable: '--script', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL('https://sheel2007.github.io'),
  title: 'Grace Hopper EV',
  description: 'A three-wheeled electric car built by students at the Grace Hopper Center in Arlington, Virginia, being taught to drive itself one control at a time.',
  openGraph: { title: 'Grace Hopper EV', description: 'A student-built electric car, learning to drive itself.', images: ['/EVCar-Website/og.jpg'], type: 'website' },
  twitter: { card: 'summary_large_image' },
}
export const viewport: Viewport = { themeColor: '#17111f', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scene="hero" data-loading="" className={`${display.variable} ${text.variable} ${script.variable}`} suppressHydrationWarning>
      <body>
        <noscript><style>{'.loader{display:none}'}</style></noscript>
        <Loader />
        {children}
      </body>
    </html>
  )
}
