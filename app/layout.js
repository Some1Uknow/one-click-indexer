import './globals.css'

export const metadata = {
  title: 'Solana Indexer Copilot',
  description: 'Paste a Solana program ID and get a runnable SQD starter project.',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
