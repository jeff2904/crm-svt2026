import { QRCodeSVG } from 'qrcode.react'
import { cn } from '../../lib/utils'

export function QrCode({
  value,
  size = 128,
  className,
  level = 'M',
  fgColor = '#0b1220',
  bgColor = '#ffffff',
  title,
}: {
  value: string
  size?: number
  className?: string
  level?: 'L' | 'M' | 'Q' | 'H'
  fgColor?: string
  bgColor?: string
  title?: string
}) {
  return (
    <div className={cn('inline-flex overflow-hidden rounded-lg bg-white p-1', className)} title={title}>
      <QRCodeSVG
        value={value || ' '}
        size={size}
        level={level}
        fgColor={fgColor}
        bgColor={bgColor}
        marginSize={1}
        title={title}
      />
    </div>
  )
}
