import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'
import Icon from '../components/common/Icon'
import { ToastContext } from './toast'
import type { ToastTone } from './toast'

interface ToastItem { id: number; message: string; tone: ToastTone }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const show = useCallback((message: string, tone: ToastTone = 'success') => {
    const id = Date.now() + Math.random()
    setToasts(prev => [...prev.slice(-3), { id, message, tone }])
    setTimeout(() => {
      setToasts(prev => prev.filter(item => item.id !== id))
    }, 3600)
  }, [])

  function dismiss(id: number) {
    setToasts(prev => prev.filter(item => item.id !== id))
  }

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div className="toast-stack" aria-live="polite" aria-atomic="true">
        {toasts.map(item => (
          <div key={item.id} className={`toast toast-${item.tone}`} role={item.tone === 'error' ? 'alert' : 'status'}>
            <Icon name={item.tone === 'success' ? 'check' : 'info'} size={16} />
            <span>{item.message}</span>
            <button type="button" className="toast-close" aria-label="Fermer" onClick={() => dismiss(item.id)}>
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
