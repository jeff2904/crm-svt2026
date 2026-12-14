import type { CashSession, Order, PrintFormat, Sale, Settings, Transaction } from '../../lib/types'
import type { CashSummary } from '../../lib/cash'
import { money, formatDate, formatDateOnly, formatDateTime, formatTime, dateKey } from '../../lib/utils'
import { CHECKLIST_ITEMS, SERVICE_META } from '../../lib/constants'
import { DEFAULT_PAYMENT_LABELS } from '../../lib/settings-defaults'
import { orderCharge, orderPaid, orderBalance, diagnosisPaid, partsPriceTotal, suggestedQuoteTotal, warrantyDaysFor } from '../../lib/order-math'
import { equipmentLabel, equipmentUrl } from '../../lib/links'
import { QRCodeSVG } from 'qrcode.react'
import {
  TrackingQr,
  PrintMark,
  DocSeparator,
  BusinessHeaderThermal,
  ServiceBand,
  InfoRow,
  SheetLetter,
  LetterSection,
  LetterBox,
  SealPrint,
  Signatures,
  accentFor,
  tintFor,
  footerNote,
} from './print-utils'

function methodLabel(settings: Settings, method: string): string {
  return settings.operation.paymentMethods.find((m) => m.id === method)?.label || DEFAULT_PAYMENT_LABELS[method] || method
}

function docNumber(order: Order): string {
  return order.client.docNumber ? `${order.client.docType} ${order.client.docNumber}` : order.client.docType
}

function ThermalSheet({ children, format }: { children: React.ReactNode; format: PrintFormat }) {
  const is58 = format === '58'
  return (
    <div
      className="svt-print-sheet"
      style={{
        width: is58 ? '58mm' : '80mm',
        padding: '3mm',
        boxSizing: 'border-box',
        fontSize: is58 ? '7.3pt' : '8.3pt',
        lineHeight: 1.38,
      }}
    >
      {children}
    </div>
  )
}

function SectionTitle({ children, accent }: { children: React.ReactNode; accent?: string }) {
  return (
    <div
      style={{
        fontSize: '6.5pt',
        fontWeight: 800,
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
        color: accent || '#555',
        margin: '2mm 0 1mm',
      }}
    >
      {children}
    </div>
  )
}

