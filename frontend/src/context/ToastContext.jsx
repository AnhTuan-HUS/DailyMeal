import { createContext, useContext, useState, useCallback, useRef } from 'react'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [state, setState] = useState({ message: '', actionLabel: '', onAction: null })
  const [visible, setVisible] = useState(false)
  const timerRef = useRef(null)

  const showToast = useCallback((msg, options = {}) => {
    const duration = Number(options?.duration) > 0 ? Number(options.duration) : 2300
    setState({
      message: msg,
      actionLabel: options?.actionLabel || '',
      onAction: typeof options?.onAction === 'function' ? options.onAction : null,
    })
    setVisible(true)
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setVisible(false), duration)
  }, [])

  function handleActionClick() {
    const fn = state.onAction
    clearTimeout(timerRef.current)
    setVisible(false)
    if (fn) fn()
  }

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className={`toast${visible ? ' show' : ''}`} role="status" aria-live="polite">
        <span>{state.message}</span>
        {state.actionLabel && state.onAction && (
          <button type="button" className="toast-action" onClick={handleActionClick}>
            {state.actionLabel}
          </button>
        )}
      </div>
    </ToastContext.Provider>
  )
}

// oxlint-disable-next-line react/only-export-components
export function useToast() {
  return useContext(ToastContext)
}
