import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleX,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  FileText,
  History,
  Landmark,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Printer,
  QrCode as QrIcon,
  Receipt,
  Save as SaveIcon,
  ShieldCheck,
  Tag,
  Trash2,
  TriangleAlert,
  Truck,
  UserRound,
  Wallet,
  Wrench,
  X,
} from 'lucide-react'
import { db } from '../lib/db'
import type { Order, OrderPayment, PartItem, PaymentMethod, Settings } from '../lib/types'
import { CHECKLIST_ITEMS, ORDER_STATUS_FLOW, ORDER_STATUS_META, SERVICE_META } from '../lib/constants'
import { orderAlerts } from '../lib/alerts'
import { useNow } from '../lib/use-now'
import {
  abandonmentInfo,
  daysInShop,
  diagnosisPaid,
  isAbandonedOrder,
  orderBalance,
  orderCharge,
  orderPaid,
  orderTitle,
  partsCostTotal,
  partsPriceTotal,
  suggestedQuoteTotal,
  warrantyDaysFor,
} from '../lib/order-math'
import { addOrderPayment, cancelOrder, deliverOrder, markReviewed, moveOrderStatus, registerLiquidation, removeOrderPayment, saveQuote, setDiagnosisDecision, unlockExceptionDelivery, updateOrderData, getOrder } from '../lib/orders'
import { deleteOrder } from '../lib/orders'
import { createLinkedFgOrder, createWarrantyReport, reportTitle } from '../lib/technical-reports'
import { formatDate, formatDateTime, formatDateOnly, formatTime, money, round2, uuid } from '../lib/utils'
import { deliveryMessage, equipmentUrl, openWhatsApp, readyMessage, trackingMessage, trackingUrlForOrder } from '../lib/links'
import { useSettings } from '../providers/SettingsProvider'
import { useAuth } from '../providers/AuthProvider'
import { usePrint } from '../providers/PrintProvider'
import { useToast } from '../components/ui/Toast'
import { useConfirm } from '../components/ui/Modal'
import { Modal } from '../components/ui/Modal'
import { Button, IconButton } from '../components/ui/Button'
import { Badge, InfoRow, PageHeader, ProgressBar, SectionCard, ServiceChip, StatusBadge, EmptyState } from '../components/ui/Misc'
import { Field, Input, MoneyInput, Select, Textarea } from '../components/ui/Field'
import { SignatureCanvas } from '../components/ui/SignatureCanvas'
import { QrCode } from '../components/ui/QrCode'
import { ActaEntrega, AvisoAbandono, ConstanciaCancelacion, EtiquetaEquipo, TicketIngreso } from '../components/print/documents'
import { OrderHistoryItem } from '../components/orders/OrderHistoryItem'
import { cn } from '../lib/utils'