function ThermalTerms({ settings, showLegal = true }: { settings: Settings; showLegal?: boolean }) {
  return (
    <div style={{ marginTop: '2.5mm', fontSize: '5.9pt', lineHeight: 1.38, color: '#444', textAlign: 'justify' }}>
      <div style={{ fontWeight: 800, color: '#222', marginBottom: '0.6mm', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
        Términos y condiciones
      </div>
      {settings.documents.ticketTerms}
      {showLegal && settings.documents.legalNote && (
        <>
          <div style={{ height: '1mm' }} />
          {settings.documents.legalNote}
        </>
      )}
      <div style={{ marginTop: '1.4mm', fontSize: '5.6pt', color: '#555' }}>
        {settings.documents.signatureNote}
      </div>
    </div>
  )
}

// ==================================================================
// TICKET / CONSTANCIA DE INGRESO
// ==================================================================
export function TicketIngreso({
  order,
  settings,
  format,
}: {
  order: Order
  settings: Settings
  format: PrintFormat
}) {
  if (format === 'letter') return <TicketIngresoLetter order={order} settings={settings} />
  const is58 = format === '58'
  const accent = accentFor(settings, order.type)
  const tint = tintFor(accent, 0.92)
  return (
    <ThermalSheet format={format}>
      <BusinessHeaderThermal settings={settings} accent={accent} compact={is58} />
      <ServiceBand order={order} settings={settings} compact={is58} />

      <div style={{ textAlign: 'center', margin: '2.5mm 0 1mm' }}>
        <div style={{ fontSize: '6.4pt', letterSpacing: '0.14em', textTransform: 'uppercase', color: '#666' }}>
          Ticket de ingreso
        </div>
        <div className="p-mono" style={{ fontSize: is58 ? '13pt' : '16pt', fontWeight: 800, color: accent, lineHeight: 1.15 }}>
          {order.folio}
        </div>
        {order.reentry && (
          <div style={{ fontSize: '6pt', fontWeight: 700, color: accent, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Reingreso de equipo
          </div>
        )}
      </div>

      <DocSeparator color={accent} />
      <InfoRow label="Fecha" value={`${formatDate(order.createdAt)} · ${formatTime(order.createdAt)}`} />
      <InfoRow label="Cliente" value={order.client.name} strong />
      <InfoRow label="Documento" value={docNumber(order)} mono />
      <InfoRow label="Teléfono" value={order.client.phone || '—'} mono />
      <DocSeparator color={accent} />
      <SectionTitle accent={accent}>Equipo recibido</SectionTitle>
      <InfoRow label="Tipo" value={order.equipment.type || '—'} />
      <InfoRow label="Marca / modelo" value={`${order.equipment.brand || '—'} ${order.equipment.model || ''}`} />
      <InfoRow label="Serie" value={order.equipment.serial || '—'} mono />
      <InfoRow label="Código" value={order.equipmentCode} mono strong />
      <DocSeparator color={accent} />
      <SectionTitle accent={accent}>Falla reportada</SectionTitle>
      <div style={{ fontSize: is58 ? '7.6pt' : '8.4pt', lineHeight: 1.4, fontWeight: 500 }}>
        {order.issue || 'Sin detalle.'}
      </div>

      <SectionTitle accent={accent}>Checklist de recepción</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8mm 2mm' }}>
        {CHECKLIST_ITEMS.map((item) => (
          <div key={item.key} style={{ display: 'flex', alignItems: 'center', gap: '1mm', fontSize: is58 ? '6.3pt' : '7pt' }}>
            <PrintMark on={Boolean(order.checklist[item.key])} color={accent} size={2.6} />
            {item.label}
          </div>
        ))}
      </div>
      <div style={{ marginTop: '1.2mm', fontSize: is58 ? '6.3pt' : '7pt' }}>
        <span style={{ color: '#666' }}>Accesorios: </span>
        {order.accessories.length ? order.accessories.join(', ') : 'Ninguno'}
      </div>
      {order.observations && (
        <div style={{ marginTop: '1mm', fontSize: is58 ? '6.3pt' : '7pt', color: '#333' }}>
          <span style={{ color: '#666' }}>Observaciones: </span>
          {order.observations}
        </div>
      )}

      {order.type === 'EG' && order.warrantyInfo && (
        <>
          <DocSeparator color={accent} />
          <SectionTitle accent={accent}>Datos de garantía</SectionTitle>
          <InfoRow label="Tienda / proveedor" value={order.warrantyInfo.store || '—'} />
          <InfoRow label="Boleta / factura" value={order.warrantyInfo.invoiceNumber || '—'} mono />
          <InfoRow label="Fecha de compra" value={order.warrantyInfo.purchaseDate ? formatDateOnly(order.warrantyInfo.purchaseDate) : '—'} />
          <div style={{ marginTop: '1mm', fontSize: '6pt', color: '#555' }}>
            Servicio cubierto por garantía. Sin costo para el cliente (S/ 0.00).
          </div>
        </>
      )}

      {order.type === 'FG' && (
        <>
          <DocSeparator color={accent} />
          <div
            style={{
              background: tint,
              border: `0.3mm solid ${accent}`,
              borderRadius: '1.5mm',
              padding: '1.8mm 2.4mm',
              marginTop: '1mm',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: '6.4pt', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#333' }}>
                Diagnóstico / revisión
              </span>
              <span className="p-mono" style={{ fontSize: '10pt', fontWeight: 800, color: accent }}>
                {money(order.diagnosis.fee)}
              </span>
            </div>
            <div style={{ fontSize: '6.2pt', color: '#444', marginTop: '0.8mm', lineHeight: 1.35 }}>
              {order.diagnosis.chargedAtIntake
                ? `Cobrado al ingreso${order.diagnosis.paidAtIntake ? ` (${money(order.diagnosis.paidAtIntake)} · ${methodLabel(settings, order.diagnosis.paymentMethod)})` : ''}.`
                : 'Se cobra al momento del diagnóstico.'}{' '}
              Si acepta la reparación, este monto se aplica al total acordado. Si la rechaza o el equipo es irreparable, no es
              reembolsable.
            </div>
          </div>
        </>
      )}

      <div style={{ marginTop: '2mm' }}>
        <InfoRow label="Costo del servicio" value={order.type === 'EG' ? money(0) : 'Según cotización'} strong />
      </div>

      {settings.documents.showQrOnTicket && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '2mm' }}>
          <TrackingQr order={order} accent={accent} size={is58 ? 64 : 82} compact />
        </div>
      )}

      <Signatures order={order} settings={settings} accent={accent} compact />

      <ThermalTerms settings={settings} />

      <div style={{ textAlign: 'center', marginTop: '2.5mm', paddingTop: '1.6mm', borderTop: `0.3mm dashed ${accent}` }}>
        <div style={{ fontSize: '6.4pt', fontWeight: 700, color: '#333' }}>{footerNote(settings)}</div>
        <div style={{ fontSize: '5.6pt', color: '#666', marginTop: '0.6mm' }}>
          {settings.business.phone} · {settings.business.city}
        </div>
        <div className="p-mono" style={{ fontSize: '5.6pt', color: '#999', marginTop: '0.6mm' }}>
          {order.folio} · {order.equipmentCode}
        </div>
      </div>
    </ThermalSheet>
  )
}

function TicketIngresoLetter({ order, settings }: { order: Order; settings: Settings }) {
  const accent = accentFor(settings, order.type)
  return (
    <SheetLetter
      settings={settings}
      accent={accent}
      service={order.type}
      meta={order.folio}
      title="Constancia de recepción de equipo"
      subtitle={`${SERVICE_META[order.type].fullLabel} · Emitida el ${formatDateTime(order.createdAt)}`}
    >
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4mm' }}>
        <LetterBox accent={accent}>
          <div style={{ fontWeight: 800, fontSize: '7pt', textTransform: 'uppercase', letterSpacing: '0.06em', color: accent, marginBottom: '1.4mm' }}>
            Cliente
          </div>
          <div style={{ fontSize: '10pt', fontWeight: 800, marginBottom: '1mm' }}>{order.client.name}</div>
          <InfoRow label={order.client.docType} value={order.client.docNumber || '—'} mono />
          <InfoRow label="Teléfono" value={order.client.phone || '—'} mono />
          <InfoRow label="Ciudad" value={order.client.city || '—'} />
          {order.client.address && <InfoRow label="Dirección" value={order.client.address} />}
        </LetterBox>
        <LetterBox accent={accent}>
          <div style={{ fontWeight: 800, fontSize: '7pt', textTransform: 'uppercase', letterSpacing: '0.06em', color: accent, marginBottom: '1.4mm' }}>
            Equipo recibido
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '2mm' }}>
            <div style={{ fontSize: '10pt', fontWeight: 800 }}>
              {order.equipment.brand} {order.equipment.model}
            </div>
            <span className="p-mono" style={{ fontSize: '9pt', fontWeight: 800, color: accent }}>
              {order.equipmentCode}
            </span>
          </div>
          <InfoRow label="Tipo" value={order.equipment.type || '—'} />
          <InfoRow label="N.° de serie" value={order.equipment.serial || '—'} mono />
          <InfoRow label="Reingreso" value={order.reentry ? 'Sí' : 'No'} />
          <InfoRow label="Accesorios" value={order.accessories.length ? order.accessories.join(', ') : 'Ninguno'} />
        </LetterBox>
      </div>

      <LetterSection title="Falla reportada y condición del equipo" accent={accent}>
        <div style={{ border: '0.25mm solid #ddd', borderRadius: '1.5mm', padding: '3mm', minHeight: '16mm', fontSize: '8.6pt' }}>
          {order.issue || 'Sin detalle.'}
          {order.observations && (
            <div style={{ marginTop: '2mm', color: '#444' }}>
              <strong>Observaciones:</strong> {order.observations}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2mm 6mm', marginTop: '2.5mm', fontSize: '8.2pt' }}>
          {CHECKLIST_ITEMS.map((item) => (
            <span key={item.key} style={{ display: 'inline-flex', alignItems: 'center', gap: '1.2mm' }}>
              <PrintMark on={Boolean(order.checklist[item.key])} color={accent} size={3.2} />
              {item.label}
            </span>
          ))}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '1.2mm' }}>
            <PrintMark on={order.checklist.photoIncluded || order.photos.length > 0} color={accent} size={3.2} />
            Foto / evidencia
          </span>
        </div>
      </LetterSection>

      {order.type === 'EG' ? (
        <LetterSection title="Datos de compra y garantía" accent={accent}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4mm', fontSize: '8.4pt' }}>
            <div>
              <div style={{ color: '#666', fontSize: '7pt' }}>Tienda / proveedor</div>
              <div style={{ fontWeight: 700 }}>{order.warrantyInfo?.store || '—'}</div>
            </div>
            <div>
              <div style={{ color: '#666', fontSize: '7pt' }}>Boleta / factura</div>
              <div className="p-mono" style={{ fontWeight: 700 }}>{order.warrantyInfo?.invoiceNumber || '—'}</div>
            </div>
            <div>
              <div style={{ color: '#666', fontSize: '7pt' }}>Fecha de compra</div>
              <div style={{ fontWeight: 700 }}>
                {order.warrantyInfo?.purchaseDate ? formatDateOnly(order.warrantyInfo.purchaseDate) : '—'}
              </div>
            </div>
          </div>
          <div
            style={{
              marginTop: '3mm',
              background: tintFor(accent, 0.93),
              borderLeft: `1.2mm solid ${accent}`,
              padding: '2.2mm 3mm',
              fontSize: '8pt',
              fontWeight: 600,
            }}
          >
            Servicio en garantía · Costo para el cliente: S/ 0.00
          </div>
        </LetterSection>
      ) : (
        <LetterSection title="Diagnóstico y cobro" accent={accent}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: '4mm' }}>
            <div style={{ border: '0.25mm solid #ddd', borderRadius: '1.5mm', padding: '3mm', fontSize: '8.2pt' }}>
              <InfoRow label="Tarifa de revisión / diagnóstico" value={money(order.diagnosis.fee)} strong />
              <InfoRow label="Cobrado al ingreso" value={order.diagnosis.chargedAtIntake ? 'Sí' : 'No'} />
              {order.diagnosis.chargedAtIntake && (
                <InfoRow
                  label="Monto abonado"
                  value={`${money(order.diagnosis.paidAtIntake)} · ${methodLabel(settings, order.diagnosis.paymentMethod)}`}
                />
              )}
            </div>
            <div
              style={{
                background: tintFor(accent, 0.93),
                borderLeft: `1.2mm solid ${accent}`,
                padding: '2.6mm 3mm',
                fontSize: '7.6pt',
                lineHeight: 1.45,
              }}
            >
              Si el cliente <strong>acepta la reparación</strong>, el monto del diagnóstico se descuenta del total acordado. Si{' '}
              <strong>rechaza la reparación</strong> o el equipo es declarado <strong>irreparable</strong>, el diagnóstico no es
              reembolsable y queda registrado como ingreso por revisión.
            </div>
          </div>
        </LetterSection>
      )}

      <LetterSection title="Condiciones del servicio" accent={accent}>
        <div style={{ fontSize: '7.4pt', color: '#333', textAlign: 'justify', lineHeight: 1.5 }}>{settings.documents.ticketTerms}</div>
        {settings.documents.legalNote && (
          <div style={{ fontSize: '7.2pt', color: '#555', textAlign: 'justify', lineHeight: 1.5, marginTop: '2mm' }}>
            {settings.documents.legalNote}
          </div>
        )}
        <div style={{ fontSize: '7pt', color: '#555', marginTop: '2mm' }}>{settings.documents.signatureNote}</div>
      </LetterSection>

      <div style={{ display: 'flex', gap: '6mm', marginTop: '5mm', alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <Signatures order={order} settings={settings} accent={accent} label="Firma del cliente" />
        </div>
        {settings.documents.showQrOnTicket && (
          <div style={{ width: '50mm' }}>
            <TrackingQr order={order} accent={accent} size={96} />
          </div>
        )}
      </div>
    </SheetLetter>
  )
}

// ==================================================================
// ACTA DE ENTREGA
// ==================================================================
export function ActaEntrega({
  order,
  settings,
  format,
}: {
  order: Order
  settings: Settings
  format: PrintFormat
}) {
  if (format === 'letter') return <ActaEntregaLetter order={order} settings={settings} />
  const is58 = format === '58'
  const accent = accentFor(settings, order.type)
  const charge = orderCharge(order)
  const paid = orderPaid(order)
  const balance = orderBalance(order)
  return (
    <ThermalSheet format={format}>
      <BusinessHeaderThermal settings={settings} accent={accent} compact={is58} />
      <ServiceBand order={order} settings={settings} compact={is58} />
      <div style={{ textAlign: 'center', margin: '2.5mm 0 1mm' }}>
        <div style={{ fontSize: '6.4pt', letterSpacing: '0.14em', textTransform: 'uppercase', color: '#666' }}>
          Acta de entrega
        </div>
        <div className="p-mono" style={{ fontSize: is58 ? '13pt' : '16pt', fontWeight: 800, color: accent }}>
          {order.folio}
        </div>
        <div style={{ fontSize: '6.2pt', color: '#555' }}>{formatDateTime(order.deliveredAt || order.closedAt || order.updatedAt)}</div>
      </div>
      <DocSeparator color={accent} />
      <InfoRow label="Recibido por" value={order.deliveredTo || order.client.name} strong />
      <InfoRow label="Documento" value={docNumber(order)} mono />
      <InfoRow label="Teléfono" value={order.client.phone || '—'} mono />
      <DocSeparator color={accent} />
      <SectionTitle accent={accent}>Equipo entregado</SectionTitle>
      <InfoRow label="Equipo" value={equipmentLabel(order)} />
      <InfoRow label="Serie" value={order.equipment.serial || '—'} mono />
      <InfoRow label="Código" value={order.equipmentCode} mono />
      <DocSeparator color={accent} />
      <SectionTitle accent={accent}>Trabajo realizado</SectionTitle>
      {order.workPerformed?.trim() ? (
        <div style={{ fontSize: is58 ? '7pt' : '7.8pt', lineHeight: 1.4, marginBottom: '1.2mm' }}>
          {order.workPerformed}
        </div>
      ) : null}
      {order.repairTechnician?.trim() ? (
        <div style={{ fontSize: '6.2pt', color: '#555', marginBottom: '1.2mm' }}>
          Técnico responsable: {order.repairTechnician}
        </div>
      ) : null}
      {order.quote.items.length === 0 && (
        <div style={{ fontSize: '7.4pt' }}>
          {order.type === 'EG' ? 'Servicio técnico cubierto por garantía.' : order.diagnosis.decision === 'accepted' ? 'Reparación / servicio técnico según diagnóstico.' : 'Diagnóstico y evaluación técnica.'}
        </div>
      )}
      {order.quote.items.map((item) => (
        <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '2mm', fontSize: is58 ? '6.8pt' : '7.5pt' }}>
          <span style={{ color: '#333' }}>
            {item.qty} × {item.name}
          </span>
          <span className="p-mono" style={{ fontWeight: 600 }}>
            {money(item.qty * item.unitPrice)}
          </span>
        </div>
      ))}
      {order.quote.labor > 0 && <InfoRow label="Mano de obra" value={money(order.quote.labor)} />}
      {order.quote.discount > 0 && <InfoRow label="Descuento" value={`− ${money(order.quote.discount)}`} />}
      <DocSeparator color={accent} />
      <SectionTitle accent={accent}>Cierre económico</SectionTitle>
      <InfoRow label="Total del servicio" value={money(charge)} strong />
      {order.type === 'FG' && diagnosisPaid(order) > 0 && (
        <InfoRow label="Diagnóstico abonado (aplicado)" value={money(diagnosisPaid(order))} />
      )}
      <InfoRow label="Total pagado" value={money(paid)} />
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: '1.2mm',
          padding: '1.4mm 2mm',
          background: tintFor(accent, 0.9),
          borderRadius: '1.2mm',
          fontSize: is58 ? '8pt' : '9pt',
          fontWeight: 800,
        }}
      >
        <span>Saldo</span>
        <span className="p-mono">{money(Math.max(0, balance))}</span>
      </div>
      {order.liquidation && order.type === 'EG' && (
        <div style={{ fontSize: '6.2pt', color: '#555', marginTop: '1mm' }}>
          Liquidación a proveedor: {money(order.liquidation.amount)} · {order.liquidation.provider || '—'}
        </div>
      )}
      {order.warrantyUntil && (
        <div style={{ marginTop: '1.5mm', fontSize: '7pt' }}>
          <strong>Garantía vigente hasta:</strong> {formatDate(order.warrantyUntil)}
        </div>
      )}
      <div style={{ fontSize: '5.9pt', color: '#444', marginTop: '1.5mm', textAlign: 'justify', lineHeight: 1.4 }}>
        {settings.documents.deliveryTerms}
      </div>
      {order.type === 'FG' && order.diagnosis.decision === 'accepted' && (
        <div style={{ fontSize: '5.9pt', color: '#555', marginTop: '1.2mm', lineHeight: 1.4 }}>
          {settings.documents.warrantyTerms}
        </div>
      )}
      <Signatures
        order={{ ...order, clientSignatureUrl: order.deliverySignatureUrl || order.clientSignatureUrl }}
        settings={settings}
        accent={accent}
        compact
        label="Firma de conformidad"
      />
      <div style={{ textAlign: 'center', marginTop: '2mm', paddingTop: '1.4mm', borderTop: `0.3mm dashed ${accent}`, fontSize: '5.8pt', color: '#666' }}>
        {footerNote(settings)}
        <div className="p-mono" style={{ marginTop: '0.5mm' }}>
          {order.folio} · {order.equipmentCode}
        </div>
      </div>
    </ThermalSheet>
  )
}

