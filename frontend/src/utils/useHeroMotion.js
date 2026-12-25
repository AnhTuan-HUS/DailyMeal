/**
 * @file utils/useHeroMotion.js
 * @description Hook dùng chung cho chuyển động Hero Banner:
 * 1) `useHeroParallax`: dịch chuyển nhẹ ±6px theo chuột trên desktop, tôn trọng `prefers-reduced-motion`.
 * 2) `useRotatingPlaceholder`: đổi gợi ý tìm kiếm mượt mỗi 3.5 giây.
 */
import { useCallback, useEffect, useState } from 'react'

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
}

export function useHeroParallax() {
  const [offset, setOffset] = useState({ x: 0, y: 0 })

  const handleMouseMove = useCallback(e => {
    if (prefersReducedMotion()) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2
    setOffset({
      x: Number((nx * -6).toFixed(2)),
      y: Number((ny * -6).toFixed(2)),
    })
  }, [])

  const handleMouseLeave = useCallback(() => {
    setOffset({ x: 0, y: 0 })
  }, [])

  return {
    parallaxStyle: {
      '--hero-px': `${offset.x}px`,
      '--hero-py': `${offset.y}px`,
    },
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