export default function OrdenDetallePage() {
  const { id = '' } = useParams()
  const { settings } = useSettings()
  const { account } = useAuth()
  const navigate = useNavigate()
  const now = useNow()
  const toast = useToast()
  const confirm = useConfirm()
  const { openPrint } = usePrint()

  const order = useLiveQuery(async () => {
    const row = await db.orders.get(id)
    return row && !row.deleted ? row : undefined
  }, [id])

  const history = useLiveQuery(async () => {
    if (!order?.equipmentId) return []
    const rows = await db.orders.where('equipmentId').equals(order.equipmentId).toArray()
    return rows.filter((o) => !o.deleted && o.id !== order.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [order?.equipmentId, order?.id])

  const batchOrders = useLiveQuery(async () => {
    if (!order?.batchId) return []
    const rows = await db.orders.toArray()
    return rows
      .filter((o) => !o.deleted && o.batchId === order.batchId && o.id !== order.id)
      .sort((a, b) => (a.batchIndex ?? 0) - (b.batchIndex ?? 0))
  }, [order?.batchId, order?.id])

  const technicalReport = useLiveQuery(async () => {
    if (!order?.technicalReportId) return undefined
    const row = await db.technicalReports.get(order.technicalReportId)
    return row && !row.deleted ? row : undefined
  }, [order?.technicalReportId])

  const linkedFg = useLiveQuery(async () => {
    if (!order?.linkedFgOrderId) return undefined
    const row = await db.orders.get(order.linkedFgOrderId)
    return row && !row.deleted ? row : undefined
  }, [order?.linkedFgOrderId])

  const [quoteOpen, setQuoteOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [deliveryOpen, setDeliveryOpen] = useState(false)
  const [liquidationOpen, setLiquidationOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [unlockOpen, setUnlockOpen] = useState(false)
  const [unlockReason, setUnlockReason] = useState('')
  const [photoOpen, setPhotoOpen] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [notesDirty, setNotesDirty] = useState(false)
  const [workPerformed, setWorkPerformed] = useState('')
  const [repairTechnician, setRepairTechnician] = useState('')
  const [workDirty, setWorkDirty] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (!order) return
    if (workDirty) return
    setWorkPerformed(order.workPerformed || '')
    setRepairTechnician(order.repairTechnician || '')
  }, [order?.id, order?.workPerformed, order?.repairTechnician, workDirty])

  const abandonment = order ? abandonmentInfo(order, settings) : null
  const abandoned = order ? isAbandonedOrder(order, settings) : false
  const deliveryBlocked = Boolean(abandoned && order && !order.deliveryUnlockedAt)
  const alerts = order ? orderAlerts(order, settings, now) : []

  const whatsappText = useMemo(() => {
    if (!order) return ''
    if (order.status === 'cancelado') {
      return `Hola ${order.client.name.split(' ')[0] || 'cliente'}, el servicio del equipo ${orderTitle(order)} (ticket ${order.folio}) fue cancelado. El ticket se conserva en ${settings.business.name}.`
    }
    if (order.status === 'entregado') return deliveryMessage(order, settings)
    if (order.status === 'garantia_rechazada') {
      return `Hola ${order.client.name.split(' ')[0] || 'cliente'}, la garantía del equipo ${orderTitle(order)} (ticket ${order.folio}) fue rechazada. Puedes revisar el detalle con el taller.`
    }
    if (order.status === 'listo') return readyMessage(order, settings)
    return trackingMessage(order, settings)
  }, [order, settings])

  if (!order) {
    return (
      <div className="card">
        <EmptyState
          icon={ClipboardList}
          title="Orden no encontrada"
          description="Puede que haya sido eliminada o que el enlace esté incompleto."
          action={
            <Button leftIcon={ArrowLeft} onClick={() => navigate('/ordenes')}>
              Volver a órdenes
            </Button>
          }
        />
      </div>
    )
  }

  const closed =
    order.status === 'entregado' ||
    order.status === 'no_reparado' ||
    order.status === 'cancelado' ||
    order.status === 'garantia_rechazada'
  const charge = orderCharge(order)
  const paid = orderPaid(order)
  const balance = orderBalance(order)
  const quoteWorkSuggestion = [
    ...order.quote.items.filter((item) => item.name.trim()).map((item) => `${item.qty}× ${item.name.trim()}`),
    order.quote.labor > 0 ? `Mano de obra: ${money(order.quote.labor)}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  const printTicket = () =>
    openPrint({
      title: `Ticket ${order.folio}`,
      subtitle: `${order.client.name} · ${orderTitle(order)}`,
      initialFormat: settings.documents.printFormat,
      formats: ['80', '58', 'letter'],
      render: (format) => <TicketIngreso order={order} settings={settings} format={format} />,
      whatsapp: { phone: order.client.phone, text: trackingMessage(order, settings), country: settings.integrations.whatsappCountry },
      fileName: `ticket-${order.folio}`,
    })

  const printActaFor = (target: Order) =>
    openPrint({
      title: `Acta de entrega ${target.folio}`,
      subtitle: `${target.client.name} · ${orderTitle(target)}`,
      initialFormat: settings.documents.printFormat === '58' ? '80' : settings.documents.printFormat,
      formats: ['80', '58', 'letter'],
      render: (format) => <ActaEntrega order={target} settings={settings} format={format} />,
      whatsapp: { phone: target.client.phone, text: deliveryMessage(target, settings), country: settings.integrations.whatsappCountry },
      fileName: `acta-${target.folio}`,
    })

  const printActa = () => printActaFor(order)

  const printLabel = () =>
    openPrint({
      title: `Etiqueta ${order.equipmentCode}`,
      subtitle: 'Etiqueta adhesiva con QR del activo',
      initialFormat: '80',
      formats: ['80'],
      render: () => <EtiquetaEquipo order={order} settings={settings} />,
      fileName: `etiqueta-${order.equipmentCode}`,
    })

  const printAbandonment = () =>
    openPrint({
      title: `Constancia de abandono ${order.folio}`,
      subtitle: 'Documento legal de respaldo',
      initialFormat: 'letter',
      formats: ['letter', '80'],
      render: (format) => <AvisoAbandono order={order} settings={settings} format={format} />,
      fileName: `abandono-${order.folio}`,
    })

  const printCancellation = () =>
    openPrint({
      title: `Constancia de cancelación ${order.folio}`,
      subtitle: 'El cliente desiste del servicio',
      initialFormat: 'letter',
      formats: ['letter', '80'],
      render: (format) => <ConstanciaCancelacion order={order} settings={settings} format={format} />,
      fileName: `cancelacion-${order.folio}`,
    })

  const openWarrantyReport = () =>
    run('warranty-report', async () => {
      const next = technicalReport || (await createWarrantyReport(order.id, account?.name || account?.email))
      navigate(`/informes/${next.id}`)
    })

  const makeLinkedFg = () =>
    run('warranty-fg', async () => {
      const next = await createLinkedFgOrder(order.id, account?.name || account?.email)
      toast.success('FG vinculada creada', `La orden ${next.folio} copió cliente, equipo y falla reportada.`)
      navigate(`/ordenes/${next.id}`)
    })

  const run = async (key: string, action: () => Promise<void>) => {
    setBusy(key)
    try {
      await action()
    } catch (error) {
      toast.error('No se pudo completar', error instanceof Error ? error.message : undefined)
    } finally {
      setBusy(null)
    }
  }

  const saveWork = () =>
    run('work', async () => {
      await updateOrderData(order.id, { workPerformed, repairTechnician })
      setWorkDirty(false)
      toast.success('Trabajo técnico guardado', 'Quedó registrado en el historial del equipo.')
    })

  const changeStatus = (status: Order['status'], waitReason?: Order['waitReason']) =>
    run(`status-${status}-${waitReason || ''}`, async () => {
      await moveOrderStatus(order.id, status, undefined, waitReason)
      toast.success('Estado actualizado', ORDER_STATUS_META[status].label)
    })

  const reviewGuarantee = () =>
    run('review-guarantee', async () => {
      await markReviewed(order.id)
      toast.success('Revisión registrada', 'La alerta de revisión inicial quedó cerrada.')
    })

  const confirmCancel = () =>
    run('cancel', async () => {
      await cancelOrder(order.id, cancelReason)
      setCancelOpen(false)
      toast.success('Servicio cancelado', 'La orden quedó cerrada. El folio se conserva.')
    })

  const confirmUnlock = () =>
    run('unlock', async () => {
      await unlockExceptionDelivery(order.id, unlockReason, account?.name || account?.email)
      setUnlockOpen(false)
      toast.success('Entrega excepcional habilitada', 'La orden ya puede registrar la entrega.')
    })

  const rejectRepair = async (decision: 'rejected' | 'irreparable') => {
    const ok = await confirm({
      title: decision === 'irreparable' ? '¿Declarar equipo irreparable?' : '¿Registrar rechazo de reparación?',
      description:
        decision === 'irreparable'
          ? 'La orden pasará a "No reparado". El diagnóstico queda como ingreso no reembolsable.'
          : 'La orden pasará a "No reparado". El diagnóstico cobrado no se reembolsa.',
      confirmText: 'Sí, registrar',
      tone: 'danger',
      icon: TriangleAlert,
    })
    if (!ok) return
    await run('decision', async () => {
      await setDiagnosisDecision(order.id, decision)
      toast.success('Decisión registrada', 'Puedes entregar el equipo y generar el acta.')
    })
  }

  const removePayment = async (payment: OrderPayment) => {
    const ok = await confirm({
      title: '¿Eliminar este pago?',
      description: `Se eliminará ${money(payment.amount)} del historial y de la caja.`,
      tone: 'danger',
      confirmText: 'Eliminar',
      icon: Trash2,
    })
    if (!ok) return
    await run('payment-delete', async () => {
      await removeOrderPayment(order.id, payment.id)
      toast.success('Pago eliminado')
    })
  }

  const removeOrder = async () => {
    const ok = await confirm({
      title: '¿Eliminar la orden?',
      description: 'La orden se ocultará del sistema. Los movimientos de caja se conservan.',
      tone: 'danger',
      confirmText: 'Eliminar orden',
      icon: Trash2,
    })
    if (!ok) return
    await run('delete', async () => {
      await deleteOrder(order.id)
      toast.success('Orden eliminada')
      navigate('/ordenes')
    })
  }

  const saveNotes = async () => {
    await run('notes', async () => {
      await updateOrderData(order.id, { notes })
      setNotesDirty(false)
      toast.success('Notas guardadas')
    })
  }

  return (
    <div className="anim-fade-up">
      <PageHeader
        title={order.folio}
        subtitle={`${order.client.name} · ${orderTitle(order)}`}
        eyebrow="Orden de servicio"
        onBack={() => navigate('/ordenes')}
        actions={
          <>
            <Button variant="secondary" leftIcon={Printer} onClick={printTicket}>
              Ticket
            </Button>
            <Button
              variant="secondary"
              leftIcon={MessageCircle}
              onClick={() => openWhatsApp(order.client.phone, whatsappText, settings.integrations.whatsappCountry)}
            >
              WhatsApp
            </Button>
            <div className="flex items-center gap-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <ServiceChip type={order.type} />
                <StatusBadge status={order.status} />
                {order.batchCode && <Badge tone="info">Lote {order.batchCode}</Badge>}
                {order.originOrderId && (
                  <button
                    type="button"
                    onClick={() => navigate(`/ordenes/${order.originOrderId}`)}
                    className="rounded-lg border border-line bg-canvas px-2 py-1 text-[10.5px] font-semibold text-muted hover:border-brand/40 hover:text-brand"
                  >
                    Origen {order.originFolio || 'EG'}
                  </button>
                )}
              </div>
            </div>
          </>
        }
      />

      {abandonment && abandonment.level === 'warning' && !closed && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-warn/30 bg-warn-soft px-4 py-3">
          <TriangleAlert className="h-5 w-5 shrink-0 text-warn" />
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-bold text-warn">
              Faltan {abandonment.remaining} días para el plazo de abandono ({abandonment.limit} días)
            </p>
            <p className="text-[11.5px] text-muted">
              Contacta al cliente y deja registro de la comunicación. Si no se presenta, el equipo se declarará en abandono.
            </p>
          </div>
          <Button variant="secondary" size="sm" leftIcon={FileText} onClick={printAbandonment}>
            Constancia
          </Button>
        </div>
      )}

      {abandoned && !order.deliveredAt && (
        <div className="mb-4 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3">
          <div className="flex flex-wrap items-start gap-3">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-bold text-danger">Producto declarado en abandono</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                {(order.ticketAbandonmentNoteSnapshot || settings.documents.abandonmentNote).replace(
                  /\{dias\}/g,
                  String(abandonment?.limit || settings.operation.abandonmentDays || 30),
                )}
              </p>
              {order.deliveryUnlockedAt ? (
                <p className="mt-2 rounded-lg bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-ink">
                  Entrega excepcional habilitada{order.deliveryUnlockedBy ? ` por ${order.deliveryUnlockedBy}` : ''}:{' '}
                  {order.deliveryUnlockReason}
                </p>
              ) : (
                <p className="mt-2 text-[11px] text-muted">
                  La entrega está bloqueada. Si el cliente se presenta, habilita una entrega excepcional con motivo.
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" leftIcon={FileText} onClick={printAbandonment}>
                Constancia
              </Button>
              {!order.deliveryUnlockedAt && (
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={Truck}
                  onClick={() => {
                    setUnlockReason('')
                    setUnlockOpen(true)
                  }}
                >
                  Habilitar entrega excepcional
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {!closed &&
        alerts
          .filter((alert) => alert.kind !== 'abandonment')
          .map((alert) => (
            <div
              key={alert.kind}
              className="mb-3 flex flex-wrap items-center gap-3 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3"
            >
              <TriangleAlert className="h-5 w-5 shrink-0 text-danger" />
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-bold text-danger">
                  {alert.label} · {alert.days} días hábiles (plazo {alert.limit})
                </p>
                <p className="text-[11.5px] text-muted">{alert.message}</p>
              </div>
              {alert.kind === 'diagnosis' &&
                (order.type === 'EG' ? (
                  <Button variant="secondary" size="sm" loading={busy === 'review-guarantee'} onClick={reviewGuarantee}>
                    Marcar revisado
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => setQuoteOpen(true)}>
                    Registrar diagnóstico
                  </Button>
                ))}
            </div>
          ))}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <StatusTimeline order={order} />

          <div className="grid gap-3 sm:grid-cols-2">
            <SectionCard title="Cliente" icon={UserRound} bodyClassName="space-y-1">
              <button
                type="button"
                onClick={() => navigate(`/clientes/${order.clientId}`)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div>
                  <p className="text-[14px] font-bold text-ink">{order.client.name}</p>
                  <p className="font-mono text-[11.5px] text-muted">
                    {order.client.docType} {order.client.docNumber}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-faint" />
              </button>
              <InfoRow label="Teléfono" value={order.client.phone || '—'} mono />
              <InfoRow label="Ciudad" value={order.client.city || '—'} />
              {order.client.address && <InfoRow label="Dirección" value={order.client.address} />}
            </SectionCard>

            <SectionCard
              title="Equipo"
              icon={Package}
              action={
                <button type="button" onClick={() => navigate(`/e/${order.equipmentCode}`)} className="text-[11px] font-semibold text-brand hover:underline">
                  Ver historial
                </button>
              }
              bodyClassName="space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[14px] font-bold text-ink">{orderTitle(order)}</p>
                {order.reentry && <Badge tone="warn">Reingreso</Badge>}
              </div>
              <InfoRow label="Tipo" value={order.equipment.type || '—'} />
              <InfoRow label="N.° de serie" value={order.equipment.serial || '—'} mono />
              <InfoRow label="Código" value={order.equipmentCode} mono />
            </SectionCard>
          </div>

          <SectionCard title="Falla reportada y condición" icon={Wrench}>
            <p className="text-[13.5px] leading-relaxed text-ink">{order.issue || 'Sin detalle.'}</p>
            {order.observations && (
              <p className="mt-2 rounded-xl bg-canvas px-3 py-2 text-[12px] leading-relaxed text-muted">
                <strong className="text-ink">Observaciones:</strong> {order.observations}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {CHECKLIST_ITEMS.map((item) => (
                <span
                  key={item.key}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium',
                    order.checklist[item.key] ? 'border-warn/30 bg-warn-soft text-warn' : 'border-line text-faint',
                  )}
                >
                  {order.checklist[item.key] ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                  {item.label}
                </span>
              ))}
            </div>
            <div className="mt-3 grid gap-2 text-[12px] sm:grid-cols-2">
              <div>
                <span className="text-muted">Accesorios: </span>
                <span className="font-medium text-ink">{order.accessories.length ? order.accessories.join(', ') : 'Ninguno'}</span>
              </div>
              {order.photos.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {order.photos.map((photo, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setPhotoOpen(photo)}
                      className="h-12 w-12 overflow-hidden rounded-lg border border-line"
                    >
                      <img src={photo} alt={`Evidencia ${index + 1}`} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </SectionCard>

          {order.type === 'EG' ? (
            <SectionCard title="Compra y garantía" icon={ShieldCheck}>
              <div className="grid gap-2 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] text-muted">Tienda / proveedor</p>
                  <p className="text-[13px] font-semibold text-ink">{order.warrantyInfo?.store || '—'}</p>
                </div>
                <div>
                  <p className="text-[11px] text-muted">Boleta / factura</p>
                  <p className="font-mono text-[13px] font-semibold text-ink">{order.warrantyInfo?.invoiceNumber || '—'}</p>
                </div>
                <div>
                  <p className="text-[11px] text-muted">Fecha de compra</p>
                  <p className="text-[13px] font-semibold text-ink">
                    {order.warrantyInfo?.purchaseDate ? formatDateOnly(order.warrantyInfo.purchaseDate) : '—'}
                  </p>
                </div>
              </div>
              <div className="mt-3 rounded-xl bg-eg-soft px-3 py-2 text-[12px] font-semibold text-eg">
                Servicio en garantía · el cliente no paga por la reparación.
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5">
                <div>
                  <p className="text-[12px] font-semibold text-ink">Liquidación al proveedor</p>
                  <p className="text-[11px] text-muted">
                    {order.liquidation
                      ? `${money(order.liquidation.amount)} · ${order.liquidation.provider || '—'}`
                      : 'Aún sin registrar'}
                  </p>
                </div>
                <Button variant="secondary" size="sm" leftIcon={Landmark} onClick={() => setLiquidationOpen(true)}>
                  {order.liquidation ? 'Editar' : 'Registrar'}
                </Button>
              </div>

              <div className="mt-3 rounded-xl border border-line px-3 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[12px] font-bold text-ink">Informe técnico de garantía</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {technicalReport
                        ? `${reportTitle(technicalReport)} · ${technicalReport.status === 'final' ? 'Finalizado' : 'Borrador'}`
                        : 'Genera el informe para rechazar la garantía por humedad, líquido o daño físico.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {technicalReport ? (
                      <Button variant="secondary" size="sm" leftIcon={FileText} onClick={() => navigate(`/informes/${technicalReport.id}`)}>
                        {technicalReport.status === 'final' ? 'Ver informe' : 'Continuar informe'}
                      </Button>
                    ) : (
                      !closed && (
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={FileText}
                          loading={busy === 'warranty-report'}
                          onClick={() => void openWarrantyReport()}
                        >
                          Rechazar garantía
                        </Button>
                      )
                    )}
                    {technicalReport?.status === 'final' && !linkedFg && (
                      <Button
                        size="sm"
                        leftIcon={Plus}
                        loading={busy === 'warranty-fg'}
                        onClick={() => void makeLinkedFg()}
                      >
                        Crear FG vinculada
                      </Button>
                    )}
                    {linkedFg && (
                      <Button variant="secondary" size="sm" onClick={() => navigate(`/ordenes/${linkedFg.id}`)}>
                        Ver FG {linkedFg.folio}
                      </Button>
                    )}
                  </div>
                </div>
                {technicalReport?.status === 'final' && (
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">
                    El informe queda disponible para la marca y para entregar copia al cliente. La FG vinculada copia solo cliente,
                    equipo y falla reportada.
                  </p>
                )}
              </div>
            </SectionCard>
          ) : (
            <SectionCard
              title="Diagnóstico y cotización"
              icon={Receipt}
              action={
                <Button variant="secondary" size="sm" leftIcon={Pencil} onClick={() => setQuoteOpen(true)}>
                  Editar
                </Button>
              }
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-canvas p-3">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-faint">Diagnóstico</p>
                  <p className="mt-1 font-mono text-[15px] font-bold text-ink">{money(order.diagnosis.fee)}</p>
                  <p className="text-[10.5px] text-muted">
                    {order.diagnosis.chargedAtIntake ? `Cobrado · ${money(order.diagnosis.paidAtIntake)}` : 'No cobrado al ingreso'}
                  </p>
                </div>
                <div className="rounded-xl bg-canvas p-3">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-faint">Decisión</p>
                  <p className="mt-1 text-[13px] font-bold text-ink">
                    {order.diagnosis.decision === 'pending'
                      ? 'Pendiente'
                      : order.diagnosis.decision === 'accepted'
                        ? 'Reparación aprobada'
                        : order.diagnosis.decision === 'rejected'
                          ? 'Rechazada'
                          : 'Irreparable'}
                  </p>
                  <p className="text-[10.5px] text-muted">
                    {order.diagnosis.decision === 'accepted'
                      ? 'Diagnóstico aplicado al total'
                      : order.diagnosis.decision === 'pending'
                        ? 'Esperando respuesta del cliente'
                        : 'Diagnóstico no reembolsable'}
                  </p>
                </div>
                <div className="rounded-xl bg-canvas p-3">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-faint">Total acordado</p>
                  <p className="mt-1 font-mono text-[15px] font-bold text-ink">{money(order.quote.agreedTotal)}</p>
                  <p className="text-[10.5px] text-muted">{order.quote.items.length} repuesto(s)</p>
                </div>
              </div>

              {order.quote.items.length > 0 && (
                <div className="mt-3 overflow-hidden rounded-xl border border-line">
                  <table className="w-full text-[12px]">
                    <thead className="bg-canvas text-[10px] uppercase tracking-wider text-faint">
                      <tr>
                        <th className="px-3 py-2 text-left font-bold">Repuesto / trabajo</th>
                        <th className="px-2 py-2 text-center font-bold">Cant.</th>
                        <th className="px-3 py-2 text-right font-bold">Precio</th>
                        <th className="px-3 py-2 text-right font-bold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {order.quote.items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 text-ink">{item.name}</td>
                          <td className="px-2 py-2 text-center font-mono text-muted">{item.qty}</td>
                          <td className="px-3 py-2 text-right font-mono text-muted">{money(item.unitPrice)}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-ink">{money(item.qty * item.unitPrice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {!closed && order.diagnosis.decision === 'pending' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="success"
                    size="sm"
                    leftIcon={CircleCheck}
                    onClick={() =>
                      run('approve', async () => {
                        if (!order.quote.agreedTotal) {
                          setQuoteOpen(true)
                          return
                        }
                        await setDiagnosisDecision(order.id, 'accepted')
                        toast.success('Reparación aprobada', 'El diagnóstico se aplicó al total.')
                      })
                    }
                  >
                    Aprobar reparación
                  </Button>
                  <Button variant="danger" size="sm" leftIcon={CircleX} onClick={() => rejectRepair('rejected')}>
                    Cliente rechazó
                  </Button>
                  <Button variant="secondary" size="sm" leftIcon={TriangleAlert} onClick={() => rejectRepair('irreparable')}>
                    Irreparable
                  </Button>
                </div>
              )}
            </SectionCard>
          )}

          <SectionCard
            title="Trabajo técnico realizado"
            description="Qué se diagnosticó y reparó. Queda en el historial del equipo y se imprime en el acta."
            icon={Wrench}
            action={
              workDirty ? (
                <Button size="sm" leftIcon={SaveIcon} loading={busy === 'work'} onClick={saveWork}>
                  Guardar
                </Button>
              ) : (
                <Badge tone={workPerformed ? 'success' : 'neutral'}>
                  {workPerformed ? 'Registrado' : 'Sin registro'}
                </Badge>
              )
            }
          >
            <div className="space-y-3">
              <Field label="¿Qué se diagnosticó y qué reparación se hizo?" hint="Repuestos cambiados, pruebas realizadas y resultado.">
                <Textarea
                  rows={3}
                  value={workPerformed}
                  onChange={(e) => {
                    setWorkPerformed(e.target.value)
                    setWorkDirty(true)
                  }}
                  placeholder="Ej. Se revisó la fuente; se reemplazaron condensadores hinchados y se probó el encendido durante 30 minutos."
                />
              </Field>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <Field label="Técnico responsable" className="sm:max-w-xs sm:flex-1">
                  <Input
                    value={repairTechnician}
                    onChange={(e) => {
                      setRepairTechnician(e.target.value)
                      setWorkDirty(true)
                    }}
                    placeholder={settings.business.technician}
                  />
                </Field>
                {quoteWorkSuggestion && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={ClipboardList}
                    onClick={() => {
                      setWorkPerformed(quoteWorkSuggestion)
                      setWorkDirty(true)
                    }}
                  >
                    Usar detalle de la cotización
                  </Button>
                )}
              </div>
              {!workDirty && workPerformed && (
                <p className="flex items-center gap-1.5 text-[11px] text-faint">
                  <CircleCheck className="h-3.5 w-3.5 text-eg" /> Guardado. Puedes actualizarlo si el trabajo cambia.
                </p>
              )}
            </div>
          </SectionCard>

          {order.type === 'FG' && (
            <SectionCard
              title="Pagos"
              icon={Wallet}
              action={
                !closed ? (
                  <Button variant="secondary" size="sm" leftIcon={Plus} onClick={() => setPaymentOpen(true)}>
                    Registrar pago
                  </Button>
                ) : balance > 0 ? (
                  <Button variant="secondary" size="sm" leftIcon={Plus} onClick={() => setPaymentOpen(true)}>
                    Cobrar saldo
                  </Button>
                ) : undefined
              }
            >
              {order.payments.length === 0 ? (
                <p className="rounded-xl bg-canvas px-3 py-3 text-[12px] text-muted">
                  Aún no hay pagos registrados. Cada cobro se refleja automáticamente en la caja del día.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {order.payments.map((payment) => (
                    <div key={payment.id} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand">
                        <CreditCard className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-semibold text-ink">
                          {payment.kind === 'diagnostico' ? 'Diagnóstico' : payment.kind === 'abono' ? 'Abono' : 'Pago de reparación'}
                        </p>
                        <p className="text-[11px] text-muted">
                          {formatDateTime(payment.at)} · {settings.operation.paymentMethods.find((m) => m.id === payment.method)?.label || payment.method}
                          {payment.note ? ` · ${payment.note}` : ''}
                        </p>
                      </div>
                      <span className="font-mono text-[13px] font-bold text-ink">{money(payment.amount)}</span>
                      <IconButton icon={Trash2} label="Eliminar pago" size="sm" onClick={() => void removePayment(payment)} />
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-3 rounded-xl bg-canvas px-3 py-2.5">
                <div className="flex justify-between text-[12px] text-muted">
                  <span>Total del servicio</span>
                  <span className="font-mono text-ink">{money(charge)}</span>
                </div>
                <div className="flex justify-between text-[12px] text-muted">
                  <span>Pagado</span>
                  <span className="font-mono text-ink">{money(paid)}</span>
                </div>
                <div className="mt-1 flex justify-between border-t border-line pt-1.5 text-[13px] font-bold">
                  <span>Saldo</span>
                  <span className={cn('font-mono', balance > 0 ? 'text-danger' : 'text-eg')}>{money(Math.max(0, balance))}</span>
                </div>
              </div>
            </SectionCard>
          )}

          <SectionCard title="Historial de la orden" icon={History}>
            <div className="space-y-3">
              {order.statusHistory.map((event, index) => (
                <div key={`${event.at}-${index}`} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <div className={cn('mt-1 h-2.5 w-2.5 rounded-full', index === order.statusHistory.length - 1 ? 'bg-brand' : 'bg-line-strong')} />
                    {index < order.statusHistory.length - 1 && <div className="my-1 w-px flex-1 bg-line" />}
                  </div>
                  <div className="min-w-0 flex-1 pb-1">
                    <p className="text-[12.5px] font-semibold text-ink">{ORDER_STATUS_META[event.status].label}</p>
                    <p className="text-[11px] text-faint">{formatDateTime(event.at)}</p>
                    {event.note && <p className="mt-0.5 text-[11.5px] text-muted">{event.note}</p>}
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>

          {history && history.length > 0 && (
            <SectionCard
              title="Historial técnico del equipo"
              description="Fallas, reparaciones y repuestos de servicios anteriores."
              icon={Clock}
            >
              <div className="space-y-2">
                {history.map((previous) => (
                  <OrderHistoryItem
                    key={previous.id}
                    order={previous}
                    onOpen={() => navigate(`/ordenes/${previous.id}`)}
                  />
                ))}
              </div>
            </SectionCard>
          )}

          {order.batchCode && batchOrders && batchOrders.length > 0 && (
            <SectionCard
              title="Otros equipos del lote"
              description={`${order.batchCode} · ${(order.batchSize ?? batchOrders.length + 1)} equipos recibidos juntos.`}
              icon={Package}
            >
              <div className="space-y-2">
                {batchOrders.map((previous) => (
                  <button
                    key={previous.id}
                    type="button"
                    onClick={() => navigate(`/ordenes/${previous.id}`)}
                    className="flex w-full items-center gap-3 rounded-xl border border-line bg-canvas/50 px-3 py-2.5 text-left transition-colors hover:border-brand/40 hover:bg-brand-soft/40"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-faint">
                      <Package className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11.5px] font-bold text-ink">{previous.folio}</span>
                        <ServiceChip type={previous.type} compact />
                        <StatusBadge status={previous.status} size="sm" />
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-muted">
                        {previous.equipment.brand} {previous.equipment.model} · {previous.equipmentCode}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
                  </button>
                ))}
              </div>
            </SectionCard>
          )}

          <SectionCard title="Notas internas" icon={FileText}>
            <Textarea
              rows={3}
              value={notesDirty ? notes : order.notes}
              onChange={(e) => {
                setNotes(e.target.value)
                setNotesDirty(true)
              }}
              placeholder="Registro técnico, acuerdos, llamadas al cliente⬦"
            />
            {notesDirty && (
              <div className="mt-2 flex justify-end">
                <Button size="sm" loading={busy === 'notes'} onClick={saveNotes}>
                  Guardar notas
                </Button>
              </div>
            )}
          </SectionCard>
        </div>

        <aside className="space-y-4">
          <div className="card overflow-hidden">
            <div
              className="px-4 py-4"
              style={{
                background:
                  order.type === 'EG'
                    ? 'linear-gradient(135deg, color-mix(in oklab, var(--eg) 16%, transparent), transparent)'
                    : 'linear-gradient(135deg, color-mix(in oklab, var(--fg) 16%, transparent), transparent)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-faint">Cierre económico</span>
                <ServiceChip type={order.type} compact />
              </div>
              <p className="mt-1 font-display text-[28px] font-extrabold leading-none text-ink">{money(charge)}</p>
              <p className="mt-1 text-[11.5px] text-muted">
                {order.type === 'EG'
                  ? 'Servicio cubierto por garantía'
                  : order.diagnosis.decision === 'accepted'
                    ? `Incluye diagnóstico aplicado${diagnosisPaid(order) ? ` (${money(diagnosisPaid(order))} abonado)` : ''}`
                    : order.diagnosis.decision === 'pending'
                      ? 'Monto estimado sujeto a aprobación'
                      : 'Diagnóstico no reembolsable'}
              </p>
            </div>
            <div className="space-y-1.5 border-t border-line px-4 py-3">
              {order.type === 'FG' && (
                <>
                  <div className="flex justify-between text-[12px]">
                    <span className="text-muted">Pagado</span>
                    <span className="font-mono font-semibold text-ink">{money(paid)}</span>
                  </div>
                  <div className="flex justify-between text-[12px]">
                    <span className="text-muted">Saldo</span>
                    <span className={cn('font-mono font-bold', balance > 0 ? 'text-danger' : 'text-eg')}>{money(Math.max(0, balance))}</span>
                  </div>
                </>
              )}
              {order.type === 'EG' && (
                <div className="flex justify-between text-[12px]">
                  <span className="text-muted">Liquidación</span>
                  <span className="font-mono font-semibold text-ink">{money(order.liquidation?.amount || 0)}</span>
                </div>
              )}
              <div className="flex justify-between text-[12px]">
                <span className="text-muted">Días en taller</span>
                <span className="font-mono font-semibold text-ink">{daysInShop(order)}</span>
              </div>
              {order.warrantyUntil && (
                <div className="flex justify-between text-[12px]">
                  <span className="text-muted">Garantía hasta</span>
                  <span className="font-semibold text-ink">{formatDate(order.warrantyUntil)}</span>
                </div>
              )}
              {order.deliveredAt && (
                <div className="flex justify-between text-[12px]">
                  <span className="text-muted">Entregado</span>
                  <span className="font-semibold text-ink">{formatDate(order.deliveredAt)}</span>
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-line p-3">
              {!closed && !abandoned && (
                <>
                  <StatusActions
                    order={order}
                    busy={busy}
                    onChange={(status, waitReason) => void changeStatus(status, waitReason)}
                    onDeliver={() => setDeliveryOpen(true)}
                    onReview={order.type === 'EG' ? reviewGuarantee : undefined}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    fullWidth
                    leftIcon={CircleX}
                    className="text-danger hover:bg-danger-soft"
                    onClick={() => {
                      setCancelReason('')
                      setCancelOpen(true)
                    }}
                  >
                    Cancelar servicio
                  </Button>
                </>
              )}

              {closed && (
                <div className={cn('rounded-xl px-3 py-2.5 text-center', order.status === 'entregado' ? 'bg-eg-soft' : 'bg-canvas')}>
                  <p className={cn('flex items-center justify-center gap-1.5 text-[12px] font-bold', order.status === 'entregado' ? 'text-eg' : 'text-muted')}>
                    {order.status === 'entregado' ? <CircleCheck className="h-4 w-4" /> : <CircleX className="h-4 w-4" />} Orden cerrada
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-muted">
                    {order.status === 'cancelado'
                      ? order.cancelReason || 'Servicio cancelado por el cliente.'
                      : order.status === 'garantia_rechazada'
                        ? `Garantía rechazada: ${order.warrantyRejectionReason || 'causa no cubierta'}.`
                      : order.status === 'entregado'
                        ? 'Equipo entregado al cliente.'
                        : 'Servicio concluido sin reparación.'}
                  </p>
                </div>
              )}

              {(closed || order.status === 'listo' || (abandoned && order.deliveryUnlockedAt)) && (
                <Button
                  variant="success"
                  fullWidth
                  leftIcon={Truck}
                  onClick={() => setDeliveryOpen(true)}
                  disabled={Boolean(order.deliveredAt) || deliveryBlocked}
                >
                  {order.deliveredAt
                    ? 'Equipo entregado'
                    : deliveryBlocked
                      ? 'Entrega bloqueada por abandono'
                      : order.status === 'cancelado'
                        ? 'Registrar entrega del equipo'
                        : order.deliveryUnlockedAt
                          ? 'Entregar equipo (excepcional)'
                          : 'Entregar equipo'}
                </Button>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <Button variant="secondary" size="sm" leftIcon={Printer} onClick={printTicket}>
                  Ticket
                </Button>
                <Button variant="secondary" size="sm" leftIcon={FileText} onClick={printActa} disabled={!closed} title={!closed ? 'Disponible al entregar el equipo' : undefined}>
                  Acta
                </Button>
                {order.status === 'cancelado' && (
                  <Button variant="secondary" size="sm" leftIcon={FileText} onClick={printCancellation}>
                    Constancia
                  </Button>
                )}
                <Button variant="secondary" size="sm" leftIcon={QrIcon} onClick={printLabel}>
                  Etiqueta
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={MessageCircle}
                  onClick={() => openWhatsApp(order.client.phone, whatsappText, settings.integrations.whatsappCountry)}
                >
                  WhatsApp
                </Button>
              </div>

              <Button variant="ghost" size="sm" fullWidth leftIcon={Trash2} className="text-danger hover:bg-danger-soft" onClick={removeOrder}>
                Eliminar orden
              </Button>
            </div>
          </div>

          <div className="card p-3.5">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-faint">Accesos rápidos</p>
            <button
              type="button"
              onClick={() => openWhatsApp(order.client.phone, trackingMessage(order, settings), settings.integrations.whatsappCountry)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12px] font-medium text-muted hover:bg-canvas hover:text-ink"
            >
              <MessageCircle className="h-4 w-4" /> Enviar enlace de seguimiento
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(trackingUrlForOrder(order))
                toast.success('Enlace copiado')
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12px] font-medium text-muted hover:bg-canvas hover:text-ink"
            >
              <Copy className="h-4 w-4" /> Copiar enlace de seguimiento
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(equipmentUrl(order.equipmentCode))
                toast.success('Enlace del equipo copiado')
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[12px] font-medium text-muted hover:bg-canvas hover:text-ink"
            >
              <Tag className="h-4 w-4" /> Copiar enlace del equipo
            </button>
          </div>

          <div className="card p-3.5">
            <div className="flex items-center justify-center gap-4">
              <div className="text-center">
                <QrCode value={trackingUrlForOrder(order)} size={92} />
                <p className="mt-1 text-[10px] font-semibold text-muted">Seguimiento</p>
              </div>
              <div className="text-center">
                <QrCode value={equipmentUrl(order.equipmentCode)} size={92} />
                <p className="mt-1 text-[10px] font-semibold text-muted">Equipo</p>
              </div>
            </div>
          </div>
        </aside>
      </div>

      <QuoteModal
        open={quoteOpen}
        onClose={() => setQuoteOpen(false)}
        order={order}
        settings={settings}
        onSaved={() => undefined}
      />
      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancelar servicio"
        description="El ticket se conserva y el folio no se reutiliza."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>
              Volver
            </Button>
            <Button
              variant="danger"
              loading={busy === 'cancel'}
              disabled={!cancelReason.trim()}
              onClick={() => void confirmCancel()}
            >
              Confirmar cancelación
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Motivo de la cancelación" required>
            <Textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Ej. El cliente decide no continuar con la reparación."
            />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {['Cliente desiste', 'No acepta el diagnóstico', 'Ya no quiere reparar', 'No hay repuesto'].map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => setCancelReason(reason)}
                className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[11px] font-semibold text-muted hover:border-danger/30 hover:text-danger"
              >
                {reason}
              </button>
            ))}
          </div>
          <p className="rounded-xl bg-canvas px-3 py-2 text-[11px] leading-relaxed text-muted">
            Si hubo cobro o devolución, regístralo en Caja. La orden quedará cerrada con constancia y el diagnóstico pagado se
            conserva como ingreso.
          </p>
        </div>
      </Modal>
      <Modal
        open={unlockOpen}
        onClose={() => setUnlockOpen(false)}
        title="Habilitar entrega excepcional"
        description="La orden ya superó el plazo de abandono. Registra el motivo antes de permitir la entrega."
        size="sm"
        icon={Truck}
        footer={
          <>
            <Button variant="secondary" onClick={() => setUnlockOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              loading={busy === 'unlock'}
              disabled={!unlockReason.trim()}
              onClick={() => void confirmUnlock()}
            >
              Habilitar entrega
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Motivo de la excepción" required>
            <Textarea
              rows={3}
              value={unlockReason}
              onChange={(e) => setUnlockReason(e.target.value)}
              placeholder="Ej. El cliente se presentó fuera de plazo y se acordó la entrega."
            />
          </Field>
          <p className="rounded-xl bg-canvas px-3 py-2 text-[11px] leading-relaxed text-muted">
            Quedará registrado el usuario, la fecha y el motivo. La entrega se marcará como excepcional después de abandono.
          </p>
        </div>
      </Modal>
      <PaymentModal
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        order={order}
        settings={settings}
        onSaved={() => toast.success('Pago registrado', 'La caja del día se actualizó.')}
      />
      <DeliveryModal
        open={deliveryOpen}
        onClose={() => setDeliveryOpen(false)}
        order={order}
        settings={settings}
        onDelivered={() => {
          toast.success('Entrega registrada', 'Acta disponible para imprimir.')
          setTimeout(async () => {
            const fresh = await getOrder(order.id)
            if (fresh) printActaFor(fresh)
          }, 450)
        }}
      />
      <LiquidationModal
        open={liquidationOpen}
        onClose={() => setLiquidationOpen(false)}
        order={order}
        settings={settings}
        onSaved={() => toast.success('Liquidación registrada')}
      />

      <Modal open={Boolean(photoOpen)} onClose={() => setPhotoOpen(null)} title="Evidencia fotográfica" size="lg">
        {photoOpen && <img src={photoOpen} alt="Evidencia" className="w-full rounded-xl" />}
      </Modal>
    </div>
  )
}

function StatusTimeline({ order }: { order: Order }) {
  const currentIndex = ORDER_STATUS_META[order.status].step
  const flow = ORDER_STATUS_FLOW
  if (order.status === 'cancelado') {
    return (
      <div className="card border-danger/20 p-4">
        <div className="flex items-start gap-2.5">
          <CircleX className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
          <div>
            <p className="text-[12px] font-bold text-danger">Servicio cancelado</p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">
              {order.cancelReason || 'El cliente desistió del servicio.'}
            </p>
            <p className="mt-1 text-[10.5px] text-faint">
              {formatDate(order.cancelledAt || order.updatedAt)} · el folio {order.folio} se conserva.
            </p>
          </div>
        </div>
      </div>
    )
  }
  if (order.status === 'garantia_rechazada') {
    return (
      <div className="card border-danger/20 p-4">
        <div className="flex items-start gap-2.5">
          <CircleX className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
          <div>
            <p className="text-[12px] font-bold text-danger">Garantía rechazada</p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">
              {order.warrantyRejectionReason || 'La marca rechazó la garantía por una causa no cubierta.'}
            </p>
            <p className="mt-1 text-[10.5px] text-faint">
              {formatDate(order.warrantyRejectedAt || order.updatedAt)} · el folio {order.folio} se conserva.
            </p>
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[12px] font-bold text-ink">Progreso del servicio</p>
        <span className="text-[11px] text-faint">{ORDER_STATUS_META[order.status].description}</span>
      </div>
      <div className="flex items-center">
        {flow.map((status, index) => {
          const done = index < currentIndex || order.status === 'entregado'
          const active = status === order.status || (order.status === 'no_reparado' && index === 5)
          return (
            <div key={status} className={cn('flex items-center', index < flow.length - 1 && 'flex-1')}>
              <div className="flex flex-col items-center gap-1">
                <div
                  className={cn(
                    'flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold',
                    active
                      ? 'bg-brand text-brand-ink ring-4 ring-brand-soft'
                      : done
                        ? 'bg-eg text-white'
                        : 'bg-canvas text-faint',
                  )}
                >
                  {done && !active ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}
                </div>
                <span className={cn('hidden text-center text-[9.5px] font-semibold sm:block', active ? 'text-brand' : done ? 'text-ink' : 'text-faint')}>
                  {ORDER_STATUS_META[status].short}
                </span>
              </div>
              {index < flow.length - 1 && <div className={cn('mx-1 h-0.5 flex-1 rounded', index < currentIndex ? 'bg-eg' : 'bg-line')} />}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function StatusActions({
  order,
  busy,
  onChange,
  onDeliver,
  onReview,
}: {
  order: Order
  busy: string | null
  onChange: (status: Order['status'], waitReason?: Order['waitReason']) => void
  onDeliver: () => void
  onReview?: () => void
}) {
  const options: Order['status'][] = ['recibido', 'diagnostico', 'reparacion', 'listo']
  const waitReason = order.waitReason || (order.type === 'FG' && order.diagnosis.decision === 'pending' ? 'approval' : 'part')
  return (
    <div className="space-y-2">
      <p className="text-[10.5px] font-bold uppercase tracking-wider text-faint">Cambiar estado</p>
      <div className="grid grid-cols-2 gap-1.5">
        {options
          .filter((status) => status !== order.status)
          .slice(0, 4)
          .map((status) => (
            <Button
              key={status}
              variant="secondary"
              size="xs"
              loading={busy === `status-${status}-`}
              onClick={() => onChange(status)}
              className="justify-start"
            >
              {ORDER_STATUS_META[status].short}
            </Button>
          ))}
      </div>
      <p className="pt-1 text-[10.5px] font-bold uppercase tracking-wider text-faint">Poner en espera</p>
      <div className="grid grid-cols-2 gap-1.5">
        <Button
          variant={order.status === 'espera' && waitReason === 'approval' ? 'primary' : 'secondary'}
          size="xs"
          loading={busy === 'status-espera-approval'}
          onClick={() => onChange('espera', 'approval')}
          className="justify-start"
        >
          Aprobación
        </Button>
        <Button
          variant={order.status === 'espera' && waitReason === 'part' ? 'primary' : 'secondary'}
          size="xs"
          loading={busy === 'status-espera-part'}
          onClick={() => onChange('espera', 'part')}
          className="justify-start"
        >
          Repuesto
        </Button>
      </div>
      {order.status === 'espera' && (
        <p className="text-[10.5px] text-muted">
          Motivo actual: {waitReason === 'approval' ? 'esperando aprobación' : 'esperando repuesto'}.
        </p>
      )}
      {onReview && order.type === 'EG' && !order.reviewedAt && (order.status === 'recibido' || order.status === 'diagnostico') && (
        <Button
          variant="secondary"
          size="xs"
          loading={busy === 'review-guarantee'}
          onClick={onReview}
          className="w-full justify-start"
        >
          Marcar revisado (EG)
        </Button>
      )}
    </div>
  )
}

// ==================================================================
// QUOTE MODAL
// ==================================================================
function QuoteModal({
  open,
  onClose,
  order,
  settings,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  order: Order
  settings: Settings
  onSaved: () => void
}) {
  const toast = useToast()
  const [items, setItems] = useState<PartItem[]>(order.quote.items)
  const [labor, setLabor] = useState(order.quote.labor)
  const [discount, setDiscount] = useState(order.quote.discount)
  const [agreed, setAgreed] = useState(order.quote.agreedTotal)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setItems(order.quote.items)
    setLabor(order.quote.labor)
    setDiscount(order.quote.discount)
    setAgreed(order.quote.agreedTotal)
  }, [open, order.id])

  const subtotal = round2(partsPriceTotal(items) + labor - discount)
  const cost = partsCostTotal(items)

  const save = async (approve: boolean) => {
    setSaving(true)
    try {
      await saveQuote(order.id, { items, labor, discount, agreedTotal: agreed || subtotal })
      if (approve) {
        await setDiagnosisDecision(order.id, 'accepted', 'Reparación aprobada con cotización.')
      }
      toast.success(approve ? 'Cotización aprobada' : 'Cotización guardada')
      onSaved()
      onClose()
    } catch (error) {
      toast.error('No se pudo guardar', error instanceof Error ? error.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cotización y repuestos"
      description="Define repuestos, mano de obra y el monto total acordado con el cliente."
      size="lg"
      icon={Receipt}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} className="mr-auto">
            Cancelar
          </Button>
          <Button variant="secondary" loading={saving} onClick={() => void save(false)}>
            Guardar
          </Button>
          {order.diagnosis.decision === 'pending' && (
            <Button variant="success" loading={saving} leftIcon={CircleCheck} onClick={() => void save(true)}>
              Guardar y aprobar
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3">
        <div className="space-y-2">
          {items.map((item, index) => (
            <div key={item.id} className="grid gap-2 rounded-xl border border-line p-2.5 sm:grid-cols-[1fr_64px_100px_100px_32px]">
              <Input
                value={item.name}
                placeholder="Repuesto o trabajo"
                onChange={(e) => setItems(items.map((it, i) => (i === index ? { ...it, name: e.target.value } : it)))}
              />
              <Input
                value={item.qty}
                inputMode="decimal"
                onChange={(e) => {
                  const qty = Number(e.target.value.replace(',', '.')) || 0
                  setItems(items.map((it, i) => (i === index ? { ...it, qty } : it)))
                }}
                className="text-center font-mono"
              />
              <MoneyInput value={item.unitCost} onValueChange={(value) => setItems(items.map((it, i) => (i === index ? { ...it, unitCost: value } : it)))} />
              <MoneyInput value={item.unitPrice} onValueChange={(value) => setItems(items.map((it, i) => (i === index ? { ...it, unitPrice: value } : it)))} />
              <IconButton icon={Trash2} label="Quitar" size="sm" onClick={() => setItems(items.filter((_, i) => i !== index))} />
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            leftIcon={Plus}
            onClick={() => setItems([...items, { id: uuid(), name: '', qty: 1, unitCost: 0, unitPrice: 0 }])}
          >
            Agregar repuesto o trabajo
          </Button>
          <p className="text-[10.5px] text-faint">Columnas: descripción · cantidad · costo interno · precio al cliente.</p>
        </div>

        <div className="grid gap-3 rounded-xl bg-canvas p-3 sm:grid-cols-3">
          <Field label="Mano de obra">
            <MoneyInput value={labor} onValueChange={setLabor} />
          </Field>
          <Field label="Descuento">
            <MoneyInput value={discount} onValueChange={setDiscount} />
          </Field>
          <Field label="Total acordado" hint="Editable; si queda en 0 se usa el subtotal.">
            <MoneyInput value={agreed} onValueChange={setAgreed} />
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5 text-[12px]">
          <span className="text-muted">
            Subtotal repuestos + labor: <strong className="font-mono text-ink">{money(subtotal)}</strong>
          </span>
          <span className="text-muted">
            Costo interno: <strong className="font-mono text-ink">{money(cost)}</strong>
          </span>
          <span className="font-semibold text-ink">
            Margen: <strong className="font-mono text-eg">{money((agreed || subtotal) - cost)}</strong>
          </span>
          <button type="button" className="text-[11px] font-semibold text-brand hover:underline" onClick={() => setAgreed(subtotal)}>
            Usar subtotal
          </button>
        </div>

        {order.diagnosis.chargedAtIntake && (
          <div className="rounded-xl bg-fg-soft px-3 py-2.5 text-[11.5px] leading-relaxed text-fg">
            El cliente ya abonó <strong>{money(order.diagnosis.paidAtIntake)}</strong> por diagnóstico. El total acordado lo incluye:
            al entregar solo pagará la diferencia.
          </div>
        )}
      </div>
    </Modal>
  )
}

// ==================================================================
// PAYMENT MODAL
// ==================================================================
function PaymentModal({
  open,
  onClose,
  order,
  settings,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  order: Order
  settings: Settings
  onSaved: () => void
}) {
  const toast = useToast()
  const balance = Math.max(0, orderBalance(order))
  const [amount, setAmount] = useState(balance || orderCharge(order))
  const [method, setMethod] = useState<PaymentMethod>('efectivo')
  const [kind, setKind] = useState<OrderPayment['kind']>(
    order.diagnosis.decision === 'accepted' ? 'reparacion' : order.diagnosis.decision === 'pending' ? 'abono' : 'diagnostico',
  )
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount(Math.max(0, orderBalance(order)) || orderCharge(order))
    setKind(
      order.diagnosis.decision === 'accepted' ? 'reparacion' : order.diagnosis.decision === 'pending' ? 'abono' : 'diagnostico',
    )
    setNote('')
  }, [open, order.id])

  const save = async () => {
    setSaving(true)
    try {
      await addOrderPayment(order.id, { amount, method, kind, note })
      onSaved()
      onClose()
    } catch (error) {
      toast.error('No se pudo registrar', error instanceof Error ? error.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Registrar pago"
      description={`${order.folio} · saldo ${money(balance)}`}
      size="sm"
      icon={Wallet}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={saving} onClick={save} disabled={amount <= 0}>
            Registrar pago
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Monto">
          <MoneyInput value={amount} onValueChange={setAmount} autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Medio de pago">
            <Select
              value={method}
              onValueChange={(value) => setMethod(value as PaymentMethod)}
              options={settings.operation.paymentMethods.filter((m) => m.enabled).map((m) => ({ value: m.id, label: m.label }))}
            />
          </Field>
          <Field label="Concepto">
            <Select
              value={kind}
              onValueChange={(value) => setKind(value as OrderPayment['kind'])}
              options={[
                { value: 'diagnostico', label: 'Diagnóstico' },
                { value: 'reparacion', label: 'Reparación' },
                { value: 'abono', label: 'Abono / adelanto' },
                { value: 'otro', label: 'Otro' },
              ]}
            />
          </Field>
        </div>
        {method === 'yape' && amount > 0 && (
          <div className="rounded-2xl border border-line bg-canvas p-3">
            {settings.operation.yapeQr?.dataUrl ? (
              <div className="flex flex-col items-center gap-3">
                <div className="rounded-2xl border border-line bg-white p-3">
                  <img
                    src={settings.operation.yapeQr.dataUrl}
                    alt="QR de Yape"
                    className="h-44 w-44 object-contain"
                  />
                </div>
                <div className="text-center">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-faint">Pagar con Yape</p>
                  <p className="mt-0.5 font-display text-[26px] font-extrabold text-ink">{money(amount)}</p>
                  <p className="mt-1 text-[11px] text-muted">
                    Saldo antes del pago: {money(balance)}
                    {amount < balance ? ` · Saldo después: ${money(round2(balance - amount))}` : ''}
                  </p>
                </div>
                {settings.operation.yapeQr.holder && (
                  <p className="text-center text-[11px] font-semibold text-muted">{settings.operation.yapeQr.holder}</p>
                )}
                {settings.operation.yapeQr.note && (
                  <p className="text-center text-[11px] leading-relaxed text-muted">{settings.operation.yapeQr.note}</p>
                )}
                <p className="rounded-lg bg-warn-soft px-3 py-2 text-center text-[10.5px] leading-relaxed text-warn">
                  El QR es estático: el cliente debe escribir el monto mostrado. Verifica el abono en Yape antes de registrar el
                  pago.
                </p>
              </div>
            ) : (
              <p className="text-center text-[11.5px] leading-relaxed text-muted">
                No hay un QR de Yape configurado. Ve a Ajustes → Operación → QR de Yape para cargarlo.
              </p>
            )}
          </div>
        )}
        <Field label="Nota" hint="Opcional">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej. pago parcial acordado" />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {[balance, round2(balance / 2)].filter((value) => value > 0).map((value, index) => (
            <button
              key={index}
              type="button"
              onClick={() => setAmount(value)}
              className="rounded-lg border border-line px-2 py-1 text-[11px] font-semibold text-muted hover:text-ink"
            >
              {index === 0 ? 'Saldo total' : 'Mitad'}: {money(value)}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  )
}

// ==================================================================
// DELIVERY MODAL
// ==================================================================
function DeliveryModal({
  open,
  onClose,
  order,
  settings,
  onDelivered,
}: {
  open: boolean
  onClose: () => void
  order: Order
  settings: Settings
  onDelivered: () => void
}) {
  const toast = useToast()
  const isRepair = order.type === 'FG' && order.diagnosis.decision === 'accepted'
  const [deliveredTo, setDeliveredTo] = useState(order.deliveredTo || order.client.name)
  const [observations, setObservations] = useState(order.deliveryObservations || '')
  const [workPerformed, setWorkPerformed] = useState(order.workPerformed || '')
  const [technician, setTechnician] = useState(order.repairTechnician || settings.business.technician)
  const [warrantyDays, setWarrantyDays] = useState(order.warrantyUntil ? warrantyDaysFor(order, settings) : settings.documents.warrantyDaysFg)
  const [signature, setSignature] = useState<string | null>(order.deliverySignatureUrl || null)
  const [signNow, setSignNow] = useState(false)
  const [liquidationAmount, setLiquidationAmount] = useState(order.liquidation?.amount || 0)
  const [liquidationProvider, setLiquidationProvider] = useState(order.liquidation?.provider || order.warrantyInfo?.store || '')
  const [liquidationRef, setLiquidationRef] = useState(order.liquidation?.reference || '')
  const [saving, setSaving] = useState(false)
  const balance = orderBalance(order)
  const alreadyDelivered = order.status === 'entregado'

  useEffect(() => {
    if (!open) return
    setDeliveredTo(order.deliveredTo || order.client.name)
    setObservations(order.deliveryObservations || '')
    setWorkPerformed(order.workPerformed || '')
    setTechnician(order.repairTechnician || settings.business.technician)
    setWarrantyDays(order.warrantyUntil ? warrantyDaysFor(order, settings) : settings.documents.warrantyDaysFg)
    setSignature(order.deliverySignatureUrl || null)
    setSignNow(false)
    setLiquidationAmount(order.liquidation?.amount || 0)
    setLiquidationProvider(order.liquidation?.provider || order.warrantyInfo?.store || '')
    setLiquidationRef(order.liquidation?.reference || '')
  }, [open, order.id])

  const submit = async () => {
    setSaving(true)
    try {
      await deliverOrder(order.id, {
        deliveredTo: deliveredTo.trim() || order.client.name,
        signatureUrl: signNow ? signature : order.deliverySignatureUrl || order.clientSignatureUrl,
        observations,
        workPerformed,
        technician,
        warrantyDays,
        liquidation:
          order.type === 'EG' && liquidationAmount > 0
            ? { amount: liquidationAmount, provider: liquidationProvider, reference: liquidationRef, method: 'transferencia' }
            : null,
      })
      onDelivered()
      onClose()
    } catch (error) {
      toast.error('No se pudo registrar la entrega', error instanceof Error ? error.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={alreadyDelivered ? 'Acta de entrega' : 'Entregar equipo'}
      description={`${order.folio} · ${order.client.name}`}
      size="md"
      icon={Truck}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={saving} onClick={submit} disabled={!deliveredTo.trim()}>
            Confirmar entrega
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {balance > 0 && order.type === 'FG' && (
          <div className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            <p className="text-[11.5px] text-danger">
              Esta orden tiene un saldo de <strong>{money(balance)}</strong>. Puedes entregar con saldo pendiente, pero quedará
              registrado como cuenta por cobrar.
            </p>
          </div>
        )}
        <Field label="Recibido por" required>
          <Input value={deliveredTo} onChange={(e) => setDeliveredTo(e.target.value)} placeholder="Nombre de quien retira" />
        </Field>
        {isRepair && (
          <Field label="Días de garantía" hint="Cubre solo la falla reparada y el repuesto instalado.">
            <Input
              type="number"
              min={0}
              value={warrantyDays}
              onChange={(e) => setWarrantyDays(Number(e.target.value) || 0)}
            />
          </Field>
        )}
        <Field label="Observaciones de entrega">
          <Textarea rows={2} value={observations} onChange={(e) => setObservations(e.target.value)} placeholder="Ej. se entrega probado y con control remoto." />
        </Field>
        <Field
          label="Trabajo técnico realizado"
          hint="Queda en el acta y en el historial del equipo para futuros reingresos."
        >
          <Textarea
            rows={3}
            value={workPerformed}
            onChange={(e) => setWorkPerformed(e.target.value)}
            placeholder="Ej. Se reemplazó la fuente de poder y se probó el encendido."
          />
        </Field>
        <Field label="Técnico responsable">
          <Input value={technician} onChange={(e) => setTechnician(e.target.value)} placeholder={settings.business.technician} />
        </Field>

        <div className="rounded-xl border border-line p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[12px] font-semibold text-ink">Firma de conformidad</p>
              <p className="text-[11px] text-muted">
                {order.deliverySignatureUrl || !signNow ? 'Se usará la firma registrada al ingreso.' : 'Captura la firma al retirar.'}
              </p>
            </div>
            <Button variant="secondary" size="sm" leftIcon={Pencil} onClick={() => setSignNow((v) => !v)}>
              {signNow ? 'Usar firma del ingreso' : 'Firmar ahora'}
            </Button>
          </div>
          {signNow ? (
            <div className="mt-2">
              <SignatureCanvas onChange={setSignature} height={150} label="Firma de entrega" hint="Firma del cliente al retirar el equipo." />
            </div>
          ) : order.clientSignatureUrl ? (
            <img src={order.deliverySignatureUrl || order.clientSignatureUrl} alt="Firma" className="mx-auto mt-2 h-20 object-contain" />
          ) : (
            <p className="mt-2 rounded-lg bg-canvas px-2.5 py-2 text-[11px] text-faint">No hay firma registrada.</p>
          )}
        </div>

        {order.type === 'EG' && (
          <div className="rounded-xl border border-eg/25 bg-eg-soft p-3">
            <p className="text-[12px] font-bold text-eg">Liquidación de garantía (opcional)</p>
            <p className="mb-2 text-[11px] text-eg/80">Monto que reconoce la tienda o el proveedor por la reparación.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Monto">
                <MoneyInput value={liquidationAmount} onValueChange={setLiquidationAmount} />
              </Field>
              <Field label="Proveedor">
                <Input value={liquidationProvider} onChange={(e) => setLiquidationProvider(e.target.value)} placeholder="TCL, tienda⬦" />
              </Field>
              <Field label="Referencia" className="sm:col-span-2">
                <Input value={liquidationRef} onChange={(e) => setLiquidationRef(e.target.value)} placeholder="N.° de caso / liquidación" />
              </Field>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}

// ==================================================================
// LIQUIDATION MODAL
// ==================================================================
function LiquidationModal({
  open,
  onClose,
  order,
  settings,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  order: Order
  settings: Settings
  onSaved: () => void
}) {
  const toast = useToast()
  const [amount, setAmount] = useState(order.liquidation?.amount || 0)
  const [provider, setProvider] = useState(order.liquidation?.provider || order.warrantyInfo?.store || '')
  const [reference, setReference] = useState(order.liquidation?.reference || '')
  const [method, setMethod] = useState<PaymentMethod>('transferencia')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount(order.liquidation?.amount || 0)
    setProvider(order.liquidation?.provider || order.warrantyInfo?.store || '')
    setReference(order.liquidation?.reference || '')
  }, [open, order.id])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Liquidación de garantía"
      description={`${order.folio} · monto reconocido por el proveedor`}
      size="sm"
      icon={Landmark}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={saving}
            onClick={async () => {
              setSaving(true)
              try {
                await registerLiquidation(order.id, { amount, provider, reference, method })
                onSaved()
                onClose()
              } catch (error) {
                toast.error('No se pudo registrar', error instanceof Error ? error.message : undefined)
              } finally {
                setSaving(false)
              }
            }}
            disabled={amount <= 0}
          >
            Registrar ingreso
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Monto de la liquidación">
          <MoneyInput value={amount} onValueChange={setAmount} autoFocus />
        </Field>
        <Field label="Proveedor / tienda">
          <Input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="Ej. TCL Perú" />
        </Field>
        <Field label="Referencia / caso">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N.° de caso" />
        </Field>
        <Field label="Medio de pago">
          <Select
            value={method}
            onValueChange={(value) => setMethod(value as PaymentMethod)}
            options={settings.operation.paymentMethods.filter((m) => m.enabled).map((m) => ({ value: m.id, label: m.label }))}
          />
        </Field>
        <p className="text-[11px] text-faint">Se registrará como ingreso por liquidación en la caja del día.</p>
      </div>
    </Modal>
  )
}


