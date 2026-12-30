let activeLocks = 0
let previousOverflow = ''

/** Bloquea el scroll del documento con contador para soportar modales anidados. */
export function lockBodyScroll(): void {
  if (typeof document === 'undefined') return
  if (activeLocks === 0) {
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  activeLocks += 1
}

export function unlockBodyScroll(): void {
  if (typeof document === 'undefined') return
  if (activeLocks <= 0) return
  activeLocks -= 1
  if (activeLocks === 0) {
    document.body.style.overflow = previousOverflow
    previousOverflow = ''
  }
}

export function isBodyScrollLocked(): boolean {
  return activeLocks > 0
}
