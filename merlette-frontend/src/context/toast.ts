import { createContext, useContext } from 'react'

export type ToastTone = 'success' | 'error' | 'info'
export interface ToastContextValue {
  show: (message: string, tone?: ToastTone) => void
}

export const ToastContext = createContext<ToastContextValue>({ show: () => {} })

export function useToast() {
  return useContext(ToastContext)
}
