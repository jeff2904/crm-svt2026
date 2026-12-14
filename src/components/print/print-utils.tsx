import type { ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import type { Order, Settings } from '../../lib/types'
import { trackingUrlForOrder } from '../../lib/links'
import { formatDate, formatDateTime, formatTime, mixColor, contrastText } from '../../lib/utils'
import { SERVICE_META } from '../../lib/constants'

export function accentFor(settings: Settings, type: Order['type']): string {
  return type === 'EG' ? settings.branding.egColor : settings.branding.fgColor
}

export function tintFor(color: string, amount = 0.92): string {
  return mixColor(color, '#ffffff', amount)
}

export function PrintMark({ on, color = '#111', size = 3.2 }: { on: boolean; color?: string; size?: number }) {
  return (
    <svg
      width={`${size}mm`}
      height={`${size}mm`}
      viewBox="0 0 16 16"
      fill="none"
      style={{ display: 'inline-block', verticalAlign: '-0.5mm', flexShrink: 0 }}
      aria-hidden
    >
      <rect x="1" y="1" width="14" height="14" rx="2" stroke={color} strokeWidth="1.4" />
      {on ? (
        <path d="M4 8.2 6.8 11 12 4.8" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M5 5 11 11M11 5 5 11" stroke={color} strokeOpacity="0.35" strokeWidth="1.2" strokeLinecap="round" />
      )}
    </svg>
  )
}

export function DocSeparator({ color = '#111', dashed = true }: { color?: string; dashed?: boolean }) {
  return (
    <div
      style={{
        borderTop: dashed ? `0.35mm dashed ${color}` : `0.35mm solid ${color}`,
        opacity: 0.35,
        margin: '2mm 0',
      }}
    />
  )
}

export function TrackingQr({
  order,
  size,
  accent,
  compact,
}: {
  order: Order
  size: number
  accent: string
  compact?: boolean
}) {
  const value = trackingUrlForOrder(order)
  const dense = value.length > 170
  const qrSize = dense ? Math.max(size, compact ? 88 : 112) : size
  const level = dense ? 'L' : 'M'
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ border: `0.35mm solid ${accent}`, borderRadius: '1.5mm', padding: '1mm', display: 'inline-block' }}>
        <QRCodeSVG value={value} size={qrSize} level={level} marginSize={0} fgColor="#0b1220" bgColor="#ffffff" />
      </div>
      <div style={{ fontSize: compact ? '5.4pt' : '7pt', fontWeight: 700, marginTop: '0.8mm' }}>Sigue tu servicio</div>
      <div style={{ fontSize: compact ? '4.8pt' : '6pt', color: '#555' }}>Escanéalo con tu celular</div>
    </div>
  )
}

export function SealPrint({ settings, size = '18mm' }: { settings: Settings; size?: string }) {
  if (settings.branding.sealDataUrl) {
    return <img src={settings.branding.sealDataUrl} alt="Sello" style={{ height: size, objectFit: 'contain' }} />
  }
  const color = settings.branding.brandColor
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        border: `0.55mm dashed ${color}`,
        color,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '1mm',
        fontSize: '4.4pt',
        lineHeight: 1.25,
        fontWeight: 700,
        textTransform: 'uppercase',
      }}
    >
      <span>{settings.business.name}</span>
      <span style={{ width: '60%', borderTop: `0.2mm solid ${color}`, margin: '0.6mm 0' }} />
      <span>RUC {settings.business.ruc}</span>
      <span>Servicio técnico</span>
    </div>
  )
}

export function Signatures({
  order,
  settings,
  accent,
  compact,
  label = 'Firma del cliente',
  showSeal = true,
}: {
  order: Order
  settings: Settings
  accent: string
  compact?: boolean
  label?: string
  showSeal?: boolean
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: compact ? '3mm' : '10mm', marginTop: '3mm' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        {order.clientSignatureUrl ? (
          <img
            src={order.clientSignatureUrl}
            alt="Firma del cliente"
            style={{ height: compact ? '13mm' : '20mm', display: 'block', margin: '0 auto 0.5mm', maxWidth: '100%', objectFit: 'contain' }}
          />
        ) : (
          <div style={{ height: compact ? '13mm' : '20mm' }} />
        )}
        <div
          style={{
            borderTop: `0.35mm solid #333`,
            paddingTop: '1mm',
            textAlign: 'center',
            fontSize: compact ? '5.6pt' : '7.5pt',
            color: '#333',
          }}
        >
          {label}
          <div style={{ fontWeight: 700, color: '#111' }}>{order.client.name}</div>
          <div style={{ fontSize: compact ? '5pt' : '6.5pt' }}>
            {order.client.docType} {order.client.docNumber || '—'}
          </div>
        </div>
      </div>
      {showSeal && (
        <div style={{ width: compact ? '19mm' : '30mm', textAlign: 'center' }}>
          <SealPrint settings={settings} size={compact ? '18mm' : '26mm'} />
          <div style={{ fontSize: compact ? '5.2pt' : '6.8pt', color: '#444', marginTop: '0.6mm' }}>
            Sello del taller
          </div>
        </div>
      )}
    </div>
  )
}