function ActaEntregaLetter({ order, settings }: { order: Order; settings: Settings }) {
  const accent = accentFor(settings, order.type)
  const charge = orderCharge(order)
  const paid = orderPaid(order)
  const balance = orderBalance(order)
  const itemsSubtotal = partsPriceTotal(order.quote.items)
  const suggested = suggestedQuoteTotal(order.quote)
  return (
    <SheetLetter
      settings={settings}
      accent={accent}
      service={order.type}
      meta={order.folio}
      title="Acta de entrega de equipo"
      subtitle={`Entregado el ${formatDateTime(order.deliveredAt || order.closedAt || order.updatedAt)} · ${SERVICE_META[order.type].fullLabel}`}
    >
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4mm' }}>
        <LetterBox accent={accent}>
          <div style={{ fontWeight: 800, fontSize: '7pt', textTransform: 'uppercase', letterSpacing: '0.06em', color: accent, marginBottom: '1.2mm' }}>
            Cliente
          </div>
          <div style={{ fontSize: '10pt', fontWeight: 800 }}>{order.deliveredTo || order.client.name}</div>
          <InfoRow label={order.client.docType} value={order.client.docNumber || '—'} mono />
          <InfoRow label="Teléfono" value={order.client.phone || '—'} mono />
          <InfoRow label="Ciudad" value={order.client.city || '—'} />
        </LetterBox>
        <LetterBox accent={accent}>
          <div style={{ fontWeight: 800, fontSize: '7pt', textTransform: 'uppercase', letterSpacing: '0.06em', color: accent, marginBottom: '1.2mm' }}>
            Equipo
          </div>
          <div style={{ fontSize: '10pt', fontWeight: 800 }}>
            {order.equipment.brand} {order.equipment.model}
          </div>
          <InfoRow label="Tipo" value={order.equipment.type || '—'} />
          <InfoRow label="Serie" value={order.equipment.serial || '—'} mono />
          <InfoRow label="Código de activo" value={order.equipmentCode} mono />
        </LetterBox>
      </div>

      <LetterSection title="Detalle del trabajo y repuestos" accent={accent}>
        {(order.workPerformed?.trim() || order.repairTechnician?.trim()) && (
          <div
            style={{
              border: '0.25mm solid #ddd',
              borderLeft: `1.2mm solid ${accent}`,
              borderRadius: '1.5mm',
              padding: '2.6mm 3.2mm',
              background: '#fafafa',
              fontSize: '8.2pt',
              marginBottom: '2.5mm',
            }}
          >
            {order.workPerformed?.trim() && <div>{order.workPerformed}</div>}
            {order.repairTechnician?.trim() && (
              <div style={{ fontSize: '7pt', color: '#666', marginTop: '1mm' }}>
                Técnico responsable: {order.repairTechnician}
              </div>
            )}
          </div>
        )}
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '8.2pt' }}>
          <thead>
            <tr style={{ background: tintFor(accent, 0.92) }}>
              <th style={{ textAlign: 'left', padding: '1.8mm 2.4mm', fontWeight: 800, fontSize: '7pt', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Descripción
              </th>
              <th style={{ textAlign: 'center', padding: '1.8mm 2mm', width: '14mm', fontWeight: 800, fontSize: '7pt' }}>Cant.</th>
              <th style={{ textAlign: 'right', padding: '1.8mm 2.4mm', width: '26mm', fontWeight: 800, fontSize: '7pt' }}>P. unit.</th>
              <th style={{ textAlign: 'right', padding: '1.8mm 2.4mm', width: '26mm', fontWeight: 800, fontSize: '7pt' }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {order.quote.items.length === 0 && (
              <tr>
                <td colSpan={4} style={{ padding: '2.4mm', borderBottom: '0.2mm solid #eee' }}>
                  {order.type === 'EG' ? 'Servicio técnico cubierto por garantía.' : order.diagnosis.decision === 'accepted' ? 'Reparación / servicio técnico según diagnóstico.' : 'Diagnóstico y evaluación técnica.'}
                </td>
              </tr>
            )}
            {order.quote.items.map((item) => (
              <tr key={item.id}>
                <td style={{ padding: '2mm 2.4mm', borderBottom: '0.2mm solid #eee' }}>{item.name}</td>
                <td style={{ padding: '2mm', textAlign: 'center', borderBottom: '0.2mm solid #eee' }} className="p-mono">
                  {item.qty}
                </td>
                <td style={{ padding: '2mm 2.4mm', textAlign: 'right', borderBottom: '0.2mm solid #eee' }} className="p-mono">
                  {money(item.unitPrice)}
                </td>
                <td style={{ padding: '2mm 2.4mm', textAlign: 'right', borderBottom: '0.2mm solid #eee' }} className="p-mono">
                  {money(item.qty * item.unitPrice)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {order.quote.labor > 0 && (
              <tr>
                <td colSpan={3} style={{ padding: '1.6mm 2.4mm', textAlign: 'right', color: '#555' }}>
                  Mano de obra
                </td>
                <td style={{ padding: '1.6mm 2.4mm', textAlign: 'right' }} className="p-mono">
                  {money(order.quote.labor)}
                </td>
              </tr>
            )}
            {order.quote.discount > 0 && (
              <tr>
                <td colSpan={3} style={{ padding: '1.6mm 2.4mm', textAlign: 'right', color: '#555' }}>
                  Descuento
                </td>
                <td style={{ padding: '1.6mm 2.4mm', textAlign: 'right' }} className="p-mono">
                  − {money(order.quote.discount)}
                </td>
              </tr>
            )}
            {itemsSubtotal > 0 && suggested !== charge && (
              <tr>
                <td colSpan={3} style={{ padding: '1.6mm 2.4mm', textAlign: 'right', color: '#777', fontSize: '7pt' }}>
                  Subtotal de repuestos
                </td>
                <td style={{ padding: '1.6mm 2.4mm', textAlign: 'right', color: '#777' }} className="p-mono">
                  {money(itemsSubtotal)}
                </td>
              </tr>
            )}
          </tfoot>
        </table>
      </LetterSection>

      <LetterSection title="Cierre económico" accent={accent}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4mm' }}>
          <div style={{ border: '0.25mm solid #ddd', borderRadius: '1.5mm', padding: '3mm', fontSize: '8.3pt' }}>
            <InfoRow label="Total del servicio" value={money(charge)} strong />
            {order.type === 'FG' && diagnosisPaid(order) > 0 && (
              <InfoRow label="Diagnóstico abonado, aplicado al total" value={money(diagnosisPaid(order))} />
            )}
            <InfoRow label="Total pagado" value={money(paid)} />
            <div style={{ borderTop: '0.25mm solid #ccc', marginTop: '1.6mm', paddingTop: '1.6mm' }}>
              <InfoRow label="Saldo pendiente" value={money(Math.max(0, balance))} strong color={balance > 0 ? '#b91c1c' : accent} />
            </div>
          </div>
          <div
            style={{
              background: tintFor(accent, 0.93),
              borderLeft: `1.2mm solid ${accent}`,
              padding: '3mm',
              fontSize: '7.8pt',
              lineHeight: 1.5,
            }}
          >
            <div style={{ fontWeight: 800, color: accent, textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: '7pt' }}>
              Condición de entrega
            </div>
            <div style={{ marginTop: '1mm' }}>
              {order.diagnosis.decision === 'accepted' ? 'Equipo reparado y verificado.' : 'Equipo entregado conforme al diagnóstico.'}
            </div>
            {order.warrantyUntil ? (
              <div style={{ marginTop: '1.5mm' }}>
                <strong>Garantía vigente hasta:</strong> {formatDate(order.warrantyUntil)} ({warrantyDaysFor(order, settings)} días)
              </div>
            ) : (
              <div style={{ marginTop: '1.5mm' }}>Servicio sin garantía de taller (ver condiciones del servicio).</div>
            )}
            {order.deliveryObservations && (
              <div style={{ marginTop: '1.5mm' }}>
                <strong>Observaciones:</strong> {order.deliveryObservations}
              </div>
            )}
          </div>
        </div>
      </LetterSection>

      <LetterSection title="Condiciones y vigencia de garantía" accent={accent}>
        <div style={{ fontSize: '7.4pt', color: '#333', textAlign: 'justify', lineHeight: 1.5 }}>
          {settings.documents.deliveryTerms}
          {order.type === 'FG' && order.diagnosis.decision === 'accepted' && (
            <>
              <br />
              <br />
              {settings.documents.warrantyTerms}
            </>
          )}
        </div>
        {settings.documents.legalNote && (
          <div style={{ fontSize: '7.1pt', color: '#555', textAlign: 'justify', lineHeight: 1.5, marginTop: '2mm' }}>
            {settings.documents.legalNote}
          </div>
        )}
      </LetterSection>

      <div style={{ marginTop: '5mm' }}>
        <Signatures
          order={{ ...order, clientSignatureUrl: order.deliverySignatureUrl || order.clientSignatureUrl }}
          settings={settings}
          accent={accent}
          label="Firma de conformidad del cliente"
        />
      </div>
    </SheetLetter>
  )
}

// ==================================================================
// ETIQUETA DE ACTIVO (QR 2)
// ==================================================================
export function EtiquetaEquipo({ order, settings }: { order: Order; settings: Settings }) {
  const accent = accentFor(settings, order.type)
  const label = (
    <div
      style={{
        border: `0.5mm solid #111`,
        borderRadius: '2.5mm',
        padding: '3mm',
        display: 'flex',
        gap: '3mm',
        alignItems: 'center',
        height: '46mm',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ flexShrink: 0, border: `0.4mm solid ${accent}`, borderRadius: '2mm', padding: '1mm', background: '#fff' }}>
        <QrCodeLocal value={order.equipmentCode} size={94} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: '6pt', color: '#555', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
          {settings.business.name}
        </div>
        <div className="p-mono" style={{ fontSize: '13pt', fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.02em' }}>
          {order.equipmentCode}
        </div>
        <div style={{ fontSize: '7.5pt', fontWeight: 700, marginTop: '1mm' }}>
          {order.equipment.type} {order.equipment.brand}
        </div>
        <div style={{ fontSize: '7pt', color: '#333' }}>{order.equipment.model}</div>
        {order.equipment.serial && (
          <div style={{ fontSize: '6pt', color: '#555' }} className="p-mono">
            S/N {order.equipment.serial}
          </div>
        )}
        <div style={{ fontSize: '5.6pt', color: '#666', marginTop: '1mm', lineHeight: 1.3 }}>
          Escanee para ver el historial del equipo.
          <br />
          Si lo encuentra, llame al {settings.business.phone}.
        </div>
      </div>
    </div>
  )
  return (
    <div className="svt-print-sheet" style={{ width: '80mm', padding: '3mm', boxSizing: 'border-box' }}>
      {label}
      <div style={{ textAlign: 'center', fontSize: '5.4pt', color: '#888', margin: '2mm 0', letterSpacing: '0.08em' }}>
        - - - - - - - - - - - - - - - - - - - - - - - - - - -
      </div>
      {label}
      <div style={{ textAlign: 'center', fontSize: '5.4pt', color: '#888', marginTop: '2mm' }}>
        Pegue una etiqueta en el equipo y conserve la otra para el expediente.
      </div>
    </div>
  )
}

function QrCodeLocal({ value, size }: { value: string; size: number }) {
  return <QRCodeSVG value={equipmentUrl(value)} size={size} level="M" marginSize={0} fgColor="#0b1220" bgColor="#ffffff" />
}

// ==================================================================
// RECIBO DE VENTA
// ==================================================================
export function ReciboVenta({
  sale,
  settings,
  format,
}: {
  sale: Sale
  settings: Settings
  format: PrintFormat
}) {
  if (format === 'letter') {
    return (
      <SheetLetter
        settings={settings}
        accent={settings.branding.brandColor}
        service="FG"
        meta={sale.folio}
        title="Recibo de venta"
        subtitle={`Emitido el ${formatDateTime(sale.date)} · ${methodLabel(settings, sale.paymentMethod)}`}
      >
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4mm' }}>
          <LetterBox accent={settings.branding.brandColor}>
            <div style={{ fontSize: '7pt', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#666' }}>
              Cliente
            </div>
            <div style={{ fontSize: '10pt', fontWeight: 800, marginTop: '1mm' }}>{sale.clientName || 'Cliente varios'}</div>
            <InfoRow label="Comprobante" value={sale.folio} mono />
            <InfoRow label="Medio de pago" value={methodLabel(settings, sale.paymentMethod)} />
          </LetterBox>
          <LetterBox accent={settings.branding.brandColor}>
            <div style={{ fontSize: '7pt', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#666' }}>
              Resumen
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: '2mm' }}>
              <span style={{ fontSize: '8pt' }}>Total</span>
              <span className="p-mono" style={{ fontSize: '16pt', fontWeight: 800 }}>{money(sale.total)}</span>
            </div>
            <div style={{ fontSize: '7pt', color: '#555' }}>{sale.items.length} ítem(s)</div>
          </LetterBox>
        </div>
        <LetterSection title="Detalle de la venta" accent={settings.branding.brandColor}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '8.3pt' }}>
            <thead>
              <tr style={{ background: '#f1f2f7' }}>
                <th style={{ textAlign: 'left', padding: '2mm', fontWeight: 800, fontSize: '7pt' }}>Descripción</th>
                <th style={{ textAlign: 'center', padding: '2mm', width: '14mm', fontWeight: 800, fontSize: '7pt' }}>Cant.</th>
                <th style={{ textAlign: 'right', padding: '2mm', width: '26mm', fontWeight: 800, fontSize: '7pt' }}>P. unit.</th>
                <th style={{ textAlign: 'right', padding: '2mm', width: '26mm', fontWeight: 800, fontSize: '7pt' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item) => (
                <tr key={item.id}>
                  <td style={{ padding: '2.2mm 2mm', borderBottom: '0.2mm solid #eee' }}>{item.name}</td>
                  <td style={{ padding: '2.2mm', textAlign: 'center', borderBottom: '0.2mm solid #eee' }} className="p-mono">{item.qty}</td>
                  <td style={{ padding: '2.2mm', textAlign: 'right', borderBottom: '0.2mm solid #eee' }} className="p-mono">{money(item.unitPrice)}</td>
                  <td style={{ padding: '2.2mm', textAlign: 'right', borderBottom: '0.2mm solid #eee' }} className="p-mono">{money(item.qty * item.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </LetterSection>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '3mm' }}>
          <div style={{ minWidth: '70mm', borderTop: '0.4mm solid #111', paddingTop: '2mm' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '8pt' }}>
              <span>Subtotal</span>
              <span className="p-mono">{money(sale.total)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12pt', fontWeight: 800, marginTop: '1.5mm' }}>
              <span>TOTAL</span>
              <span className="p-mono">{money(sale.total)}</span>
            </div>
          </div>
        </div>
        {sale.note && <div style={{ marginTop: '3mm', fontSize: '8pt', color: '#444' }}>Nota: {sale.note}</div>}
        <div style={{ marginTop: '5mm', fontSize: '7.4pt', color: '#555' }}>{settings.documents.ticketFooter}</div>
        <div style={{ marginTop: '8mm', display: 'flex', justifyContent: 'flex-end' }}>
          <div style={{ textAlign: 'center', fontSize: '7pt', color: '#555' }}>
            <SealPrint settings={settings} size="22mm" />
            <div style={{ marginTop: '1mm' }}>Sello del taller</div>
          </div>
        </div>
      </SheetLetter>
    )
  }
  const is58 = format === '58'
  return (
    <ThermalSheet format={format}>
      <BusinessHeaderThermal settings={settings} accent={settings.branding.brandColor} compact={is58} />
      <div style={{ textAlign: 'center', margin: '1.5mm 0' }}>
        <div style={{ fontSize: '6.4pt', letterSpacing: '0.14em', textTransform: 'uppercase', color: '#666' }}>Recibo de venta</div>
        <div className="p-mono" style={{ fontSize: is58 ? '13pt' : '16pt', fontWeight: 800, color: settings.branding.brandColor }}>
          {sale.folio}
        </div>
        <div style={{ fontSize: '6.2pt', color: '#555' }}>{formatDateTime(sale.date)}</div>
      </div>
      <DocSeparator color={settings.branding.brandColor} />
      <InfoRow label="Cliente" value={sale.clientName || 'Cliente varios'} />
      <InfoRow label="Pago" value={methodLabel(settings, sale.paymentMethod)} />
      <DocSeparator color={settings.branding.brandColor} />
      {sale.items.map((item) => (
        <div key={item.id} style={{ marginBottom: '1mm' }}>
          <div style={{ fontSize: is58 ? '7pt' : '7.8pt', fontWeight: 600 }}>
            {item.qty} × {item.name}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '6.4pt', color: '#666' }}>
            <span className="p-mono">{money(item.unitPrice)} c/u</span>
            <span className="p-mono" style={{ color: '#111', fontWeight: 700 }}>{money(item.qty * item.unitPrice)}</span>
          </div>
        </div>
      ))}
      <DocSeparator color={settings.branding.brandColor} />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: is58 ? '11pt' : '13pt', fontWeight: 800 }}>
        <span>TOTAL</span>
        <span className="p-mono">{money(sale.total)}</span>
      </div>
      {sale.note && <div style={{ fontSize: '6.2pt', color: '#555', marginTop: '1.2mm' }}>Nota: {sale.note}</div>}
      <div style={{ textAlign: 'center', marginTop: '2.2mm', fontSize: '5.8pt', color: '#555', lineHeight: 1.35 }}>
        {settings.documents.ticketFooter}
      </div>
      <div style={{ textAlign: 'center', marginTop: '1.4mm' }}>
        <SealPrint settings={settings} size="16mm" />
      </div>
      <div style={{ textAlign: 'center', fontSize: '5.4pt', color: '#999', marginTop: '1mm' }}>
        {settings.business.phone} · {settings.business.city}
      </div>
    </ThermalSheet>
  )
}

// ==================================================================
// CIERRE DE CAJA
// ==================================================================
export function CierreCajaDoc({
  summary,
  settings,
  transactions,
  format,
  session,
}: {
  summary: CashSummary
  settings: Settings
  transactions: Transaction[]
  format: PrintFormat
  session?: CashSession
}) {
  const accent = settings.branding.brandColor
  const rows = summary.byMethod.filter((m) => m.income || m.expense)
  const expenses = transactions.filter((t) => !t.deleted && t.kind === 'gasto' && dateKey(t.date) === summary.date)
  const incomes = transactions.filter((t) => !t.deleted && t.kind === 'ingreso' && dateKey(t.date) === summary.date)

  if (format === 'letter') {
    return (
      <SheetLetter
        settings={settings}
        accent={accent}
        badgeLabel="Cierre de caja"
        meta={formatDateOnly(summary.date)}
        title="Cierre de caja diario"
        subtitle={`Movimientos del ${formatDateOnly(summary.date)} · ${summary.transactionCount} operación(es)`}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '3mm' }}>
          {[
            ['Fondo inicial', money(summary.openingCash)],
            ['Ingresos', money(summary.income)],
            ['Gastos', money(summary.expense)],
            ['Neto del día', money(summary.net)],
          ].map(([label, value]) => (
            <div key={label} style={{ border: '0.25mm solid #ddd', borderRadius: '1.5mm', padding: '2.6mm', background: '#fafafa' }}>
              <div style={{ fontSize: '6.8pt', color: '#666', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</div>
              <div className="p-mono" style={{ fontSize: '12pt', fontWeight: 800, marginTop: '1mm' }}>{value}</div>
            </div>
          ))}
        </div>
        <LetterSection title="Resumen por medio de pago" accent={accent}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '8.4pt' }}>
            <thead>
              <tr style={{ background: tintFor(accent, 0.92) }}>
                <th style={{ textAlign: 'left', padding: '2mm', fontSize: '7pt', textTransform: 'uppercase' }}>Medio</th>
                <th style={{ textAlign: 'right', padding: '2mm', fontSize: '7pt', textTransform: 'uppercase' }}>Ingresos</th>
                <th style={{ textAlign: 'right', padding: '2mm', fontSize: '7pt', textTransform: 'uppercase' }}>Gastos</th>
                <th style={{ textAlign: 'right', padding: '2mm', fontSize: '7pt', textTransform: 'uppercase' }}>Neto</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.method}>
                  <td style={{ padding: '1.8mm 2mm', borderBottom: '0.2mm solid #eee' }}>{methodLabel(settings, row.method)}</td>
                  <td style={{ padding: '1.8mm 2mm', textAlign: 'right', borderBottom: '0.2mm solid #eee' }} className="p-mono">{money(row.income)}</td>
                  <td style={{ padding: '1.8mm 2mm', textAlign: 'right', borderBottom: '0.2mm solid #eee' }} className="p-mono">{money(row.expense)}</td>
                  <td style={{ padding: '1.8mm 2mm', textAlign: 'right', borderBottom: '0.2mm solid #eee' }} className="p-mono">{money(row.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </LetterSection>
        <LetterSection title="Efectivo y arqueo" accent={accent}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4mm' }}>
            <div style={{ border: '0.25mm solid #ddd', borderRadius: '1.5mm', padding: '3mm', fontSize: '8.4pt' }}>
              <InfoRow label="Fondo inicial" value={money(summary.openingCash)} />
              <InfoRow label="Ingresos en efectivo" value={money(summary.cashIncome)} />
              <InfoRow label="Gastos en efectivo" value={money(summary.cashExpense)} />
              <div style={{ borderTop: '0.25mm solid #ccc', marginTop: '1.5mm', paddingTop: '1.5mm' }}>
                <InfoRow label="Efectivo esperado" value={money(summary.expectedCash)} strong />
              </div>
            </div>
            <div style={{ border: '0.25mm solid #ddd', borderRadius: '1.5mm', padding: '3mm', fontSize: '8.4pt' }}>
              <InfoRow label="Efectivo contado" value={summary.countedCash == null ? 'Pendiente' : money(summary.countedCash)} />
              <InfoRow
                label="Diferencia"
                value={summary.difference == null ? '—' : money(summary.difference)}
                strong
                color={summary.difference && summary.difference < 0 ? '#b91c1c' : accent}
              />
              <InfoRow label="Cierre registrado" value={session?.closedAt ? formatTime(session.closedAt) : 'Sin cerrar'} />
              {(session?.notes || '') && <InfoRow label="Notas" value={session?.notes || ''} />}
            </div>
          </div>
        </LetterSection>
        <LetterSection title="Detalle de movimientos" accent={accent}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '7.6pt' }}>
            <thead>
              <tr style={{ background: '#f4f5f9' }}>
                <th style={{ textAlign: 'left', padding: '1.6mm 2mm', fontSize: '6.6pt' }}>Hora</th>
                <th style={{ textAlign: 'left', padding: '1.6mm 2mm', fontSize: '6.6pt' }}>Descripción</th>
                <th style={{ textAlign: 'left', padding: '1.6mm 2mm', fontSize: '6.6pt' }}>Medio</th>
                <th style={{ textAlign: 'right', padding: '1.6mm 2mm', fontSize: '6.6pt' }}>Monto</th>
              </tr>
            </thead>
            <tbody>
              {[...incomes, ...expenses]
                .sort((a, b) => a.date.localeCompare(b.date))
                .slice(0, 40)
                .map((t) => (
                  <tr key={t.id}>
                    <td style={{ padding: '1.4mm 2mm', borderBottom: '0.2mm solid #eee' }} className="p-mono">{formatTime(t.date)}</td>
                    <td style={{ padding: '1.4mm 2mm', borderBottom: '0.2mm solid #eee' }}>{t.description}</td>
                    <td style={{ padding: '1.4mm 2mm', borderBottom: '0.2mm solid #eee' }}>{methodLabel(settings, t.method)}</td>
                    <td style={{ padding: '1.4mm 2mm', textAlign: 'right', borderBottom: '0.2mm solid #eee', color: t.kind === 'gasto' ? '#b91c1c' : '#111' }} className="p-mono">
                      {t.kind === 'gasto' ? '− ' : ''}
                      {money(t.amount)}
                    </td>
                  </tr>
                ))}
              {!incomes.length && !expenses.length && (
                <tr>
                  <td colSpan={4} style={{ padding: '4mm', textAlign: 'center', color: '#777' }}>Sin movimientos registrados.</td>
                </tr>
              )}
            </tbody>
          </table>
        </LetterSection>
        <div style={{ marginTop: '8mm', display: 'flex', justifyContent: 'space-between', gap: '10mm' }}>
          <div style={{ flex: 1, borderTop: '0.3mm solid #333', paddingTop: '1.5mm', textAlign: 'center', fontSize: '7pt', color: '#555' }}>
            Responsable de caja
          </div>
          <div style={{ width: '40mm', textAlign: 'center' }}>
            <SealPrint settings={settings} size="24mm" />
            <div style={{ fontSize: '6.6pt', color: '#666', marginTop: '1mm' }}>Sello del taller</div>
          </div>
        </div>
      </SheetLetter>
    )
  }

  const is58 = format === '58'
  return (
    <ThermalSheet format={format}>
      <BusinessHeaderThermal settings={settings} accent={accent} compact={is58} />
      <div style={{ textAlign: 'center', margin: '1.5mm 0' }}>
        <div style={{ fontSize: '6.4pt', letterSpacing: '0.14em', textTransform: 'uppercase', color: '#666' }}>Cierre de caja</div>
        <div className="p-mono" style={{ fontSize: '11pt', fontWeight: 800 }}>{formatDateOnly(summary.date)}</div>
      </div>
      <DocSeparator color={accent} />
      <InfoRow label="Fondo inicial" value={money(summary.openingCash)} />
      <InfoRow label="Ingresos" value={money(summary.income)} />
      <InfoRow label="Gastos" value={money(summary.expense)} />
      <InfoRow label="Neto del día" value={money(summary.net)} strong />
      <DocSeparator color={accent} />
      <SectionTitle accent={accent}>Por medio de pago</SectionTitle>
      {rows.map((row) => (
        <div key={row.method} style={{ marginBottom: '0.8mm', fontSize: '6.8pt' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
            <span>{methodLabel(settings, row.method)}</span>
            <span className="p-mono">{money(row.net)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#777', fontSize: '5.8pt' }}>
            <span>Ing. {money(row.income)}</span>
            <span>Gast. {money(row.expense)}</span>
          </div>
        </div>
      ))}
      <DocSeparator color={accent} />
      <InfoRow label="Efectivo esperado" value={money(summary.expectedCash)} />
      <InfoRow label="Efectivo contado" value={summary.countedCash == null ? 'Pendiente' : money(summary.countedCash)} />
      <InfoRow
        label="Diferencia"
        value={summary.difference == null ? '—' : money(summary.difference)}
        strong
        color={summary.difference && summary.difference < 0 ? '#b91c1c' : accent}
      />
      <div style={{ textAlign: 'center', marginTop: '3mm' }}>
        <SealPrint settings={settings} size="16mm" />
      </div>
      <div style={{ textAlign: 'center', fontSize: '5.4pt', color: '#999', marginTop: '1mm' }}>
        {settings.business.name} · {formatDateTime(new Date())}
      </div>
    </ThermalSheet>
  )
}

// ==================================================================
// CONSTANCIA DE ABANDONO
// ==================================================================
export function ConstanciaCancelacion({
  order,
  settings,
  format,
}: {
  order: Order
  settings: Settings
  format: PrintFormat
}) {
  const accent = settings.branding.brandColor
  const reason = order.cancelReason?.trim() || 'El cliente decidió no continuar con el servicio.'
  if (format === 'letter') {
    return (
      <SheetLetter
        settings={settings}
        accent={accent}
        service={order.type}
        meta={order.folio}
        title="Constancia de cancelación de servicio"
        subtitle={`Ticket ${order.folio} · ${formatDate(order.cancelledAt || order.updatedAt)}`}
      >
        <div style={{ fontSize: '9pt', lineHeight: 1.7, textAlign: 'justify' }}>
          <p>
            En {settings.business.city}, a los {formatDate(order.cancelledAt || new Date())}, el taller{' '}
            <strong>{settings.business.name}</strong>, con RUC <strong>{settings.business.ruc}</strong>, deja constancia de que el
            cliente solicitó cancelar el servicio correspondiente al siguiente equipo:
          </p>
        </div>
        <LetterSection title="Identificación del equipo y del servicio" accent={accent}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4mm' }}>
            <LetterBox accent={accent}>
              <InfoRow label="Ticket" value={order.folio} mono />
              <InfoRow label="Equipo" value={equipmentLabel(order)} />
              <InfoRow label="Marca / modelo" value={`${order.equipment.brand} ${order.equipment.model}`} />
              <InfoRow label="Serie" value={order.equipment.serial || '—'} mono />
            </LetterBox>
            <LetterBox accent={accent}>
              <InfoRow label="Cliente" value={order.client.name} />
              <InfoRow label={order.client.docType} value={order.client.docNumber || '—'} mono />
              <InfoRow label="Teléfono" value={order.client.phone || '—'} mono />
              <InfoRow label="Ingreso" value={formatDate(order.createdAt)} />
            </LetterBox>
          </div>
        </LetterSection>
        <LetterSection title="Motivo de la cancelación" accent={accent}>
          <div style={{ fontSize: '9pt', lineHeight: 1.7 }}>{reason}</div>
        </LetterSection>
        <LetterSection title="Declaración" accent={accent}>
          <div style={{ fontSize: '8.4pt', lineHeight: 1.7, textAlign: 'justify' }}>
            El cliente desiste de la reparación y el taller deja constancia de la cancelación. El ticket y el correlativo se
            conservan para trazabilidad. Cualquier pago de diagnóstico ya realizado se rige por las condiciones aceptadas al
            ingreso y no se reembolsa automáticamente. La entrega del equipo, si corresponde, se registra por separado.
          </div>
        </LetterSection>
        <LetterSection title="Condiciones del servicio aceptadas al ingreso" accent={accent}>
          <div style={{ fontSize: '7.4pt', color: '#555', lineHeight: 1.55, textAlign: 'justify' }}>{settings.documents.ticketTerms}</div>
        </LetterSection>
        <div style={{ marginTop: '16mm', display: 'flex', justifyContent: 'space-between', gap: '20mm' }}>
          <div style={{ flex: 1, borderTop: '0.3mm solid #333', paddingTop: '1.5mm', textAlign: 'center', fontSize: '7pt', color: '#555' }}>
            {settings.business.technician}
            <div style={{ fontWeight: 700, color: '#111' }}>{settings.business.name}</div>
          </div>
          <div style={{ width: '40mm', textAlign: 'center' }}>
            <SealPrint settings={settings} size="28mm" />
            <div style={{ fontSize: '6.6pt', color: '#666' }}>Sello del taller</div>
          </div>
        </div>
      </SheetLetter>
    )
  }

  const is58 = format === '58'
  return (
    <ThermalSheet format={format}>
      <BusinessHeaderThermal settings={settings} accent={accent} compact={is58} />
      <div style={{ textAlign: 'center', fontSize: '9pt', fontWeight: 800, margin: '2mm 0' }}>CONSTANCIA DE CANCELACIÓN</div>
      <InfoRow label="Ticket" value={order.folio} mono />
      <InfoRow label="Cliente" value={order.client.name} />
      <InfoRow label="Equipo" value={equipmentLabel(order)} />
      <InfoRow label="Fecha" value={formatDate(order.cancelledAt || new Date())} />
      <InfoRow label="Motivo" value={reason} />
      <DocSeparator color={accent} />
      <div style={{ fontSize: '6.4pt', lineHeight: 1.45, textAlign: 'justify' }}>
        El cliente desiste del servicio. El ticket y el correlativo se conservan. Cualquier pago de diagnóstico ya realizado se
        rige por las condiciones aceptadas al ingreso.
      </div>
      <Signatures order={order} settings={settings} accent={accent} compact label="Firma del responsable" showSeal />
    </ThermalSheet>
  )
}

export function AvisoAbandono({
  order,
  settings,
  format,
}: {
  order: Order
  settings: Settings
  format: PrintFormat
}) {
  const accent = settings.branding.brandColor
  const days = settings.operation.abandonmentDays || 30
  const note = settings.documents.abandonmentNote.replace(/\{dias\}/g, String(days))
  if (format === 'letter') {
    return (
      <SheetLetter
        settings={settings}
        accent={accent}
        service={order.type}
        meta={order.folio}
        title="Constancia de abandono de equipo"
        subtitle={`Equipo no retirado · ${days} días calendario`}
      >
        <div style={{ fontSize: '9pt', lineHeight: 1.7, textAlign: 'justify' }}>
          <p>
            En {settings.business.city}, a los {formatDate(new Date())}, el taller <strong>{settings.business.name}</strong>, con RUC{' '}
            <strong>{settings.business.ruc}</strong>, deja constancia de que el siguiente equipo permanece en sus instalaciones sin
            haber sido retirado por su propietario:
          </p>
        </div>
        <LetterSection title="Identificación del equipo y del servicio" accent={accent}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4mm' }}>
            <LetterBox accent={accent}>
              <InfoRow label="Ticket" value={order.folio} mono />
              <InfoRow label="Equipo" value={equipmentLabel(order)} />
              <InfoRow label="Marca / modelo" value={`${order.equipment.brand} ${order.equipment.model}`} />
              <InfoRow label="Serie" value={order.equipment.serial || '—'} mono />
              <InfoRow label="Código de activo" value={order.equipmentCode} mono />
            </LetterBox>
            <LetterBox accent={accent}>
              <InfoRow label="Cliente" value={order.client.name} />
              <InfoRow label={order.client.docType} value={order.client.docNumber || '—'} mono />
              <InfoRow label="Teléfono" value={order.client.phone || '—'} mono />
              <InfoRow label="Ingreso" value={formatDate(order.createdAt)} />
              <InfoRow label="Días en taller" value={`${days}+ días`} />
            </LetterBox>
          </div>
        </LetterSection>
        <LetterSection title="Declaración" accent={accent}>
          <div style={{ fontSize: '8.6pt', lineHeight: 1.7, textAlign: 'justify' }}>{note}</div>
        </LetterSection>
        <LetterSection title="Condiciones del servicio aceptadas al ingreso" accent={accent}>
          <div style={{ fontSize: '7.4pt', color: '#555', lineHeight: 1.55, textAlign: 'justify' }}>{settings.documents.ticketTerms}</div>
        </LetterSection>
        <div style={{ marginTop: '16mm', display: 'flex', justifyContent: 'space-between', gap: '20mm' }}>
          <div style={{ flex: 1, borderTop: '0.3mm solid #333', paddingTop: '1.5mm', textAlign: 'center', fontSize: '7pt', color: '#555' }}>
            {settings.business.technician}
            <div style={{ fontWeight: 700, color: '#111' }}>{settings.business.name}</div>
          </div>
          <div style={{ width: '40mm', textAlign: 'center' }}>
            <SealPrint settings={settings} size="28mm" />
            <div style={{ fontSize: '6.6pt', color: '#666' }}>Sello del taller</div>
          </div>
        </div>
      </SheetLetter>
    )
  }
  const is58 = format === '58'
  return (
    <ThermalSheet format={format}>
      <BusinessHeaderThermal settings={settings} accent={accent} compact={is58} />
      <div style={{ textAlign: 'center', fontSize: '9pt', fontWeight: 800, margin: '2mm 0' }}>CONSTANCIA DE ABANDONO</div>
      <InfoRow label="Ticket" value={order.folio} mono />
      <InfoRow label="Cliente" value={order.client.name} />
      <InfoRow label="Equipo" value={equipmentLabel(order)} />
      <InfoRow label="Ingreso" value={formatDate(order.createdAt)} />
      <InfoRow label="Días" value={`${days}+`} />
      <DocSeparator color={accent} />
      <div style={{ fontSize: '6.4pt', lineHeight: 1.45, textAlign: 'justify' }}>{note}</div>
      <Signatures order={order} settings={settings} accent={accent} compact label="Firma del responsable" showSeal />
    </ThermalSheet>
  )
}





