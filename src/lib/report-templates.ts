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

const DIAGNOSTICO_GENERAL = 'DIAGNÓSTICO DE {{tipo_equipo_mayus}}'

export const DEFAULT_REPORT_REASONS: ReportReasonTemplate[] = [
  {
    id: 'liquido_extraño',
    label: 'Ingreso de líquido extraño',
    subject: DIAGNOSTICO_GENERAL,
    diagnosis: [
      '{{tipo_equipo}} enciende, pero no muestra imagen correctamente / se aprecian manchas o alteraciones en la pantalla.',
      'Se realizó la inspección visual, encontrando evidencia de líquido en la parte interior del equipo y el chasis.',
      'Evidencia de contacto con líquido extraño, con presencia de manchas y/o olor característico.',
    ].join('\n'),
    conclusions: [
      '1. El {{tipo_equipo}} presenta {{falla_reportada}}, ocasionada por el ingreso de líquido extraño en su interior.',
      '2. Se aprecia evidencia de humedad en el interior de la pantalla, cerca de los componentes electrónicos (COF\'S).',
      '3. Se observa líquido en la parte interna del marco y chasis del equipo.',
      '4. Oxidación en componentes internos a causa del ingreso de líquido extraño.',
      '5. Esta falla no se hubiese generado si el equipo no tuviese contacto con líquidos.',
      '6. El ingreso de líquido en el panel generó corto circuito en las conexiones internas, provocando la falla de imagen.',
      '7. Cuando el líquido o la humedad entra en contacto con una pantalla LED, puede filtrarse en los componentes eléctricos y provocar cortocircuitos y daños. Esto puede hacer que la pantalla funcione mal, parpadee o se apague por completo.',
      '8. Según las condiciones de garantía del fabricante, la falla que presenta el equipo no se encuentra cubierta por la garantía.',
    ].join('\n'),
  },
  {
    id: 'liquido_extraño_no_visible',
    label: 'Líquido extraño no visible (olor y oxidación)',
    subject: DIAGNOSTICO_GENERAL,
    diagnosis: [
      '{{tipo_equipo}} presenta {{falla_reportada}}.',
      'No se observa líquido libre en la superficie del equipo.',
      'Al revisar el interior del marco se percibe olor penetrante y persistente.',
      'Se aprecia oxidación verdosa mínima en la parte interna del marco.',
      'La pantalla presenta manchas circulares y líneas.',
      'Se observa pérdida de imagen.',
      'El conjunto de evidencias es compatible con ingreso de líquido o humedad en el interior del equipo.',
    ].join('\n'),
    conclusions: [
      '1. La falla de imagen se encuentra asociada a humedad/líquido en el interior del equipo.',
      '2. No se observa líquido libre, pero se aprecia oxidación verdosa incipiente en el interior del marco, olor penetrante persistente y manchas circulares/líneas en la pantalla.',
      '3. La oxidación verdosa, aunque mínima, constituye evidencia de contacto con humedad o líquido.',
      '4. Según las condiciones de garantía del fabricante, la falla no se encuentra cubierta por la garantía por ingreso de líquido extraño.',
    ].join('\n'),
  },
  {
    id: 'humedad',
    label: 'Humedad',
    subject: DIAGNOSTICO_GENERAL,
    diagnosis: [
      'Se realizó la inspección interna, encontrando oxidación en pistas, conectores y/o componentes electrónicos.',
      'Se observan manchas verdosas/blanquecinas y corrosión características de exposición prolongada a humedad ambiental.',
      'Evidencia de daño gradual por condiciones de instalación o ambiente inadecuadas, ajenas a un defecto de fabricación.',
    ].join('\n'),
    conclusions: [
      '1. El {{tipo_equipo}} presenta {{falla_reportada}}, ocasionada por la exposición prolongada a humedad ambiental.',
      '2. Se observan pistas de circuito y conectores afectados por corrosión, lo que compromete el funcionamiento del equipo.',
      '3. Este tipo de daño es progresivo y está asociado a las condiciones del ambiente donde se instaló o almacenó el equipo, no a un defecto de fabricación.',
      '4. Esta falla no se hubiese generado si el equipo se hubiese instalado en un ambiente seco y ventilado.',
      '5. Según las condiciones de garantía del fabricante, la falla que presenta el equipo no se encuentra cubierta por la garantía.',
    ].join('\n'),
  },
  {
    id: 'pantalla_rota',
    label: 'Pantalla rota',
    subject: DIAGNOSTICO_GENERAL,
    diagnosis: [
      '{{tipo_equipo}} enciende, se aprecian fisuras, roturas y/o manchas de presión en la superficie del panel.',
      'Se realizó la inspección visual, encontrando evidencia de daño físico por impacto en el panel de visualización.',
      'Evidencia de fractura por impacto de origen mecánico externo, sin señales de defecto de fabricación.',
    ].join('\n'),
    conclusions: [
      '1. El {{tipo_equipo}} presenta {{falla_reportada}}, ocasionada por un impacto de origen mecánico externo.',
      '2. Se aprecian fisuras y líneas de propagación de rotura características de un golpe o presión sobre la pantalla.',
      '3. No se evidencian defectos de fabricación asociados al daño encontrado.',
      '4. Esta falla no se hubiese generado si el equipo no hubiese sufrido un golpe o presión externa.',
      '5. El daño físico en el panel impide la visualización correcta de la imagen.',
      '6. Según las condiciones de garantía del fabricante, la falla que presenta el equipo no se encuentra cubierta por la garantía.',
    ].join('\n'),
  },
  {
    id: 'danio_fisico',
    label: 'Daño físico',
    subject: DIAGNOSTICO_GENERAL,
    diagnosis: [
      'Se aprecian golpes, abolladuras y/o fisuras en el gabinete, marco o base del equipo.',
      'Se realizó la inspección visual, encontrando piezas plásticas o metálicas deformadas, rotas o desprendidas por impacto.',
      'Evidencia de daño de origen mecánico externo, sin relación con un defecto de fabricación.',
    ].join('\n'),
    conclusions: [
      '1. El {{tipo_equipo}} presenta {{falla_reportada}}, ocasionada por un golpe o caída de origen externo.',
      '2. Se observan deformaciones y/o roturas en el gabinete compatibles con impacto mecánico.',
      '3. No se evidencian defectos de fabricación asociados al daño encontrado.',
      '4. Esta falla no se hubiese generado si el equipo no hubiese sufrido un golpe, caída o presión externa.',
      '5. Según las condiciones de garantía del fabricante, la falla que presenta el equipo no se encuentra cubierta por la garantía.',
    ].join('\n'),
  },
  {
    id: 'oxidacion',
    label: 'Oxidación / corrosión',
    subject: DIAGNOSTICO_GENERAL,
    diagnosis: [
      'Se realizó la inspección interna, encontrando oxidación y corrosión en pistas, conectores y/o componentes electrónicos.',
      'Se observan manchas verdosas/blanquecinas y corrosión características de exposición a humedad o líquido.',
      'Evidencia de daño progresivo, ajeno a un defecto de fabricación.',
    ].join('\n'),
    conclusions: [
      '1. El {{tipo_equipo}} presenta {{falla_reportada}}, ocasionada por oxidación y corrosión de componentes internos.',
      '2. Se observan pistas de circuito y conectores afectados por corrosión.',
      '3. Este tipo de daño es progresivo y está asociado a la exposición a humedad o líquido.',
      '4. Según las condiciones de garantía del fabricante, la falla no se encuentra cubierta por la garantía.',
    ].join('\n'),
  },
  {
    id: 'intervencion_terceros',
    label: 'Intervención de terceros',
    subject: DIAGNOSTICO_GENERAL,
    diagnosis: [
      'Se realizó la inspección del equipo, encontrando el sello de garantía violado, ausente o alterado.',
      'Se observan tornillos, clips o componentes internos con señales de haber sido manipulados previamente.',
      'Evidencia de intervención técnica no autorizada por el servicio técnico oficial de la marca.',
    ].join('\n'),
    conclusions: [
      '1. El {{tipo_equipo}} presenta {{falla_reportada}} y señales de manipulación o reparación previa por personal no autorizado.',
      '2. El sello de garantía se encuentra violado, roto o alterado, condición que anula la cobertura del fabricante.',
      '3. No es posible determinar con certeza el origen de la falla actual debido a la intervención previa detectada.',
      '4. Según las condiciones de garantía del fabricante, la falla que presenta el equipo no se encuentra cubierta por la garantía.',
    ].join('\n'),
  },
  {
    id: 'sobretension',
    label: 'Sobretensión / descarga eléctrica',
    subject: DIAGNOSTICO_GENERAL,
    diagnosis: [
      'El equipo no enciende o presenta olor y/o marcas de quemado en la fuente de alimentación y/o placa base.',
      'Se realizó la inspección interna, encontrando componentes electrónicos quemados, carbonizados o con marcas de arco eléctrico.',
      'Evidencia de daño compatible con una sobretensión o descarga eléctrica externa al equipo.',
    ].join('\n'),
    conclusions: [
      '1. El {{tipo_equipo}} presenta {{falla_reportada}} y componentes quemados a causa de una sobretensión eléctrica ajena al equipo.',
      '2. Se observan marcas de quemado y carbonización en la fuente de alimentación y/o placa base.',
      '3. Este tipo de daño es propio de una variación de voltaje externa (descarga eléctrica, falla en la instalación o ausencia de protección eléctrica) y no de un defecto de fabricación.',
      '4. Esta falla no se hubiese generado si el equipo hubiese estado protegido ante variaciones de tensión de la red eléctrica.',
      '5. Según las condiciones de garantía del fabricante, la falla que presenta el equipo no se encuentra cubierta por la garantía.',
    ].join('\n'),
  },
  {
    id: 'roedores',
    label: 'Roedores / insectos',
    subject: DIAGNOSTICO_GENERAL,
    diagnosis: [
      'Se realizó la apertura del equipo, encontrando cables, conectores y/o componentes roídos o dañados.',
      'Se observan restos orgánicos, excremento y/o nido compatibles con la presencia de roedores o insectos en el interior.',
      'Evidencia de daño ocasionado por un agente externo ajeno al funcionamiento normal del equipo.',
    ].join('\n'),
    conclusions: [
      '1. El {{tipo_equipo}} presenta {{falla_reportada}} y daño ocasionado por el ingreso de roedores o insectos en su interior.',
      '2. Se observan cables y/o componentes roídos que interrumpen el correcto funcionamiento del equipo.',
      '3. Este tipo de daño es de origen externo y no corresponde a un defecto de fabricación.',
      '4. Esta falla no se hubiese generado si el equipo se hubiese mantenido en un ambiente adecuado y protegido.',
      '5. Según las condiciones de garantía del fabricante, la falla que presenta el equipo no se encuentra cubierta por la garantía.',
    ].join('\n'),
  },
  {
    id: 'otro',
    label: 'Otro',
    subject: DIAGNOSTICO_GENERAL,
    diagnosis: [
      'Se realizó la inspección del equipo y se encontró evidencia relacionada con {{falla_reportada}}.',
      'La causa técnica identificada no corresponde a un defecto de fabricación.',
      'El daño observado es ajeno al funcionamiento normal del equipo.',
    ].join('\n'),
    conclusions: [
      '1. El {{tipo_equipo}} presenta {{falla_reportada}}, asociada a una causa técnica no cubierta por la garantía.',
      '2. La evidencia técnica respalda el rechazo de garantía por la causa indicada.',
      '3. Según las condiciones de garantía del fabricante, la falla no se encuentra cubierta por la garantía.',
    ].join('\n'),
  },
]
