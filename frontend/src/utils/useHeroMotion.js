/**
 * @file utils/useHeroMotion.js
 * @description Hook dùng chung cho chuyển động Hero Banner:
 * 1) `useHeroParallax`: dịch chuyển nhẹ ±6px theo chuột trên desktop bằng cập nhật DOM trực tiếp
 *    qua `requestAnimationFrame` (0 React re-render khi rê chuột), tôn trọng `prefers-reduced-motion`.
 * 2) `useRotatingPlaceholder`: đổi gợi ý tìm kiếm mượt mỗi 3.5 giây.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Tạo hiệu ứng parallax nhẹ cho Hero Banner mà không kích hoạt React re-render khi di chuột.
 *
 * @returns {{ parallaxRef: import('react').RefObject<HTMLElement|null>, parallaxStyle: undefined, handleMouseMove: (e: MouseEvent) => void, handleMouseLeave: () => void }}
 */
export function useHeroParallax() {
  const parallaxRef = useRef(null)
  const rafRef = useRef(0)

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    },
    []
  )

  const handleMouseMove = useCallback(e => {
    if (prefersReducedMotion()) return
    const target = parallaxRef.current
    if (!target) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2
    const px = Number((nx * -6).toFixed(2))
    const py = Number((ny * -6).toFixed(2))

    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      target.style.setProperty('--hero-px', `${px}px`)
      target.style.setProperty('--hero-py', `${py}px`)
    })
  }, [])

  const handleMouseLeave = useCallback(() => {
    const target = parallaxRef.current
    if (!target) return
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    target.style.setProperty('--hero-px', '0px')
    target.style.setProperty('--hero-py', '0px')
  }, [])

  return {
    parallaxRef,
    parallaxStyle: undefined,
    handleMouseMove,
    handleMouseLeave,
  }
}

export function useRotatingPlaceholder(phrases, intervalMs = 3500) {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (!Array.isArray(phrases) || phrases.length <= 1) return undefined
    if (prefersReducedMotion()) return undefined
    const timer = setInterval(() => {
      setIndex(prev => (prev + 1) % phrases.length)
    }, intervalMs)
    return () => clearInterval(timer)
  }, [phrases, intervalMs])

  return Array.isArray(phrases) && phrases.length > 0 ? phrases[index % phrases.length] : ''
}
