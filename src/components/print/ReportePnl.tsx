import type { Settings } from '../../lib/types'
import type { PnlReport } from '../../lib/reports'
import { formatDateOnly, money } from '../../lib/utils'

export function ReportePnlDoc({
  report,
  settings,
  cashMethods,
  top,
}: {
  report: PnlReport
  settings: Settings
  cashMethods: { method: string; income: number; expense: number; net: number }[]
  top: { name: string; qty: number; revenue: number }[]
}) {
  const accent = settings.branding.brandColor
  const methodLabel = (method: string) =>
    settings.operation.paymentMethods.find((m) => m.id === method)?.label || method
  return (
    <div className="svt-print-sheet" style={{ width: '210mm', minHeight: '285mm', padding: '12mm 14mm', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
      <div style={{ height: '4mm', background: accent, borderRadius: '1mm', marginBottom: '5mm' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8mm' }}>
        <div style={{ display: 'flex', gap: '4mm', alignItems: 'center' }}>
          {settings.branding.showLogoOnTicket && settings.branding.logoDataUrl && (
            <img src={settings.branding.logoDataUrl} alt="" style={{ width: '18mm', height: '18mm', objectFit: 'contain' }} />
          )}
          <div>
            <div className="p-display" style={{ fontSize: '15pt', fontWeight: 800, lineHeight: 1.05 }}>
              {settings.business.name}
            </div>
            <div style={{ fontSize: '7.6pt', color: '#555', marginTop: '0.6mm' }}>
              RUC {settings.business.ruc} · {settings.business.address}, {settings.business.city}
            </div>
            <div style={{ fontSize: '7.6pt', color: '#555' }}>Tel. {settings.business.phone}</div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '7pt', textTransform: 'uppercase', letterSpacing: '0.1em', color: accent, fontWeight: 800 }}>
            Reporte financiero
          </div>
          <div style={{ fontSize: '13pt', fontWeight: 800, marginTop: '1mm' }}>Estado de resultados</div>
          <div style={{ fontSize: '8pt', color: '#555' }}>
            {formatDateOnly(report.from)} — {formatDateOnly(report.to)}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '3mm', marginTop: '6mm' }}>
        {[
          ['Ingresos', report.totalRevenue],
          ['Utilidad bruta', report.grossProfit],
          ['Gastos operativos', report.totalOperatingExpenses],
          ['Utilidad neta', report.netProfit],
        ].map(([label, value], index) => (
          <div
            key={String(label)}
            style={{
              border: '0.3mm solid #ddd',
              borderRadius: '2mm',
              padding: '3mm',
              background: index === 3 ? '#f5f5f5' : '#fafafa',
            }}
          >
            <div style={{ fontSize: '6.8pt', color: '#666', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</div>
            <div className="p-mono" style={{ fontSize: '13pt', fontWeight: 800, marginTop: '1mm' }}>
              {money(Number(value))}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: '6mm', marginTop: '7mm' }}>
        <div>
          <h2 style={{ fontSize: '9pt', textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0, borderBottom: `0.5mm solid ${accent}`, paddingBottom: '1.5mm' }}>
            Ingresos
          </h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '8pt', marginTop: '2mm' }}>
            <tbody>
              {report.revenue.map((line) => (
                <tr key={line.key}>
                  <td style={{ padding: '1.6mm 0', borderBottom: '0.2mm solid #eee' }}>
                    {line.label}
                    <span style={{ color: '#888', fontSize: '7pt' }}> · {line.count}</span>
                  </td>
                  <td className="p-mono" style={{ textAlign: 'right', padding: '1.6mm 0', borderBottom: '0.2mm solid #eee', fontWeight: 600 }}>
                    {money(line.amount)}
                  </td>
                </tr>
              ))}
              <tr>
                <td style={{ padding: '2mm 0', fontWeight: 800 }}>Total ingresos</td>
                <td className="p-mono" style={{ textAlign: 'right', fontWeight: 800 }}>
                  {money(report.totalRevenue)}
                </td>
              </tr>
            </tbody>
          </table>

          <h2 style={{ fontSize: '9pt', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '5mm 0 0', borderBottom: `0.5mm solid ${accent}`, paddingBottom: '1.5mm' }}>
            Costos directos
          </h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '8pt', marginTop: '2mm' }}>
            <tbody>
              {report.directCosts.map((line) => (
                <tr key={line.key}>
                  <td style={{ padding: '1.6mm 0', borderBottom: '0.2mm solid #eee' }}>{line.label}</td>
                  <td className="p-mono" style={{ textAlign: 'right', padding: '1.6mm 0', borderBottom: '0.2mm solid #eee', fontWeight: 600 }}>
                    {money(line.amount)}
                  </td>
                </tr>
              ))}
              <tr>
                <td style={{ padding: '2mm 0', fontWeight: 700 }}>Utilidad bruta</td>
                <td className="p-mono" style={{ textAlign: 'right', fontWeight: 800 }}>
                  {money(report.grossProfit)} ({report.grossMargin}%)
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <h2 style={{ fontSize: '9pt', textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0, borderBottom: `0.5mm solid ${accent}`, paddingBottom: '1.5mm' }}>
            Gastos operativos
          </h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '8pt', marginTop: '2mm' }}>
            <tbody>
              {report.operatingExpenses.length === 0 && (
                <tr>
                  <td style={{ padding: '2mm 0', color: '#777' }}>Sin gastos registrados.</td>
                </tr>
              )}
              {report.operatingExpenses.map((line) => (
                <tr key={line.key}>
                  <td style={{ padding: '1.6mm 0', borderBottom: '0.2mm solid #eee' }}>{line.label}</td>
                  <td className="p-mono" style={{ textAlign: 'right', padding: '1.6mm 0', borderBottom: '0.2mm solid #eee', fontWeight: 600 }}>
                    {money(line.amount)}
                  </td>
                </tr>
              ))}
              <tr>
                <td style={{ padding: '2mm 0', fontWeight: 700 }}>Total gastos</td>
                <td className="p-mono" style={{ textAlign: 'right', fontWeight: 800 }}>
                  {money(report.totalOperatingExpenses)}
                </td>
              </tr>
              <tr>
                <td style={{ padding: '2.5mm 0', fontWeight: 800, fontSize: '9pt', borderTop: '0.4mm solid #111' }}>Utilidad neta</td>
                <td
                  className="p-mono"
                  style={{ textAlign: 'right', fontWeight: 800, fontSize: '9pt', borderTop: '0.4mm solid #111', color: report.netProfit >= 0 ? '#047857' : '#b91c1c' }}
                >
                  {money(report.netProfit)} ({report.netMargin}%)
                </td>
              </tr>
            </tbody>
          </table>

          <h2 style={{ fontSize: '9pt', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '5mm 0 0', borderBottom: `0.5mm solid ${accent}`, paddingBottom: '1.5mm' }}>
            Caja por medio de pago
          </h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '7.6pt', marginTop: '2mm' }}>
            <tbody>
              {cashMethods.map((row) => (
                <tr key={row.method}>
                  <td style={{ padding: '1.4mm 0', borderBottom: '0.2mm solid #eee' }}>{methodLabel(row.method)}</td>
                  <td className="p-mono" style={{ textAlign: 'right', padding: '1.4mm 0', borderBottom: '0.2mm solid #eee' }}>
                    {money(row.net)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ marginTop: '4mm', background: '#f6f7fa', borderRadius: '2mm', padding: '3mm', fontSize: '7.4pt', color: '#444', lineHeight: 1.5 }}>
            <strong>Nota:</strong> los ingresos se reconocen al cierre de la orden (entregado o no reparado). El diagnóstico
            aplicado a una reparación no se duplica. Las compras de repuestos ({money(report.purchaseMemo)}) se muestran como
            salida de caja y no como costo del período.
          </div>
        </div>
      </div>

      {top.length > 0 && (
        <div style={{ marginTop: '7mm' }}>
          <h2 style={{ fontSize: '9pt', textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0, borderBottom: `0.5mm solid ${accent}`, paddingBottom: '1.5mm' }}>
            Productos más vendidos
          </h2>
          <div style={{ display: 'flex', gap: '6mm', marginTop: '2mm', fontSize: '8pt' }}>
            {top.map((item) => (
              <div key={item.name} style={{ flex: 1, borderLeft: `0.8mm solid ${accent}`, paddingLeft: '2.5mm' }}>
                <div style={{ fontWeight: 700 }}>{item.name}</div>
                <div style={{ color: '#666' }}>
                  {item.qty} u. · <span className="p-mono">{money(item.revenue)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ marginTop: 'auto', borderTop: '0.25mm solid #ddd', paddingTop: '2mm', display: 'flex', justifyContent: 'space-between', fontSize: '6.8pt', color: '#888' }}>
        <span>
          {settings.business.name} · RUC {settings.business.ruc}
        </span>
        <span>Reporte generado localmente · {settings.business.city}</span>
      </div>
    </div>
  )
}