export function BusinessHeaderThermal({
  settings,
  accent,
  compact,
}: {
  settings: Settings
  accent: string
  compact?: boolean
}) {
  return (
    <div style={{ textAlign: 'center' }}>
      {settings.branding.showLogoOnTicket && settings.branding.logoDataUrl && (
        <img
          src={settings.branding.logoDataUrl}
          alt={settings.business.name}
          style={{ height: compact ? '10mm' : '13mm', objectFit: 'contain', margin: '0 auto 1.2mm', display: 'block' }}
        />
      )}
      <div
        className="p-display"
        style={{ fontSize: compact ? '11.5pt' : '13.5pt', fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.02em' }}
      >
        {settings.business.name}
      </div>
      <div style={{ fontSize: compact ? '6.2pt' : '7pt', color: '#444', marginTop: '0.4mm' }}>
        {settings.business.tagline}
      </div>
      <div style={{ fontSize: compact ? '6.4pt' : '7.2pt', color: '#222', marginTop: '1mm' }}>
        RUC {settings.business.ruc}
      </div>
      <div style={{ fontSize: compact ? '6pt' : '6.8pt', color: '#555' }}>
        {settings.business.address} · {settings.business.city}
      </div>
      <div style={{ fontSize: compact ? '6pt' : '6.8pt', color: '#555' }}>
        Tel / WhatsApp: {settings.business.phone}
      </div>
      {settings.documents.showScheduleOnDocs && (
        <div style={{ fontSize: compact ? '5.4pt' : '6.2pt', color: '#666', marginTop: '0.6mm', lineHeight: 1.3 }}>
          {settings.business.schedule}
        </div>
      )}
      <div style={{ height: '1.1mm', background: accent, borderRadius: '1mm', margin: '2mm 0' }} />
    </div>
  )
}

export function ServiceBand({
  order,
  settings,
  compact,
}: {
  order: Order
  settings: Settings
  compact?: boolean
}) {
  const accent = accentFor(settings, order.type)
  const meta = SERVICE_META[order.type]
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2mm' }}>
      <div
        style={{
          background: accent,
          color: contrastText(accent),
          borderRadius: '1mm',
          padding: compact ? '0.5mm 1.5mm' : '0.8mm 2.2mm',
          fontSize: compact ? '6.4pt' : '7.4pt',
          fontWeight: 800,
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
        }}
      >
        {meta.fullLabel}
      </div>
      <div className="p-mono" style={{ fontSize: compact ? '6.4pt' : '7.4pt', color: '#333' }}>
        {formatDateTime(order.createdAt)}
      </div>
    </div>
  )
}

export function InfoRow({
  label,
  value,
  strong,
  mono,
  color,
}: {
  label: ReactNode
  value: ReactNode
  strong?: boolean
  mono?: boolean
  color?: string
}) {
  return (
    <div style={{ display: 'flex', gap: '2mm', justifyContent: 'space-between', alignItems: 'baseline', lineHeight: 1.4 }}>
      <span style={{ color: '#666', flexShrink: 0 }}>{label}</span>
      <span
        className={mono ? 'p-mono' : undefined}
        style={{ textAlign: 'right', fontWeight: strong ? 800 : 600, color: color || '#111', wordBreak: 'break-word' }}
      >
        {value}
      </span>
    </div>
  )
}

export function SheetLetter({
  children,
  accent,
  settings,
  title,
  subtitle,
  meta,
  service,
  badgeLabel,
  compactHeader,
}: {
  children: ReactNode
  accent: string
  settings: Settings
  title: string
  subtitle?: string
  meta?: ReactNode
  service?: Order['type']
  badgeLabel?: string
  compactHeader?: boolean
}) {
  return (
    <div
      className="svt-print-sheet"
      style={{
        width: '215.9mm',
        minHeight: '279.4mm',
        padding: '12mm 14mm 8mm',
        fontSize: '9pt',
        lineHeight: 1.45,
        color: '#111',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ height: '4mm', background: accent, borderRadius: '1mm', marginBottom: '5mm' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8mm' }}>
        <div style={{ display: 'flex', gap: '4mm', alignItems: 'center', minWidth: 0 }}>
          {settings.branding.showLogoOnTicket && settings.branding.logoDataUrl && (
            <img
              src={settings.branding.logoDataUrl}
              alt={settings.business.name}
              style={{ width: '20mm', height: '20mm', objectFit: 'contain' }}
            />
          )}
          <div>
            <div className="p-display" style={{ fontSize: '15pt', fontWeight: 800, lineHeight: 1.05, letterSpacing: '-0.02em' }}>
              {settings.business.name}
            </div>
            <div style={{ fontSize: '8pt', color: '#555', marginTop: '0.5mm' }}>{settings.business.tagline}</div>
            <div style={{ fontSize: '7.6pt', color: '#333', marginTop: '1.2mm' }}>
              RUC {settings.business.ruc} · {settings.business.phone}
            </div>
            <div style={{ fontSize: '7.6pt', color: '#333' }}>
              {settings.business.address}, {settings.business.city}
            </div>
            {settings.documents.showScheduleOnDocs && (
              <div style={{ fontSize: '6.8pt', color: '#666', marginTop: '0.4mm' }}>{settings.business.schedule}</div>
            )}
          </div>
        </div>
        <div
          style={{
            border: `0.4mm solid ${accent}`,
            borderRadius: '2mm',
            padding: '3mm 4mm',
            minWidth: '52mm',
            background: tintFor(accent, 0.94),
          }}
        >
          <div style={{ fontSize: '6.6pt', letterSpacing: '0.12em', textTransform: 'uppercase', color: accent, fontWeight: 800 }}>
            {badgeLabel || (service ? `${SERVICE_META[service].shortLabel} · ${SERVICE_META[service].fullLabel}` : 'Documento')}
          </div>
          <div className="p-mono" style={{ fontSize: '13pt', fontWeight: 800, color: accent, lineHeight: 1.2, marginTop: '1mm' }}>
            {meta ?? ''}
          </div>
        </div>
      </div>

      <div style={{ marginTop: '7mm' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '3mm' }}>
          <h1
            className="p-display"
            style={{ fontSize: '18pt', fontWeight: 800, letterSpacing: '-0.02em', margin: 0, lineHeight: 1.15 }}
          >
            {title}
          </h1>
        </div>
        {subtitle && <p style={{ margin: '1.5mm 0 0', color: '#555', fontSize: '8.4pt' }}>{subtitle}</p>}
        <div style={{ height: '0.5mm', background: accent, width: '28mm', marginTop: '2.5mm' }} />
      </div>

      <div style={{ marginTop: compactHeader ? '4mm' : '6mm', flex: 1 }}>{children}</div>

      <div
        style={{
          borderTop: '0.25mm solid #ddd',
          marginTop: '6mm',
          paddingTop: '1.5mm',
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '6.4pt',
          color: '#888',
        }}
      >
        <span>
          {settings.business.name} · RUC {settings.business.ruc}
        </span>
        <span>{formatDate(new Date())}</span>
      </div>
    </div>
  )
}

export function LetterSection({
  title,
  children,
  accent,
  breakInside = true,
}: {
  title: string
  children: ReactNode
  accent: string
  breakInside?: boolean
}) {
  return (
    <section style={{ marginTop: '4mm', breakInside: breakInside ? 'avoid' : 'auto', pageBreakInside: breakInside ? 'avoid' : 'auto' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '2mm',
          marginBottom: '1.6mm',
          fontSize: '8pt',
          fontWeight: 800,
          color: '#111',
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
        }}
      >
        <span style={{ width: '3mm', height: '3mm', background: accent, borderRadius: '0.6mm' }} />
        {title}
      </div>
      {children}
    </section>
  )
}

export function LetterBox({ children, accent }: { children: ReactNode; accent: string }) {
  return (
    <div
      style={{
        border: '0.25mm solid #d8d8d8',
        borderLeft: `1.2mm solid ${accent}`,
        borderRadius: '1.5mm',
        padding: '2.6mm 3.2mm',
        background: '#fafafa',
        fontSize: '8.2pt',
      }}
    >
      {children}
    </div>
  )
}

export function footerNote(settings: Settings): string {
  return settings.documents.ticketFooter || 'Gracias por confiar en nosotros.'
}

export function timeOf(iso: string): string {
  return formatTime(iso)
}


