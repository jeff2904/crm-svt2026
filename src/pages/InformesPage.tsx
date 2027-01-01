import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { FileText, Search } from 'lucide-react'
import { db } from '../lib/db'
import { listTechnicalReports, reportTitle } from '../lib/technical-reports'
import type { TechnicalReport } from '../lib/types'
import { formatDate } from '../lib/utils'
import { Button } from '../components/ui/Button'
import { Badge, EmptyState, PageHeader, SectionCard } from '../components/ui/Misc'
import { Field, Input } from '../components/ui/Field'

export default function InformesPage() {
  const navigate = useNavigate()
  const reports = useLiveQuery(() => listTechnicalReports(), []) ?? []
  const [query, setQuery] = useState('')

  const filtered = reports.filter((report) => {
    const text = `${reportTitle(report)} ${report.clientName} ${report.equipment.brand} ${report.equipment.model} ${report.orderFolio} ${report.reasonLabel}`.toLowerCase()
    return !query.trim() || text.includes(query.toLowerCase())
  })

  return (
    <div className="anim-fade-up">
      <PageHeader
        title="Informes técnicos"
        subtitle="Rechazos de garantía, evidencias y documentos para la marca o el cliente."
        eyebrow="Documentos"
      />
      <SectionCard title="Informes de garantía" icon={FileText}>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end">
          <Field label="Buscar" className="flex-1">
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Número, cliente, equipo, folio o motivo..."
              icon={Search}
            />
          </Field>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={reports.length === 0 ? 'Aún no hay informes' : 'Sin resultados'}
            description={
              reports.length === 0
                ? 'Abre una orden en garantía y pulsa Rechazar garantía para crear el primer informe técnico.'
                : 'Prueba con otro número, cliente o equipo.'
            }
            action={
              reports.length === 0 ? (
                <Button onClick={() => navigate('/ordenes')}>Ver órdenes</Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-2">
            {filtered.map((report) => (
              <ReportRow key={report.id} report={report} onOpen={() => navigate(`/informes/${report.id}`)} onOrder={() => navigate(`/ordenes/${report.orderId}`)} />
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  )
}

function ReportRow({
  report,
  onOpen,
  onOrder,
}: {
  report: TechnicalReport
  onOpen: () => void
  onOrder: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-canvas/40 px-3 py-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
        <FileText className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-mono text-[12px] font-bold text-ink">{reportTitle(report)}</p>
          <Badge tone={report.status === 'final' ? 'success' : 'warn'}>{report.status === 'final' ? 'Finalizado' : 'Borrador'}</Badge>
        </div>
        <p className="mt-0.5 truncate text-[12px] text-muted">
          {report.clientName} · {report.equipment.brand} {report.equipment.model} · {report.reasonLabel}
        </p>
        <p className="mt-0.5 text-[10.5px] text-faint">
          {report.orderFolio} · {formatDate(report.createdAt)}
          {report.reportNumber ? ` · ${report.reportNumber}` : ''}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={onOrder}>
          Ver orden
        </Button>
        <Button size="sm" onClick={onOpen}>
          Abrir informe
        </Button>
      </div>
    </div>
  )
}
