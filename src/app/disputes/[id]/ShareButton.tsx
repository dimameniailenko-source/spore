'use client'

import { useState } from 'react'

export function ShareButton({ disputeId }: { disputeId: string }) {
  const [copied, setCopied] = useState(false)

  const [manualUrl, setManualUrl] = useState('')

  const handleShare = async () => {
    const url = new URL(`/disputes/${encodeURIComponent(disputeId)}`, window.location.origin).href
    try { await navigator.clipboard.writeText(url) } catch { setManualUrl(url); return }
    setManualUrl('')
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (manualUrl) return <label className="text-sm">Скопируйте ссылку<input className="block bg-gray-800 p-1" value={manualUrl} readOnly onFocus={e => e.target.select()} /></label>

  return (
    <button
      onClick={handleShare}
      className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-200 transition-colors"
    >
      {copied ? (
        <>
          <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <span className="text-green-400">Ссылка скопирована!</span>
        </>
      ) : (
        <>
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
          </svg>
          <span>Поделиться</span>
        </>
      )}
    </button>
  )
}
