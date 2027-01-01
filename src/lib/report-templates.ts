import type { ReportBrandTemplate, ReportReasonTemplate } from './types'

export const DEFAULT_REPORT_OBJECTIVES =
  'SERVITEC R&J E.I.R.L. quiere ser reconocida como una empresa líder en el sector electrónico, a través de productos y servicios de alta calidad y con un excelente capital humano, basados en prácticas empresariales responsables en todas las operaciones.'

export const DEFAULT_REPORT_REFERENCE = 'Manual de usuario y certificado de garantía del producto.'

export const DEFAULT_REPORT_BRANDS: ReportBrandTemplate[] = [
  {
    id: 'tcl',
    name: 'TCL PERÚ',
    addressee: 'TCL PERÚ',
    footer: 'Taller Autorizado TCL PERÚ',
    objectives: DEFAULT_REPORT_OBJECTIVES,
  },
  {
    id: 'iffalcon',
    name: 'IFFALCON',
    addressee: 'IFFALCON',
    footer: 'Taller Autorizado IFFALCON',
    objectives: DEFAULT_REPORT_OBJECTIVES,
  },
]

export const DEFAULT_REPORT_REASONS: ReportReasonTemplate[] = [
  {
    id: 'humedad',
    label: 'Humedad',
    subject: 'Diagnóstico de {{tipo_equipo}} – rechazo de garantía por humedad',
    diagnosis:
      '• El equipo ingresa por {{falla_reportada}}.\n• Se aprecia evidencia de humedad en {{zona_afectada}}.\n• Se observa oxidación/corrosión en {{componentes_afectados}}.\n• La falla es compatible con exposición prolongada a humedad.\n• La humedad pudo ingresar por {{posible_origen}}, afectando {{componentes}} y generando {{falla}}.',
    conclusions:
      '1. El equipo presenta {{falla}} asociada a la presencia de humedad en su interior.\n2. Se aprecia evidencia de oxidación/corrosión compatible con contacto con líquido o humedad.\n3. La falla no se habría generado sin contacto con humedad.\n4. De acuerdo con las condiciones de garantía indicadas en el manual de usuario y el certificado de garantía del producto, la falla no se encuentra cubierta por la garantía por humedad.\n5. Se recomienda {{recomendacion_cliente}}.',
  },
  {
    id: 'liquido_extraño',
    label: 'Ingreso de líquido extraño',
    subject: 'Diagnóstico de {{tipo_equipo}} – rechazo de garantía por ingreso de líquido extraño',
    diagnosis:
      '• El equipo ingresa por {{falla_reportada}}.\n• Se observa residuo de líquido en {{zona_afectada}}.\n• Se aprecia corrosión/oxidación en {{componentes_afectados}}.\n• La evidencia es compatible con ingreso de líquido extraño al equipo.\n• El líquido pudo generar cortocircuito en {{componentes}} y provocar {{falla}}.',
    conclusions:
      '1. El equipo presenta {{falla}} asociada al ingreso de líquido extraño.\n2. Se aprecia evidencia de corrosión en {{componentes}}.\n3. La falla no se habría generado sin contacto con líquido.\n4. Según las condiciones de garantía del fabricante, la falla no se encuentra cubierta por la garantía por ingreso de líquido extraño.',
  },
  {
    id: 'liquido_extraño_no_visible',
    label: 'Líquido extraño no visible (olor y oxidación)',
    subject: 'Diagnóstico de {{tipo_equipo}} – rechazo de garantía por ingreso de líquido extraño',
    diagnosis:
      '• El equipo ingresa por {{falla_reportada}}.\n• No se observa líquido libre en la superficie del equipo.\n• Al revisar el interior del marco se percibe olor penetrante y persistente.\n• Se aprecia oxidación verdosa mínima en la parte interna del marco.\n• La pantalla presenta manchas circulares y líneas.\n• Se observa pérdida de imagen.\n• El conjunto de evidencias es compatible con ingreso de líquido o humedad en el interior del equipo.',
    conclusions:
      '1. La falla de imagen se encuentra asociada a humedad/líquido en el interior del equipo.\n2. No se observa líquido libre, pero se aprecia oxidación verdosa incipiente en el interior del marco, olor penetrante persistente y manchas circulares/líneas en la pantalla.\n3. La oxidación verdosa, aunque mínima, constituye evidencia de contacto con humedad o líquido.\n4. Según las condiciones de garantía del fabricante, la falla no se encuentra cubierta por la garantía por ingreso de líquido extraño.',
  },
  {
    id: 'pantalla_rota',
    label: 'Pantalla rota',
    subject: 'Diagnóstico de {{tipo_equipo}} – rechazo de garantía por daño en pantalla',
    diagnosis:
      '• El equipo ingresa por {{falla_reportada}}.\n• Se observa fractura/astillado/impacto en la pantalla en {{zona_afectada}}.\n• Se aprecia daño físico en {{componentes_afectados}}.\n• No se observa evidencia de falla de fabricación en la pantalla.\n• El daño es compatible con impacto o presión externa.',
    conclusions:
      '1. La pantalla presenta daño físico visible.\n2. El daño es compatible con impacto, caída o presión externa.\n3. Según las condiciones de garantía del fabricante, el daño físico de la pantalla no se encuentra cubierto por la garantía.\n4. Se recomienda {{recomendacion_cliente}}.',
  },
  {
    id: 'danio_fisico',
    label: 'Daño físico',
    subject: 'Diagnóstico de {{tipo_equipo}} – rechazo de garantía por daño físico',
    diagnosis:
      '• Se observa golpe/deformación/rotura en {{zona_afectada}}.\n• El daño es compatible con caída, impacto o manipulación externa.\n• Se aprecia afectación en {{componentes_afectados}}.\n• No se observa evidencia de falla de fabricación.',
    conclusions:
      '1. El equipo presenta daño físico visible.\n2. El daño es compatible con un evento externo.\n3. Según las condiciones de garantía del fabricante, el daño físico no se encuentra cubierto por la garantía.',
  },
  {
    id: 'oxidacion',
    label: 'Oxidación / corrosión',
    subject: 'Diagnóstico de {{tipo_equipo}} – rechazo de garantía por oxidación/corrosión',
    diagnosis:
      '• Se observa oxidación/corrosión en {{componentes_afectados}}.\n• La corrosión afecta {{zonas}} y explica {{falla}}.\n• La evidencia es compatible con exposición a humedad o líquido.\n• No se observa evidencia de falla de fabricación.',
    conclusions:
      '1. El equipo presenta oxidación/corrosión visible.\n2. La corrosión es compatible con ingreso de humedad o líquido.\n3. Según las condiciones de garantía del fabricante, la falla no se encuentra cubierta por la garantía.',
  },
  {
    id: 'intervencion_terceros',
    label: 'Intervención de terceros',
    subject: 'Diagnóstico de {{tipo_equipo}} – rechazo de garantía por intervención de terceros',
    diagnosis:
      '• Se observan signos de apertura en {{zona_afectada}}.\n• Se aprecia manipulación de tornillos/sellos/componentes.\n• Se observa reparación o reemplazo previo en {{componentes}}.\n• La manipulación no corresponde al servicio autorizado.',
    conclusions:
      '1. El equipo presenta evidencia de manipulación por terceros.\n2. La intervención no autorizada generó o agravó la falla.\n3. Según las condiciones de garantía del fabricante, la intervención de terceros no se encuentra cubierta por la garantía.',
  },
  {
    id: 'otro',
    label: 'Otro',
    subject: 'Diagnóstico de {{tipo_equipo}} – rechazo de garantía',
    diagnosis: '{{descripcion_motivo}}',
    conclusions: '{{conclusion_tecnica}}',
  },
]
