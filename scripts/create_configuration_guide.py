from pathlib import Path

from docx import Document
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "Guia_Configuracion_SERVITEC_RJ.docx"
ICON = ROOT / "public" / "icons" / "icon-192.png"
SHORT_IMG = ROOT / "docs" / "screens" / "125-short-react-page.png"
TICKET_IMG = ROOT / "docs" / "screens" / "126-public-ticket.png"
ABANDON_IMG = ROOT / "docs" / "screens" / "127-ticket-abandoned.png"
EXCEPTION_IMG = ROOT / "docs" / "screens" / "128-abandonment-unlock.png"

BRAND = "4F46E5"
BRAND_LIGHT = "EEF0FF"
INK = "111827"
MUTED = "4B5563"
LINE = "D6D9E8"
SOFT = "F6F7FB"
WARN = "FFF7E6"
WARN_LINE = "E5A100"
DANGER = "FEF2F2"
DANGER_LINE = "DC2626"
SUCCESS = "ECFDF5"
SUCCESS_LINE = "059669"


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=80, start=100, bottom=80, end=100):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for m, v in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{m}"))
        if node is None:
            node = OxmlElement(f"w:{m}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(v))
        node.set(qn("w:type"), "dxa")


def set_table_borders(table, color=LINE, size="4", inside=True):
    tbl = table._tbl
    tbl_pr = tbl.tblPr
    borders = tbl_pr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)
    edges = ["top", "left", "bottom", "right"]
    if inside:
        edges += ["insideH", "insideV"]
    for edge in edges:
        node = borders.find(qn(f"w:{edge}"))
        if node is None:
            node = OxmlElement(f"w:{edge}")
            borders.append(node)
        node.set(qn("w:val"), "single")
        node.set(qn("w:sz"), size)
        node.set(qn("w:space"), "0")
        node.set(qn("w:color"), color)


def clear_table_borders(table):
    tbl = table._tbl
    tbl_pr = tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        node = OxmlElement(f"w:{edge}")
        node.set(qn("w:val"), "nil")
        borders.append(node)
    tbl_pr.append(borders)


def set_col_widths(table, widths):
    for row in table.rows:
        for i, width in enumerate(widths):
            if i < len(row.cells):
                row.cells[i].width = width


def add_field(paragraph, field):
    run = paragraph.add_run()
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = f" {field} "
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run._r.append(fld_begin)
    run._r.append(instr)
    run._r.append(fld_sep)
    run._r.append(fld_end)


def add_caption(doc, text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(text)
    r.italic = True
    r.font.size = Pt(8.5)
    r.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)
    p.paragraph_format.space_after = Pt(10)


def add_page_break():
    doc.add_page_break()


def add_heading(doc, text, level=1):
    p = doc.add_heading(text, level=level)
    p.paragraph_format.keep_with_next = True
    return p


def add_para(doc, text, bold_prefix=None, style=None, space_after=6):
    p = doc.add_paragraph(style=style)
    if bold_prefix:
        p.add_run(bold_prefix).bold = True
    p.add_run(text)
    p.paragraph_format.space_after = Pt(space_after)
    return p


def add_step(doc, number, text):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.28)
    p.paragraph_format.first_line_indent = Inches(-0.28)
    p.paragraph_format.space_after = Pt(5)
    r = p.add_run(f"{number}.")
    r.bold = True
    r.font.color.rgb = RGBColor(0x4F, 0x46, 0xE5)
    p.add_run(" " + text)
    return p


def add_bullets(doc, items, level=0):
    for item in items:
        p = doc.add_paragraph(style="List Bullet" if level == 0 else "List Bullet 2")
        p.add_run(item)
        p.paragraph_format.space_after = Pt(3)


def add_code(doc, lines, caption=None):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(table, color="E1E4EF", size="4")
    cell = table.cell(0, 0)
    set_cell_shading(cell, "F7F8FC")
    set_cell_margins(cell, top=100, bottom=100, start=140, end=140)
    for i, line in enumerate(lines.strip("\n").split("\n")):
        p = cell.paragraphs[0] if i == 0 else cell.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.0
        r = p.add_run(line if line else " ")
        r.font.name = "Consolas"
        r.font.size = Pt(8.2)
        r.font.color.rgb = RGBColor(0x1F, 0x29, 0x37)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
    if caption:
        add_caption(doc, caption)


def add_callout(doc, title, text, kind="info"):
    colors = {
        "info": (BRAND_LIGHT, BRAND),
        "warn": (WARN, WARN_LINE),
        "danger": (DANGER, DANGER_LINE),
        "success": (SUCCESS, SUCCESS_LINE),
    }
    fill, border = colors[kind]
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(table, color=fill, size="6")
    cell = table.cell(0, 0)
    set_cell_shading(cell, fill)
    set_cell_margins(cell, top=120, bottom=120, start=150, end=150)
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(title)
    r.bold = True
    r.font.size = Pt(9.5)
    r.font.color.rgb = RGBColor.from_string(border)
    p2 = cell.add_paragraph()
    p2.paragraph_format.space_after = Pt(0)
    r2 = p2.add_run(text)
    r2.font.size = Pt(9.2)
    r2.font.color.rgb = RGBColor(0x37, 0x41, 0x51)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)


def add_table(doc, headers, rows, widths=None, font_size=8.8):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table, color=LINE, size="4")
    hdr = table.rows[0]
    for i, text in enumerate(headers):
        cell = hdr.cells[i]
        set_cell_shading(cell, BRAND)
        set_cell_margins(cell, top=80, bottom=80, start=80, end=80)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(str(text))
        r.bold = True
        r.font.size = Pt(font_size)
        r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
    for row_idx, row in enumerate(rows):
        cells = table.add_row().cells
        for i, text in enumerate(row):
            cell = cells[i]
            if row_idx % 2 == 1:
                set_cell_shading(cell, "FAFAFD")
            set_cell_margins(cell, top=70, bottom=70, start=80, end=80)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(str(text))
            r.font.size = Pt(font_size)
    if widths:
        set_col_widths(table, widths)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return table


def add_image(doc, path, width=Inches(6.2), caption=None):
    if not path.exists():
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(3)
    p.add_run().add_picture(str(path), width=width)
    if caption:
        add_caption(doc, caption)


def add_checklist(doc, items):
    for item in items:
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.28)
        p.paragraph_format.first_line_indent = Inches(-0.28)
        p.paragraph_format.space_after = Pt(3)
        r = p.add_run("☐  ")
        r.font.size = Pt(10)
        r.font.color.rgb = RGBColor(0x4F, 0x46, 0xE5)
        p.add_run(item)


doc = Document()
doc.core_properties.title = "SERVITEC R&J — Guía de configuración y puesta en producción"
doc.core_properties.subject = "Configuración de la PWA, Supabase y Netlify"
doc.core_properties.author = "SERVITEC R&J"
doc.core_properties.keywords = "SERVITEC, Supabase, Netlify, PWA, taller, configuración"

section = doc.sections[0]
section.page_width = Cm(21.0)
section.page_height = Cm(29.7)
section.top_margin = Cm(2.0)
section.bottom_margin = Cm(1.8)
section.left_margin = Cm(2.0)
section.right_margin = Cm(2.0)
section.header_distance = Cm(1.0)
section.footer_distance = Cm(0.9)
section.different_first_page_header_footer = True

styles = doc.styles
normal = styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(10.5)
normal.font.color.rgb = RGBColor(0x1F, 0x29, 0x37)
normal.paragraph_format.line_spacing = 1.12
normal.paragraph_format.space_after = Pt(6)

for style_name, size, color in [
    ("Heading 1", 19, BRAND),
    ("Heading 2", 13.5, "1F2937"),
    ("Heading 3", 11.5, BRAND),
]:
    st = styles[style_name]
    st.font.name = "Calibri"
    st.font.size = Pt(size)
    st.font.bold = True
    st.font.color.rgb = RGBColor.from_string(color)
    st.paragraph_format.keep_with_next = True
    st.paragraph_format.space_before = Pt(14 if style_name == "Heading 1" else 10)
    st.paragraph_format.space_after = Pt(5)

# Header (not on cover)
header = section.header
hp = header.paragraphs[0]
hp.paragraph_format.tab_stops.clear_all()
hp.paragraph_format.tab_stops.add_tab_stop(Inches(6.6), WD_TAB_ALIGNMENT.RIGHT)
r = hp.add_run("SERVITEC R&J")
r.bold = True
r.font.size = Pt(8.5)
r.font.color.rgb = RGBColor(0x4F, 0x46, 0xE5)
hp.add_run("\tGuía de configuración · Documento interno").font.size = Pt(8)
for run in hp.runs:
    if run.text != "SERVITEC R&J":
        run.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)
hp.paragraph_format.space_after = Pt(0)

# Footer
footer = section.footer
fp = footer.paragraphs[0]
fp.paragraph_format.tab_stops.clear_all()
fp.paragraph_format.tab_stops.add_tab_stop(Inches(6.6), WD_TAB_ALIGNMENT.RIGHT)
r = fp.add_run("Versión 1.0 · Diciembre 2026")
r.font.size = Pt(8)
r.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)
fp.add_run("\tPágina ").font.size = Pt(8)
add_field(fp, "PAGE")
fp.add_run(" de ").font.size = Pt(8)
add_field(fp, "NUMPAGES")
for run in fp.runs:
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)

# ---------------------------------------------------------------------------
# COVER
# ---------------------------------------------------------------------------
bar = doc.add_table(rows=1, cols=1)
bar.alignment = WD_TABLE_ALIGNMENT.CENTER
clear_table_borders(bar)
bar_cell = bar.cell(0, 0)
set_cell_shading(bar_cell, BRAND)
set_cell_margins(bar_cell, top=0, bottom=0, start=0, end=0)
bar_cell.paragraphs[0].paragraph_format.space_after = Pt(0)
bar_cell.paragraphs[0].add_run(" ").font.size = Pt(4)

for _ in range(3):
    doc.add_paragraph()

if ICON.exists():
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(ICON), width=Inches(1.05))

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_before = Pt(18)
r = p.add_run("SERVITEC R&J")
r.bold = True
r.font.size = Pt(31)
r.font.color.rgb = RGBColor.from_string(BRAND)

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_before = Pt(8)
r = p.add_run("Guía de configuración\ny puesta en producción")
r.bold = True
r.font.size = Pt(23)
r.font.color.rgb = RGBColor(0x11, 0x18, 0x27)

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run("Aplicación PWA de gestión de taller  ·  Supabase  ·  Netlify")
r.font.size = Pt(12)
r.font.color.rgb = RGBColor(0x4B, 0x55, 0x63)

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_before = Pt(28)
r = p.add_run("Versión 1.0  ·  Diciembre 2026")
r.font.size = Pt(11)
r.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)

doc.add_paragraph()
add_callout(
    doc,
    "Qué contiene esta guía",
    "Preparación del proyecto, creación y configuración de Supabase, publicación en Netlify con Functions, "
    "primer arranque de la PWA, integración de la nube, enlaces de seguimiento, ticket público con PDF, "
    "respaldo, seguridad y una lista de verificación para salir a producción.",
    "info",
)

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run("Documento de uso interno del taller. No contiene claves ni contraseñas reales.")
r.italic = True
r.font.size = Pt(9)
r.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)

doc.add_page_break()

# ---------------------------------------------------------------------------
# CONTENTS / QUICK START
# ---------------------------------------------------------------------------
add_heading(doc, "Contenido", 1)
add_para(doc, "Esta guía está pensada para seguirse de principio a fin. Las secciones de Supabase y Netlify se hacen una sola vez; las de la aplicación se repiten solo si cambias de dispositivo o de proyecto.")

add_table(
    doc,
    ["Parte", "Qué resuelve"],
    [
        ["Parte I — Preparación", "Requisitos, cuentas, proyecto local y conceptos importantes."],
        ["Parte II — Supabase", "Proyecto, schema.sql, autenticación, credenciales y limpieza de datos de prueba."],
        ["Parte III — Netlify", "GitHub, sitio, variables de entorno, Functions, redirecciones y despliegue."],
        ["Parte IV — Aplicación", "Primer arranque, datos del taller, marca, Supabase, enlaces, ticket, DNI/RUC, impresión y PWA."],
        ["Parte V — Producción", "Datos limpios, respaldo, seguridad, mantenimiento, checklist y solución de problemas."],
        ["Anexos", "Comandos, variables, rutas, funciones SQL y consultas de verificación."],
    ],
    widths=[Inches(1.75), Inches(4.9)],
)

add_heading(doc, "Ruta rápida de puesta en marcha", 2)
add_code(
    doc,
    """GitHub ──────► Netlify ──────► PWA en HTTPS
                    │
                    ├── Functions: track, ticket, decolecta
                    ├── Variables: SUPABASE_URL, SUPABASE_ANON_KEY
                    └── Redirecciones: /s/CODIGO, /t/CODIGO

App PWA ◄──── sincronización ────► Supabase
Cliente ───► /s/CODIGO · /t/CODIGO ───► Functions ───► Supabase""",
)
add_para(doc, "La app funciona en modo local aunque Supabase no esté configurado. La nube es necesaria para sincronizar dispositivos y para que los enlaces públicos /s/ y /t/ funcionen desde un teléfono externo.")

add_callout(
    doc,
    "Tres reglas antes de empezar",
    "1) Nunca uses la clave service_role de Supabase en la app, en Netlify ni en GitHub. "
    "2) Netlify Drop no publica Functions: para /s/ y /t/ debes usar Git o Netlify CLI. "
    "3) Si vas a limpiar datos de prueba, primero respalda y resetea los datos locales de todos los dispositivos; de lo contrario un navegador abierto puede volver a subir datos viejos.",
    "warn",
)

doc.add_page_break()

# ---------------------------------------------------------------------------
# PART I
# ---------------------------------------------------------------------------
add_heading(doc, "Parte I — Preparación", 1)
add_heading(doc, "1. Antes de empezar", 2)

add_heading(doc, "1.1 Cuentas y servicios", 3)
add_table(
    doc,
    ["Servicio", "Para qué", "Qué necesitas"],
    [
        ["GitHub", "Guardar el código y activar auto-deploy en Netlify.", "Cuenta y repositorio (privado o público). El repo debe incluir el proyecto y netlify.toml."],
        ["Supabase", "Sincronizar dispositivos, resolver /s/ y /t/, guardar datos en la nube y autenticar.", "Proyecto Supabase y una contraseña de base de datos. Usa un proyecto para producción."],
        ["Netlify", "Publicar la PWA y ejecutar las Functions serverless.", "Sitio conectado a GitHub o desplegado por Netlify CLI. Drop no sirve para Functions."],
        ["Decolecta (opcional)", "Autocompletar DNI y RUC.", "API key de Decolecta. Puedes usar consulta directa o el proxy incluido."],
        ["Dominio (opcional)", "URL profesional para el taller.", "Dominio apuntado a Netlify. También puedes usar https://crm-svt.netlify.app."],
    ],
    widths=[Inches(1.35), Inches(2.5), Inches(2.8)],
)

add_heading(doc, "1.2 Requisitos del equipo", 3)
add_bullets(
    doc,
    [
        "Node.js 22 LTS y npm. No uses pnpm en este proyecto: el repositorio está bloqueado con package-lock.json.",
        "Git para Windows (o GitHub Desktop) y acceso a PowerShell.",
        "Conexión a internet para acceder a Supabase, Netlify y GitHub.",
        "Dominio con HTTPS si usarás dominio propio. HTTPS es obligatorio para instalar la PWA y usar cámara/firma.",
    ],
)

add_heading(doc, "1.3 Conceptos que debes tener claros", 3)
add_table(
    doc,
    ["Concepto", "Significado"],
    [
        ["App local-first", "Los datos se guardan primero en IndexedDB del navegador. Sin internet la app sigue funcionando. La nube es un espejo."],
        ["Cuenta del taller en la nube", "Cuenta de Supabase Auth (correo y contraseña) que identifica al taller en todos los dispositivos. Es la recuperación principal."],
        ["PIN local", "Clave de 4 a 6 dígitos que desbloquea un dispositivo ya autorizado y permite trabajar sin internet. No es la contraseña de la cuenta."],
        ["Cuenta local heredada", "Cuenta antigua guardada solo en un dispositivo. Sigue sirviendo en ese equipo; puede migrarse a la cuenta del taller para usar un PIN local."],
        ["Dispositivo vinculado", "Teléfono o PC autorizado desde Ajustes → Dispositivos mediante un QR temporal. Tiene rol Administrador o Técnico y puede revocarse."],
        ["Cuenta de Supabase", "Usuario de Authentication que autentica la cuenta del taller. Ya no es solo para sincronizar: también es la identidad principal de acceso."],
        ["Taller / shop", "Registro de la nube que agrupa datos, dispositivos y contadores. Se crea al conectar Supabase por primera vez."],
        ["publicCode", "Código corto de 8 caracteres por orden. Se usa para /s/CODIGO y /t/CODIGO."],
        ["ticketToken / trackingToken", "El enlace largo usa un token largo con ?sb=...; los enlaces cortos modernos usan publicCode. No los confundas."],
        ["Functions", "Código serverless de Netlify: track.mjs, ticket.mjs y decolecta.mjs. No se publican con Netlify Drop."],
        ["RLS", "Row Level Security de Supabase: cada cuenta solo accede a los datos de su taller."],
        ["Service worker", "Caché de la PWA. Debe actualizarse después de cada despliegue; si la app quedó abierta en una ruta pública antigua, puede servir código viejo."],
    ],
    widths=[Inches(1.6), Inches(5.05)],
)

add_heading(doc, "1.4 Orden recomendado", 3)
add_step(doc, 1, "Crear el proyecto Supabase y ejecutar schema.sql.")
add_step(doc, 2, "Configurar autenticación por correo, activar Anonymous Sign-Ins y copiar credenciales públicas.")
add_step(doc, 3, "Subir el proyecto a GitHub, crear el sitio en Netlify y configurar variables, incluidas VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.")
add_step(doc, 4, "Desplegar la PWA con Functions y verificar que el sitio abra por la raíz.")
add_step(doc, 5, "Conectar el primer dispositivo con la cuenta del taller y crear el PIN local. Solo en una instalación sin nube se crea la cuenta local heredada.")
add_step(doc, 6, "Configurar el taller, la marca, los documentos y los correlativos.")
add_step(doc, 7, "En Ajustes → Dispositivos, vincular otros equipos por QR con rol Administrador o Técnico.")
add_step(doc, 8, "Configurar ShortLinkBase, DNI/RUC y probar /s/, /t/ y PDF.")
add_step(doc, 9, "Instalar la PWA, probar offline, respaldar y cerrar la salida a producción.")

add_heading(doc, "2. Preparar el proyecto local", 2)
add_para(doc, "Estos pasos permiten verificar que el proyecto compila antes de publicarlo. Si solo vas a actualizar el sitio existente, salta al paso 2.3.")
add_heading(doc, "2.1 Instalar dependencias", 3)
add_code(doc, """cd "C:\\Users\\Frankie\\Documents\\CRM SVT2026"
node -v
npm -v
npm install
npm run typecheck
npm run build""")
add_bullets(
    doc,
    [
        "Debe terminar sin errores de TypeScript.",
        "El build genera la carpeta dist/. No la subas a GitHub: Netlify la genera.",
        "No subas node_modules/ ni pnpm-lock.yaml. El repo usa package-lock.json y npm.",
    ],
)

add_heading(doc, "2.2 Probar en local", 3)
add_code(doc, """npm run dev""")
add_bullets(
    doc,
    [
        "Abre http://localhost:5173 en el navegador.",
        "Los datos locales de http://localhost:5173 son independientes de los de https://crm-svt.netlify.app. No los mezcles.",
        "En local puedes probar la interfaz, pero las Functions de /s/ y /t/ solo existen en Netlify. Para probar esos enlaces usa el sitio desplegado.",
        "Los QR impresos con localhost no funcionarán en producción.",
    ],
)

add_heading(doc, "2.3 Si vienes de una versión anterior", 3)
add_bullets(
    doc,
    [
        "Ejecuta npm install para incorporar dependencias nuevas (por ejemplo jsPDF).",
        "Vuelve a ejecutar supabase/schema.sql completo; es idempotente y actualiza las funciones.",
        "Vuelve a desplegar en Netlify con Functions.",
        "Actualiza el service worker: cierra y abre la PWA, o en PC usa DevTools → Application → Service Workers → Unregister y recarga.",
    ],
)

add_page_break()

# ---------------------------------------------------------------------------
# PART II - SUPABASE
# ---------------------------------------------------------------------------
add_heading(doc, "Parte II — Supabase", 1)
add_callout(
    doc,
    "Antes de crear el proyecto",
    "Recomendado para producción: un proyecto Supabase nuevo y limpio. Si reutilizas un proyecto de pruebas, revisa la sección 6 antes de conectar datos reales.",
    "info",
)

add_heading(doc, "3. Crear el proyecto", 2)
add_step(doc, 1, "Entra a https://supabase.com e inicia sesión.")
add_step(doc, 2, "Pulsa New project.")
add_step(doc, 3, "Nombre: servitec-rj (o el nombre de tu taller).")
add_step(doc, 4, "Región: South America (São Paulo) es la más cercana a Perú, salvo que prefieras otra.")
add_step(doc, 5, "Escribe una contraseña de base de datos segura y guárdala en un gestor de contraseñas. La app no usa esa contraseña; es para administración de Supabase.")
add_step(doc, 6, "Espera a que termine el aprovisionamiento.")
add_step(doc, 7, "Anota la URL del proyecto: https://TU-PROYECTO.supabase.co.")

add_heading(doc, "4. Ejecutar el esquema SQL", 2)
add_para(doc, "El archivo supabase/schema.sql crea tablas, índices, políticas RLS, funciones públicas y la publicación Realtime. Es idempotente: puedes volver a ejecutarlo después de cada actualización.")
add_step(doc, 1, "En Supabase, abre SQL Editor → New query.")
add_step(doc, 2, "Copia TODO el contenido de supabase/schema.sql. También puedes descargarlo desde la app en Ajustes → Integraciones → Descargar SQL.")
add_step(doc, 3, "Pega el contenido y pulsa Run.")
add_step(doc, 4, "Revisa que no quede ningún error en la pestaña de resultados.")
add_step(doc, 5, "Ve a Table Editor y verifica que existan shops, shop_members, sync_rows y shop_counters.")
add_callout(
    doc,
    "No ejecutes solo un fragmento",
    "Ejecuta el archivo completo. Si el esquema ya existía, vuelve a ejecutarlo completo para crear las funciones nuevas de seguimiento y ticket.",
    "warn",
)

add_heading(doc, "4.1 Comprobar tablas y funciones", 3)
add_code(
    doc,
    """select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('shops', 'shop_members', 'sync_rows', 'shop_counters')
order by table_name;

select proname
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in (
    'get_or_create_shop', 'public_track', 'public_track_code',
    'public_ticket_code', 'public_ticket_verify',
    'claim_folio', 'sync_rows_lww_guard'
  )
order by proname;""",
    "Consultas de verificación en SQL Editor.",
)

add_heading(doc, "4.2 Funciones que crea el esquema", 3)
add_table(
    doc,
    ["Función", "Uso"],
    [
        ["get_or_create_shop", "Vincula la cuenta de Supabase con su taller y devuelve el shop_id."],
        ["public_track", "Seguimiento público usando el trackingToken largo."],
        ["public_track_code", "Seguimiento público usando publicCode de 8 caracteres."],
        ["public_ticket_code", "Ticket Carta vigente o estado de abandono/entrega/cancelación."],
        ["public_ticket_verify", "Valida DNI o RUC antes de descargar el PDF."],
        ["claim_folio", "Reserva un correlativo atómico para evitar folios duplicados entre dispositivos."],
        ["sync_rows_lww_guard", "Trigger que evita que datos viejos pisen cambios más nuevos."],
    ],
    widths=[Inches(2.0), Inches(4.65)],
)

add_heading(doc, "4.3 RLS, Realtime y seguridad", 3)
add_bullets(
    doc,
    [
        "El script activa RLS en las tablas y crea las políticas para que cada usuario vea solo su taller.",
        "No desactives RLS. No uses la clave service_role en el navegador, en Netlify ni en GitHub.",
        "La función public_track_code y public_ticket_code son SECURITY DEFINER y devuelven solo los datos previstos; están autorizadas para anon.",
        "Verifica en Database → Publications que sync_rows esté en la publicación Realtime. El script intenta agregarlo automáticamente.",
        "Si el SQL Editor muestra un error, no continúes con el despliegue: hay que corregirlo primero.",
    ],
)

add_heading(doc, "5. Autenticación y credenciales", 2)
add_heading(doc, "5.1 Habilitar correo", 3)
add_step(doc, 1, "Ve a Authentication → Sign In / Providers → Email.")
add_step(doc, 2, "Activa Email provider.")
add_step(doc, 3, "Recomendado en producción: deja Confirm email activado. Si lo desactivas para pruebas, vuelve a activarlo antes de abrir al público.")
add_step(doc, 4, "En Authentication → URL Configuration, coloca la URL final del sitio en Site URL. Ejemplo: https://crm-svt.netlify.app.")
add_step(doc, 5, "No se usan OAuth ni enlaces mágicos. La configuración de Site URL sirve para correos de confirmación y recuperación.")
add_step(doc, 6, "Activa Authentication → Sign In / Providers → Anonymous Sign-Ins. Lo necesitan los dispositivos vinculados por QR.")

add_heading(doc, "5.2 Crear el usuario del taller", 3)
add_bullets(
    doc,
    [
        "Para un proyecto nuevo, crea una sola vez la cuenta del taller desde Ajustes → Integraciones → Supabase → Crear cuenta o desde Authentication → Users → Add user.",
        "Si Confirm email está activo, confirma el correo antes de iniciar sesión.",
        "Usa la misma cuenta del taller en todos los dispositivos: en un dispositivo nuevo elige Mi cuenta. No necesitas crear una cuenta distinta por celular.",
        "Al entrar, la app pide un PIN local de 4 a 6 dígitos para desbloquear ese dispositivo y trabajar sin internet.",
        "Los técnicos pueden entrar por QR desde Ajustes → Dispositivos, con rol Técnico. No se comparte la contraseña del administrador.",
    ],
)

add_heading(doc, "5.3 Obtener la URL y la anon key", 3)
add_para(doc, "En Project Settings → API (o API Keys, según la versión de Supabase):")
add_table(
    doc,
    ["Dato", "Dónde se ve", "Dónde se usa"],
    [
        ["Project URL", "Project Settings → API → Project URL.", "App (Ajustes → Integraciones → Supabase) y Netlify (SUPABASE_URL)."],
        ["anon public / publishable key", "Project Settings → API Keys → anon public o publishable.", "App y Netlify (SUPABASE_ANON_KEY). Es una clave pública; la seguridad real está en RLS."],
        ["service_role / secret key", "Project Settings → API Keys → service_role o secret.", "NUNCA en la app, en GitHub ni en Netlify para este flujo."],
        ["Contraseña de base de datos", "La elegiste al crear el proyecto.", "Solo administración de Supabase; no se usa en la app."],
    ],
    widths=[Inches(1.55), Inches(2.5), Inches(2.6)],
)
add_callout(
    doc,
    "No confundas las cuentas",
    "La cuenta del taller en Supabase es la identidad principal. El PIN local solo desbloquea un dispositivo autorizado. La antigua cuenta local de administrador sigue funcionando en equipos anteriores, pero ya no es necesaria para un dispositivo nuevo.",
    "info",
)

add_heading(doc, "5.4 Acceso en dispositivos nuevos y QR", 3)
add_step(doc, 1, "En el hosting, declara VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY y vuelve a desplegar. La anon key es pública; la seguridad real está en RLS.")
add_step(doc, 2, "En el dispositivo nuevo elige Mi cuenta e inicia sesión con el correo del taller; la app descarga datos y pide el PIN local.")
add_step(doc, 3, "Para vincular sin contraseña, en un dispositivo autorizado entra a Ajustes → Dispositivos, elige rol Administrador o Técnico y pulsa Generar QR.")
add_step(doc, 4, "En el dispositivo nuevo elige Vincular dispositivo, escanea el QR y define su PIN local. El QR vence en 10 minutos y sirve una sola vez.")
add_step(doc, 5, "El administrador puede ver los dispositivos vinculados y revocar su acceso desde la misma pantalla.")
add_bullets(
    doc,
    [
        "El QR no contiene la contraseña del administrador; contiene una invitación temporal.",
        "El técnico no puede entrar a ajustes, ventas, caja, inventario ni reportes financieros.",
        "Revocar un dispositivo impide su siguiente sincronización; si estaba sin internet, puede conservar datos locales hasta que vuelva a conectarse.",
    ],
)
add_step(doc, 6, "Si ya tenías un proyecto Supabase anterior, ejecuta solo supabase/migrations/20270102_access_devices_roles.sql (o vuelve a ejecutar schema.sql completo, que ya lo incluye).")

add_heading(doc, "6. Limpiar datos de prueba (opcional)", 2)
add_para(doc, "Si el proyecto Supabase actual tiene datos de pruebas y quieres empezar producción limpia, tienes dos caminos. El más seguro es crear un proyecto Supabase nuevo y ejecutar schema.sql. Si reutilizas el proyecto actual, sigue estas reglas.")
add_heading(doc, "6.1 Opción recomendada: proyecto nuevo", 3)
add_step(doc, 1, "Crea un proyecto Supabase nuevo para producción.")
add_step(doc, 2, "Ejecuta schema.sql completo.")
add_step(doc, 3, "En todos los dispositivos, en la app, descarga un respaldo si lo necesitas y luego Ajustes → Datos y respaldo → Zona de riesgo → ELIMINAR.")
add_step(doc, 4, "Configura la app con la URL y anon key del proyecto nuevo.")
add_step(doc, 5, "Configura Netlify con SUPABASE_URL y SUPABASE_ANON_KEY del proyecto nuevo y vuelve a desplegar.")
add_step(doc, 6, "Crea la cuenta de Supabase del taller y sincroniza. Los usuarios de prueba del proyecto viejo quedan aparte.")

add_heading(doc, "6.2 Opción con el proyecto actual", 3)
add_callout(
    doc,
    "Orden crítico",
    "Primero respalda. Después cierra todas las pestañas de la app y resetea los datos locales de cada dispositivo. Solo entonces ejecuta el SQL. Si un navegador sigue conectado con el shopId anterior, puede recrear el taller o volver a subir datos después de la limpieza.",
    "danger",
)
add_step(doc, 1, "Descarga un respaldo JSON desde la app en cada dispositivo importante.")
add_step(doc, 2, "En todos los dispositivos: Ajustes → Datos y respaldo → Zona de riesgo → ELIMINAR. Escribe ELIMINAR para confirmar.")
add_step(doc, 3, "Cierra las pestañas de la app y confirma que no haya otra PWA abierta.")
add_step(doc, 4, "En Supabase → SQL Editor ejecuta:")
add_code(
    doc,
    """begin;

delete from public.shop_counters;
delete from public.sync_rows;
delete from public.shop_members;
delete from public.shops;

commit;""",
    "Limpieza de todos los talleres y sus datos sincronizados. No borra auth.users.",
)
add_step(doc, 5, "Verifica los conteos:")
add_code(
    doc,
    """select 'shops' as tabla, count(*) as registros from public.shops
union all select 'shop_members', count(*) from public.shop_members
union all select 'sync_rows', count(*) from public.sync_rows
union all select 'shop_counters', count(*) from public.shop_counters;""",
)
add_step(doc, 6, "Los usuarios de Authentication permanecen. Si quieres eliminarlos, hazlo desde Authentication → Users, no con SQL manual.")
add_step(doc, 7, "Vuelve a la app, configura de nuevo la URL/key y la cuenta del taller, y sincroniza.")
add_callout(
    doc,
    "Recuerda qué borra cada cosa",
    "El reset local de la app borra datos y configuración de ESE navegador, pero no toca Supabase. La limpieza SQL borra la nube, pero no borra IndexedDB de los navegadores. Se necesitan las dos cosas para una puesta en marcha limpia.",
    "warn",
)

add_page_break()

# ---------------------------------------------------------------------------
# PART III - NETLIFY
# ---------------------------------------------------------------------------
add_heading(doc, "Parte III — Netlify", 1)
add_callout(
    doc,
    "Netlify Drop no publica Functions",
    "El sitio debe desplegarse con GitHub (auto-deploy) o con Netlify CLI. Si publicas solo la carpeta dist con Drop, /s/CODIGO y /t/CODIGO no podrán consultar Supabase. Para producción usa Git o CLI.",
    "danger",
)

add_heading(doc, "7. Preparar GitHub", 2)
add_heading(doc, "7.1 Subir el proyecto", 3)
add_code(
    doc,
    """git status
git add .
git commit -m "Configuración de producción"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/TU-REPO.git
git push -u origin main""",
)
add_bullets(
    doc,
    [
        "Si el repositorio ya existe, usa git clone y trabaja sobre esa copia.",
        "Verifica que .gitignore excluya node_modules/ y dist/. No subas dependencias ni compilaciones.",
        "No subas pnpm-lock.yaml. Si existe, elimínalo con git rm pnpm-lock.yaml.",
        "No subas claves de Supabase, Decolecta ni contraseñas. No hay archivo .env necesario en el repo.",
        "El repo puede ser privado. Netlify accede a él con tu autorización de GitHub.",
    ],
)

add_heading(doc, "7.2 Comprobar antes de subir", 3)
add_code(
    doc,
    """npm run typecheck
npm run build
git status""",
)
add_para(doc, "No deberías ver claves ni archivos .env en la lista de cambios. El archivo package-lock.json sí debe estar versionado.")

add_heading(doc, "8. Crear el sitio en Netlify", 2)
add_heading(doc, "8.1 Importar desde GitHub", 3)
add_step(doc, 1, "Entra a https://app.netlify.com e inicia sesión.")
add_step(doc, 2, "Pulsa Add new site → Import an existing project.")
add_step(doc, 3, "Elige GitHub y autoriza el repositorio.")
add_step(doc, 4, "Selecciona el repositorio del proyecto.")
add_step(doc, 5, "Rama: main.")
add_step(doc, 6, "Netlify leerá netlify.toml. Comprueba que aparezca: Build command npm run build, Publish directory dist, Functions directory netlify/functions y Node 22.")
add_step(doc, 7, "Pulsa Deploy site.")

add_heading(doc, "8.2 Nombre y dominio", 3)
add_bullets(
    doc,
    [
        "Site configuration → General → Change site name para fijar un nombre estable, por ejemplo crm-svt.",
        "La URL temporal será https://crm-svt.netlify.app. Si cambias el nombre, la URL cambia y debes actualizar Site URL en Supabase, ShortLinkBase y los QR impresos.",
        "Para dominio propio: Domain management → Add a domain. Configura el DNS que indique Netlify y espera el certificado HTTPS.",
        "El dominio final debe ser HTTPS. No uses http:// en producción.",
        "Netlify Drop no es suficiente si necesitas /s/ y /t/.",
    ],
)

add_heading(doc, "8.3 Configuración de build esperada", 3)
add_table(
    doc,
    ["Ajuste", "Valor"],
    [
        ["Build command", "npm run build"],
        ["Publish directory", "dist"],
        ["Functions directory", "netlify/functions"],
        ["Node version", "22 (definido en netlify.toml)"],
        ["Base directory", "raíz del proyecto"],
        ["Archivo de configuración", "netlify.toml"],
    ],
    widths=[Inches(2.0), Inches(4.65)],
)
add_para(doc, "No hace falta configurar VITE_SUPABASE_URL ni VITE_SUPABASE_ANON_KEY. La app obtiene la configuración de Supabase desde Ajustes → Integraciones, no de variables de build. Las variables de Netlify son para las Functions.")

add_heading(doc, "9. Variables de entorno", 2)
add_para(doc, "Ve a Site configuration → Environment variables. Agrega cada variable con su valor exacto. En Scopes selecciona All deploy contexts o, como mínimo, Production y Functions.")
add_table(
    doc,
    ["Variable", "Obligatoria", "Uso"],
    [
        ["SUPABASE_URL", "Sí, para /s/ y /t/", "URL del proyecto Supabase, por ejemplo https://TU-PROYECTO.supabase.co. Debe ser el mismo proyecto que usa la app."],
        ["SUPABASE_ANON_KEY", "Sí, para /s/ y /t/", "anon public o publishable key del mismo proyecto. Nunca service_role."],
        ["DECOLECTA_API_KEY", "Solo si usas el proxy de Decolecta", "API key de Decolecta; queda en el servidor y no en el navegador."],
        ["ALLOWED_ORIGIN", "Opcional", "Origen exacto de tu sitio, por ejemplo https://crm-svt.netlify.app, sin / final. Restringe CORS del proxy."],
    ],
    widths=[Inches(1.85), Inches(1.55), Inches(3.25)],
)
add_callout(
    doc,
    "Las variables no son las mismas que los ajustes de la app",
    "En Netlify SUPABASE_URL y SUPABASE_ANON_KEY sirven a las Functions. En la app, la URL y la anon key se pegan en Ajustes → Integraciones → Supabase. No pongas VITE_ delante de estas variables para este proyecto. Si cambias una variable en Netlify, vuelve a desplegar.",
    "warn",
)

add_heading(doc, "9.1 Configurar por Netlify CLI (alternativa)", 3)
add_code(
    doc,
    """npm install -g netlify-cli
netlify login
netlify link
netlify env:set SUPABASE_URL "https://TU-PROYECTO.supabase.co"
netlify env:set SUPABASE_ANON_KEY "TU-ANON-KEY"
netlify env:set DECOLECTA_API_KEY "TU-API-KEY"
netlify env:set ALLOWED_ORIGIN "https://TU-DOMINIO"
netlify env:list""",
)
add_para(doc, "Si netlify no se reconoce en PowerShell, cierra y abre la terminal, o usa npx netlify-cli. Después de cambiar variables, despliega de nuevo.")

add_heading(doc, "10. Functions y redirecciones", 2)
add_para(doc, "El proyecto ya incluye las Functions y las reglas de netlify.toml. No las muevas dentro de dist.")
add_table(
    doc,
    ["Archivo / ruta", "Qué hace"],
    [
        ["netlify/functions/track.mjs", "API JSON de seguimiento. /s/CODIGO abre la app React y consulta esta función."],
        ["netlify/functions/ticket.mjs", "API del ticket público: devuelve el ticket vigente o el estado de abandono y valida DNI/RUC."],
        ["netlify/functions/decolecta.mjs", "Proxy opcional para DNI/RUC. Usa DECOLECTA_API_KEY desde Netlify."],
        ["netlify.toml → /s/:code", "Redirige internamente a index.html; la app detecta la ruta y muestra la misma pantalla React de seguimiento."],
        ["netlify.toml → /t/:code", "Redirige internamente a index.html; la app muestra el ticket público."],
        ["netlify.toml → sw.js", "Cabecera no-cache para que la PWA reciba actualizaciones."],
        ["netlify.toml → /assets/*", "Cache agresivo para archivos con hash."],
    ],
    widths=[Inches(2.0), Inches(4.65)],
)
add_bullets(
    doc,
    [
        "La carpeta netlify/ debe estar en la raíz del proyecto, al mismo nivel que package.json, dist y netlify.toml. No la copies dentro de dist.",
        "Netlify ejecuta las Functions con Node 22. El bundler del proyecto es esbuild.",
        "Las Functions leen las variables de entorno configuradas en Netlify, no las de la app.",
        "El service worker excluye /s/ y /t/ del fallback de navegación. Si la PWA quedó abierta en una ruta /s/ antigua, actualiza el service worker.",
    ],
)

add_heading(doc, "10.1 Comprobar las funciones después de desplegar", 3)
add_code(
    doc,
    """https://TU-DOMINIO/.netlify/functions/track?code=CODIGO
https://TU-DOMINIO/.netlify/functions/ticket?code=CODIGO
https://TU-DOMINIO/.netlify/functions/decolecta?tipo=dni&numero=DNI""",
)
add_bullets(
    doc,
    [
        "track debe responder JSON (o la página HTML de respaldo si se abre sin format=json).",
        "ticket debe responder JSON con el ticket o el estado de abandono.",
        "decolecta debe responder JSON con nombres/razón social.",
        "Si el ticket devuelve 404, el código no existe o la orden no está sincronizada. Si devuelve 500, falta configuración. Si devuelve 502, falla Supabase o la función SQL.",
        "No uses estas URLs para el cliente; usa /s/CODIGO y /t/CODIGO.",
    ],
)

add_heading(doc, "11. Desplegar y verificar", 2)
add_heading(doc, "11.1 Desplegar por Git", 3)
add_code(
    doc,
    """git status
git add .
git commit -m "Cambios de producción"
git push origin main""",
)
add_para(doc, "Netlify se dispara automáticamente si la integración está activa. Revisa Deploys: el deploy debe quedar Published y su hash debe coincidir con tu último commit.")
add_heading(doc, "11.2 Desplegar por Netlify CLI", 3)
add_code(
    doc,
    """npm run build
netlify deploy --prod --dir=dist --functions=netlify/functions""",
)
add_para(doc, "La opción --functions es importante. Si publicas solo dist, las rutas /s/ y /t/ no tendrán API.")
add_heading(doc, "11.3 Checklist de verificación del deploy", 3)
add_checklist(
    doc,
    [
        "El sitio abre en https://TU-DOMINIO/ (la raíz), no en /s/ ni /t/.",
        "En Deploys aparece Published y el commit correcto.",
        "En Functions aparecen track, ticket y, si usas proxy, decolecta.",
        "El service worker se actualizó: cierra y vuelve a abrir la PWA, o usa DevTools → Application → Service Workers → Unregister y recarga.",
        "Los archivos netlify/functions/*.mjs no están dentro de dist.",
        "No hay claves en GitHub ni en el repo.",
    ],
)

add_page_break()

# ---------------------------------------------------------------------------
# PART IV - APPLICATION
# ---------------------------------------------------------------------------
add_heading(doc, "Parte IV — Configuración de la aplicación", 1)
add_heading(doc, "12. Primer arranque", 2)
add_step(doc, 1, "Abre https://TU-DOMINIO/ (la raíz). No uses /s/ ni /t/ para administrar.")
add_step(doc, 2, "Con la conexión fija de Supabase declarada, elige Mi cuenta e inicia sesión con el correo del taller. En una instalación sin nube, crea la cuenta local heredada y guarda su código de recuperación.")
add_step(doc, 3, "Crea el PIN local de 4 a 6 dígitos que se pedirá para desbloquear este dispositivo.")
add_step(doc, 4, "Configura el bloqueo por inactividad en Ajustes → Seguridad (15 minutos por defecto).")
add_step(doc, 5, "Instala la PWA con el icono de instalación de Chrome/Edge o “Agregar a pantalla de inicio” en el celular.")
add_step(doc, 6, "Comprueba que la app abra sin conexión después de una primera carga completa.")
add_callout(
    doc,
    "Datos por origen",
    "El IndexedDB de https://TU-DOMINIO/ es independiente del IndexedDB de localhost u otro dominio. Antes de publicar, exporta un respaldo JSON de localhost y restáuralo en producción si necesitas los datos. Los tickets impresos con localhost no sirven en producción.",
    "warn",
)
add_para(doc, "La cuenta del taller y los datos se sincronizan. Cada dispositivo que se autoriza guarda solo su propio PIN local; no se crea una cuenta nueva por celular. Los técnicos se vinculan desde Ajustes → Dispositivos con rol Técnico.")

add_heading(doc, "13. Datos del taller y marca", 2)
add_para(doc, "Ve a Ajustes. Completa en este orden:")
add_table(
    doc,
    ["Sección", "Qué configurar", "Recomendación"],
    [
        ["Datos del taller", "Nombre, RUC, dirección, ciudad, teléfono, WhatsApp, correo, horario, técnico y web.", "Usa los datos reales de SERVITEC R&J: RUC 20610365885, Ricardo Palma 672, Iquitos, WhatsApp 923835011."],
        ["Marca", "Logo, sello, colores de marca/EG/FG, tema claro/oscuro/automático y tema por temporada.", "Carga logos con fondo transparente o blanco. Los documentos impresos usan tema neutral."],
        ["Operación", "Marcas, tipos de equipo, accesorios, medios de pago, QR estático de Yape, tarifa de diagnóstico, días de garantía y días de abandono.", "Abandono: 30 días calendario. Revisa la tarifa de diagnóstico FG y la garantía antes de emitir tickets."],
        ["Alertas", "Plazos por días hábiles, feriados del Perú y días de abandono.", "La alerta de abandono aparece 7 días antes. Sábados, domingos y feriados no cuentan como hábiles."],
        ["Correlativos", "Prefijo, año, siguiente número y dígitos para EG, FG, EQ y V.", "Si vienes de papel o Excel, coloca el siguiente número real. El sistema no renumerará folios ya emitidos."],
        ["Documentos", "Términos del ticket, nota legal, nota de abandono, firma, pie de ticket y formatos.", "Revisa el texto con tu contador o abogado. Las órdenes nuevas guardan una copia de los términos; las antiguas no tienen ticket público."],
        ["Seguridad", "Bloqueo por inactividad.", "Déjalo en un valor cómodo para el taller; si el equipo es compartido, usa 5 a 15 minutos."],
    ],
    widths=[Inches(1.1), Inches(2.45), Inches(3.1)],
)
add_callout(
    doc,
    "El abandono se calcula automáticamente",
    "A los 30 días calendario, si la orden no fue entregada ni cancelada, se considera declarada en abandono. La app muestra la alerta desde el día 23, bloquea la entrega y permite habilitar una entrega excepcional con motivo. No es un estado manual separado; se calcula por fecha y se refleja en el ticket público.",
    "info",
)

add_callout(
    doc,
    "Cobro con Yape",
    "En Ajustes → Operación → QR de Yape sube una imagen estática del QR, el titular y una indicación. Al registrar un pago con saldo pendiente y elegir Yape, el modal muestra el QR, el monto a pagar y el saldo restante. El cliente debe escribir el monto en Yape; el personal verifica el abono y luego registra el pago.",
    "info",
)

add_heading(doc, "14. Conectar Supabase", 2)
add_step(doc, 1, "Ve a Ajustes → Integraciones → Sincronización en la nube (Supabase).")
add_step(doc, 2, "Pega la URL del proyecto y la anon public/publishable key. Nunca la service_role.")
add_step(doc, 3, "Escribe el correo y la contraseña de la cuenta de Supabase del taller.")
add_step(doc, 4, "Pulsa Crear cuenta o Conectar. Si el usuario ya existe, inicia sesión. Si Confirm email está activo, confirma el correo.")
add_step(doc, 5, "El sistema crea o vincula el taller y muestra un shop_id. Anótalo para soporte.")
add_step(doc, 6, "Pulsa Sincronizar ahora o espera la sincronización automática (15 segundos, foco de pestaña y eventos Realtime).")
add_step(doc, 7, "Verifica en Supabase → Table Editor → sync_rows que aparezcan filas con entity = orders, clients, equipment, etc.")
add_step(doc, 8, "En un segundo dispositivo, con VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY desplegadas, elige Mi cuenta e inicia sesión con la cuenta del taller. Si no hay conexión fija, usa el QR de Ajustes → Dispositivos. Deben aparecer los mismos datos.")
add_bullets(
    doc,
    [
        "La configuración de Supabase no se sube al espejo: cada dispositivo puede ser inicializado por el enlace QR o por la configuración fija del despliegue.",
        "La sesión de Supabase se usa para bajar datos; el PIN local permite trabajar sin internet después.",
        "El PIN local de cada dispositivo no se sincroniza. La contraseña del taller en la nube es la que permite recuperar acceso y restablecer el PIN.",
        "Si la app está en modo Solo local, los enlaces públicos /s/ y /t/ no encontrarán los datos desde otro teléfono.",
        "La sincronización es LWW (último cambio gana). Evita editar el mismo registro en dos equipos sin sincronizar.",
        "Usa un solo taller por proyecto Supabase para simplificar soporte y facturación.",
    ],
)
add_callout(
    doc,
    "No uses service_role",
    "Aunque la Functions se ejecutan en servidor, este proyecto usa la anon key y RLS. No agregues service_role a Netlify ni a la app para “hacer que funcione”: expondrías toda la base. Si una consulta falla, revisa el schema.sql y las políticas.",
    "danger",
)

add_heading(doc, "15. Enlaces cortos y ticket público", 2)
add_para(doc, "En Ajustes → Integraciones → URL base para enlaces cortos escribe solo el origen, sin /s, sin /t, sin # y sin barra final:")
add_code(doc, """https://crm-svt.netlify.app""", "Ejemplo con el dominio actual. Si usas dominio propio: https://tu-dominio.com")
add_para(doc, "La app agrega /s/CODIGO y /t/CODIGO. Si escribes /s al final, se duplicaría la ruta. Si lo dejas vacío, se usa el enlace largo con ?sb=... y no se aprovecha el enlace corto.")
add_heading(doc, "15.1 Cómo funcionan los dos enlaces", 3)
add_table(
    doc,
    ["Enlace", "Qué es", "Cuándo se usa"],
    [
        ["https://TU-DOMINIO/s/CODIGO", "Seguimiento del servicio; abre la misma pantalla React que el enlace largo, pero sin credenciales en la URL.", "QR del ticket, mensaje de WhatsApp, estados posteriores al ingreso."],
        ["https://TU-DOMINIO/t/CODIGO", "Ticket de recepción Carta completo; el PDF pide DNI o RUC.", "Solo en el mensaje de recepción de órdenes nuevas."],
        ["https://TU-DOMINIO/#/s/TOKEN?sb=...", "Enlace largo anterior, con credenciales codificadas.", "Respaldo si ShortLinkBase está vacío o para compatibilidad."],
    ],
    widths=[Inches(2.0), Inches(2.9), Inches(1.75)],
)
add_para(doc, "El mensaje de WhatsApp de recepción incluye seguimiento y ticket. En los estados listo, entregado y posteriores solo se comparte el seguimiento. No hay envío automático de WhatsApp: las alertas son dentro de la app.")
add_heading(doc, "15.2 Ticket público, vencimiento y abandono", 3)
add_bullets(
    doc,
    [
        "Solo las órdenes nuevas tienen ticket público y snapshot de términos/nota de abandono.",
        "El ticket vence a los 30 días calendario desde la recepción. ticketExpiresAt se guarda al crear la orden.",
        "Antes del vencimiento se muestra el ticket Carta completo, sin enmascarar. El PDF se descarga después de validar DNI o RUC registrado.",
        "Desde el día 23 aparece una alerta de abandono. Al día 30, si no fue entregado ni cancelado, el ticket deja de mostrarse y aparece Producto declarado en abandono con la nota legal y PDF.",
        "Si fue entregado o cancelado, se muestra ese estado en lugar de abandono.",
        "La entrega queda bloqueada después de los 30 días. En la orden se puede usar Habilitar entrega excepcional, con motivo, usuario y fecha; luego se permite entregar.",
        "La protección contra capturas es un disuasivo del navegador (clic derecho, selección, Ctrl+P/S, PrintScreen). No impide capturas del sistema operativo, cámara, PDF descargado o herramientas de desarrollo.",
    ],
)
add_image(doc, SHORT_IMG, Inches(6.15), "Figura 1. El enlace corto /s/CODIGO muestra la misma pantalla React de seguimiento que el enlace largo.")
add_image(doc, TICKET_IMG, Inches(6.15), "Figura 2. Ticket Carta público en /t/CODIGO. El botón Descargar PDF solicita DNI/RUC.")
add_image(doc, ABANDON_IMG, Inches(6.15), "Figura 3. Ticket vencido: aviso de Producto declarado en abandono y PDF legal.")
add_heading(doc, "15.3 Prueba completa de este bloque", 3)
add_checklist(
    doc,
    [
        "Crear una orden nueva (no una anterior) con DNI/RUC, firma y términos aceptados.",
        "Confirmar que el mensaje de recepción incluye Seguimiento y Ticket de recepción.",
        "Abrir /s/CODIGO desde otro teléfono: debe mostrar estado, progreso, historial y contacto.",
        "Abrir /t/CODIGO: debe mostrar el ticket Carta completo.",
        "Pulsar Descargar PDF, ingresar el DNI/RUC correcto y verificar el archivo.",
        "Probar un documento incorrecto: debe rechazar la descarga.",
        "Revisar la alerta de abandono y la opción de entrega excepcional en una orden de prueba.",
    ],
)
add_callout(
    doc,
    "Privacidad del ticket",
    "La página /t/CODIGO muestra el ticket completo sin enmascarar, tal como se definió. Cualquier persona que tenga el código de 8 caracteres puede verlo; el DNI solo protege la descarga del PDF. Comparte el enlace únicamente con el cliente y no lo publiques en redes ni grupos.",
    "warn",
)

add_heading(doc, "16. DNI / RUC", 2)
add_para(doc, "La app funciona sin API: puedes escribir el documento manualmente. La API solo ahorra tiempo. Si no la usas, deja las integraciones desactivadas.")
add_heading(doc, "16.1 Opción directa (Decolecta)", 3)
add_step(doc, 1, "En Ajustes → Integraciones → Consulta de DNI y RUC, activa DNI y/o RUC.")
add_step(doc, 2, "Selecciona Decolecta (GET + Bearer).")
add_step(doc, 3, "Pega tu API key de Decolecta.")
add_step(doc, 4, "Prueba con un DNI real.")
add_step(doc, 5, "Si no hay error de CORS y devuelve nombre, activa y guarda. La API key queda en la configuración del taller.")
add_heading(doc, "16.2 Opción con proxy de Netlify (si hay CORS)", 3)
add_step(doc, 1, "Agrega en Netlify: DECOLECTA_API_KEY y, si quieres restringir, ALLOWED_ORIGIN con tu dominio exacto.")
add_step(doc, 2, "Vuelve a desplegar con Functions.")
add_step(doc, 3, "En Ajustes → Integraciones, proveedor Personalizado / proxy.")
add_step(doc, 4, "URL DNI: https://TU-DOMINIO/.netlify/functions/decolecta?tipo=dni&numero={dni}.")
add_step(doc, 5, "URL RUC: https://TU-DOMINIO/.netlify/functions/decolecta?tipo=ruc&numero={ruc}.")
add_step(doc, 6, "Deja el campo Token vacío; la key se queda en Netlify, no en el navegador.")
add_step(doc, 7, "Pulsa Probar con un documento real y guarda.")
add_heading(doc, "16.3 Diagnóstico rápido", 3)
add_table(
    doc,
    ["Síntoma", "Causa probable", "Solución"],
    [
        ["Error 401/403", "Token vencido o sin permisos.", "Revisa el token y el plan del proveedor."],
        ["Error 404", "Documento no encontrado.", "Verifica el número."],
        ["CORS / No se pudo conectar", "El proveedor no permite el navegador.", "Usa el proxy de Netlify."],
        ["No autocompleta", "Longitud incorrecta o cliente ya existe localmente.", "Revisa la longitud o busca el cliente local."],
        ["RUC inválido", "No inicia en 10/20 o dígito verificador incorrecto.", "Corrige el RUC."],
    ],
    widths=[Inches(1.55), Inches(2.35), Inches(2.8)],
)

add_heading(doc, "17. Impresión, QR y PWA", 2)
add_heading(doc, "17.1 Impresión", 3)
add_bullets(
    doc,
    [
        "Ajustes → Documentos permite definir formatos y textos. Prueba 80 mm, 58 mm y Carta en tus impresoras reales.",
        "El ticket de ingreso incluye el QR de seguimiento; el acta de entrega no lleva QR de seguimiento.",
        "El ticket público /t/CODIGO se imprime en Carta. El PDF es una imagen de la hoja Carta.",
        "Los QR viejos con localhost o con una URL base incorrecta deben reimprimirse después de fijar el dominio.",
        "La firma digital y la firma manual deben probarse en el equipo real.",
    ],
)
add_heading(doc, "17.2 Instalar la PWA", 3)
add_bullets(
    doc,
    [
        "Debe estar en HTTPS. En Chrome/Edge usa el icono de instalación; en iPhone usa Safari → Compartir → Agregar a pantalla de inicio.",
        "Después de instalar, abre la app desde el icono y verifica que cargue sin internet.",
        "La PWA está en modo prompt: al detectar una versión nueva muestra un aviso con Actualizar ahora y Más tarde, sin recargar mientras hay una recepción, pago o firma abiertos. Si no aparece, cierra y vuelve a abrir o usa DevTools → Application → Service Workers → Unregister y recarga.",
        "No borres los datos del sitio salvo que tengas respaldo: eso elimina IndexedDB local.",
    ],
)
add_heading(doc, "17.3 Informe técnico de rechazo de garantía", 3)
add_para(
    doc,
    "En una orden EG pulsa Rechazar garantía. Elige el motivo, adjunta de 3 a 6 fotos (falla, modelo/serie, adicional opcional y galería de evidencias), anota con círculos, flechas y texto libre, edita el contenido, firma como responsable y finaliza. El número anual se asigna al finalizar (por ejemplo, INFORME 2027 – N°001) y la orden pasa a Garantía rechazada. Descarga Word o PDF o comparte el PDF; si el cliente acepta reparación pagada, crea una FG vinculada, que copia solo cliente, equipo y falla reportada.",
)
add_bullets(
    doc,
    [
        "Las plantillas por motivo y el listado de marcas se editan en Ajustes → Informes.",
        "Las fotos 1 y 2 son obligatorias: falla y modelo/número de serie. La tercera es opcional (adicional) y la galería sustenta humedad, oxidación, corrosión o daño físico.",
        "El PDF final usa A4, tipografía Inter, fotos en dos columnas, logos de pie y firma del responsable. El Word es real (.docx) y mantiene la misma estructura y fuentes.",
        "El informe final queda bloqueado; el Word es editable y el PDF es la versión para enviar.",
        "El informe puede entregarse al cliente como anexo del acta; el cliente firma solo el acta de entrega.",
    ],
)
add_heading(doc, "17.4 Pruebas mínimas del taller", 3)
add_checklist(
    doc,
    [
        "Recepción EG y FG con firma y términos.",
        "Ticket 80/58/Carta impresos correctamente.",
        "Diagnóstico, aprobación, reparación, listo y entrega.",
        "QR de seguimiento desde otro teléfono.",
        "Ticket público con descarga PDF y documento correcto/incorrecto.",
        "Rechazo de garantía con 3–6 fotos, anotaciones, firma, Word/PDF y FG vinculada.",
        "Caja, venta de mostrador, inventario y reportes.",
        "Respaldo JSON y restauración en otro navegador de prueba.",
        "Modo offline: desactivar red, recargar y seguir operando.",
    ],
)

add_page_break()

# ---------------------------------------------------------------------------
# PART V - PRODUCTION
# ---------------------------------------------------------------------------
add_heading(doc, "Parte V — Producción y mantenimiento", 1)
add_heading(doc, "18. Datos limpios y respaldo", 2)
add_para(doc, "Para iniciar producción, evita arrastrar usuarios, talleres, correlativos o datos de ejemplo. La opción más segura es crear un proyecto Supabase nuevo. Si reutilizas el actual, repasa la sección 6 y coordina la limpieza con el respaldo.")
add_heading(doc, "18.1 Antes de limpiar", 3)
add_checklist(
    doc,
    [
        "Respaldo JSON descargado en la app.",
        "Datos locales reseteados en todos los dispositivos y pestañas cerradas.",
        "Cuenta de Supabase de producción y usuarios de prueba identificados.",
        "Netlify con variables del proyecto correcto (si es nuevo).",
        "Copias de códigos de recuperación y contraseñas guardadas en un gestor.",
    ],
)
add_heading(doc, "18.2 Respaldos y restauración", 3)
add_bullets(
    doc,
    [
        "Semanalmente: Ajustes → Datos y respaldo → Exportar JSON.",
        "Antes de cada actualización o limpieza: descarga un respaldo.",
        "Prueba la restauración en un navegador o perfil de prueba antes de confiar en él.",
        "El respaldo JSON de la app no reemplaza la cuenta local de administrador ni el código de recuperación.",
        "Si tu plan Supabase lo permite, activa backups/PITR. No dependas solo de un respaldo en el mismo dispositivo.",
        "No edites manualmente el JSON.",
    ],
)

add_heading(doc, "19. Seguridad y mantenimiento", 2)
add_bullets(
    doc,
    [
        "Nunca uses service_role en la app, GitHub o Netlify. RLS es la barrera de seguridad.",
        "No compartas contraseñas de base de datos, API keys ni códigos de recuperación.",
        "Mantén Confirm email activo en Supabase para producción.",
        "Revisa Authentication → Users periódicamente y elimina usuarios de prueba.",
        "Rota la API key de Decolecta si se filtra. Rota la anon key de Supabase solo si entiendes el impacto en todos los dispositivos y enlaces.",
        "Revisa Functions → logs después de cada deploy y ante errores 500/502.",
        "Mantén Node 22 y las dependencias actualizadas; prueba en un despliegue de vista previa antes de producción.",
        "Guarda ShortLinkBase exactamente como el origen del sitio, sin /s ni /t.",
        "El ticket público muestra PII y firma completa; compártelo solo con el cliente. No hay revocación manual implementada; el enlace vence a los 30 días.",
        "No hay envío automático de WhatsApp; las alertas de abandono son dentro de la app.",
    ],
)
add_callout(
    doc,
    "Capturas y PDF",
    "La página desactiva clic derecho, selección, arrastre y atajos de impresión/guardado como disuasivo. No es posible impedir capturas del sistema operativo, cámara, PDF descargado o DevTools. Si necesitas protección real de PII, requiere autenticación adicional o una vista enmascarada.",
    "warn",
)

add_heading(doc, "20. Checklist de salida a producción", 2)
add_heading(doc, "20.1 Plataforma", 3)
add_checklist(
    doc,
    [
        "Repositorio GitHub actualizado, sin node_modules, dist, .env ni claves.",
        "Supabase nuevo o limpiado; schema.sql ejecutado completo; tablas y Functions verificadas.",
        "Authentication por correo y Anonymous Sign-Ins configurados; Site URL correcta; usuario del taller confirmado.",
        "Netlify conectado a GitHub o desplegado con CLI; Deploys Published.",
        "Variables SUPABASE_URL y SUPABASE_ANON_KEY configuradas para Functions, y VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY para el acceso de dispositivos nuevos.",
        "Functions track, ticket y, si aplica, decolecta visibles.",
        "Dominio HTTPS y Site URL de Supabase apuntando al dominio final.",
        "Service worker actualizado después del deploy.",
    ],
)
add_heading(doc, "20.2 Aplicación", 3)
add_checklist(
    doc,
    [
        "Cuenta del taller probada en la nube y PIN local creado; código de recuperación de la cuenta local heredada guardado si existe.",
        "Datos del taller, RUC, dirección, teléfono, WhatsApp y horario correctos.",
        "Logo, sello, colores, tema y tematización por temporada revisados.",
        "Tarifa de diagnóstico, garantía, abandono de 30 días, alertas y feriados revisados.",
        "Correlativos EG/FG/EQ/V ajustados al siguiente número real.",
        "Términos, nota legal, nota de abandono y firma revisados por el responsable.",
        "Supabase conectado, sync_rows verificado y sincronización probada en dos dispositivos.",
        "QR de administrador y técnico probado; revocación de dispositivo verificada; accesos de técnico sin finanzas ni ajustes.",
        "ShortLinkBase = https://TU-DOMINIO, sin /s ni barra final.",
        "DNI/RUC probado con documento real o desactivado manualmente.",
        "Ticket Carta, PDF con DNI/RUC, seguimiento y ticket vencido/abandono probados.",
        "Impresoras 80/58/Carta probadas; QR de seguimiento escaneado desde otro teléfono.",
        "PWA instalada, modo offline probado y respaldo JSON descargado/restaurado en prueba.",
    ],
)

add_heading(doc, "21. Solución de problemas", 2)
add_table(
    doc,
    ["Síntoma", "Causa probable", "Solución"],
    [
        ["/s/CODIGO muestra “Enlace no encontrado”.", "El código no está en sync_rows, la orden es anterior a la función o la función consulta otro proyecto.", "Verifica el código en Supabase, sincroniza la app y compara SUPABASE_URL de Netlify con la URL de la app."],
        ["/s/CODIGO o /t/CODIGO muestran 404 de Netlify.", "Functions no desplegadas, se usó Netlify Drop o falta la redirección.", "Despliega con Git o CLI incluyendo --functions=netlify/functions. Revisa netlify.toml."],
        ["Funciones responden 500.", "Faltan SUPABASE_URL o SUPABASE_ANON_KEY en Netlify.", "Agrega las variables, selecciona Production/Functions y vuelve a desplegar."],
        ["Funciones responden 502.", "URL/key incorrecta, RLS o RPC faltante.", "Revisa el proyecto, ejecuta schema.sql y mira Functions → logs."],
        ["El enlace sigue siendo largo.", "ShortLinkBase vacío o incorrecto.", "Escribe solo https://TU-DOMINIO sin /s ni / final y guarda."],
        ["El ticket no aparece en WhatsApp.", "La orden es anterior al cambio o no tiene ticketEnabled.", "Crea una orden nueva; solo las nuevas tienen ticket público."],
        ["Descargar PDF rechaza el DNI/RUC.", "Documento mal escrito, cliente sin documento o proyecto equivocado.", "Usa exactamente el DNI/RUC registrado; revisa public_ticket_verify."],
        ["El PDF no se descarga.", "Fallo de html-to-image/jsPDF o navegador bloqueando.", "Revisa consola, prueba en Chrome/Edge actualizado; no uses un navegador en modo restringido."],
        ["La app se abre en /s/CODIGO en vez de la raíz.", "Service worker antiguo sirviendo el fallback de navegación.", "Actualiza el service worker: cierra/reabre la PWA; en PC DevTools → Application → Service Workers → Unregister y recarga."],
        ["Supabase no sincroniza.", "Sin sesión, sin red, URL/key incorrecta, RLS o schema viejo.", "Mira Ajustes → Integraciones; Sincronizar ahora; revisa consola, schema.sql y Functions/Supabase logs."],
        ["Correlativos duplicados.", "claim_folio no existe o se creó offline en dos equipos.", "Ejecuta schema.sql; usa un solo equipo para crear sin conexión; revisa folios de prueba."],
        ["No autocompleta DNI/RUC.", "CORS, token o documento inválido.", "Prueba directo; si falla, usa proxy de Netlify; revisa Authentication/plan del proveedor."],
        ["La PWA no se actualiza.", "Service worker en caché.", "Cierra y abre; unregister; verifica Deploys Published y recarga con Ctrl+F5."],
        ["La PWA no se instala.", "HTTP, dominio sin HTTPS o manifest no disponible.", "Usa HTTPS, abre la raíz y verifica /manifest.webmanifest."],
        ["La limpieza de Supabase no deja datos vacíos.", "Un navegador abierto volvió a subir datos.", "Cierra todas las pestañas, resetea locales, vuelve a ejecutar la limpieza y verifica counts."],
        ["El abandono no aparece.", "La orden fue entregada/cancelada o no pasaron 30 días calendario.", "Revisa estado y fecha de creación. El abandono se calcula; no se marca si la orden está entregada/cancelada."],
    ],
    widths=[Inches(1.65), Inches(2.1), Inches(3.0)],
    font_size=8.3,
)

add_page_break()

# ---------------------------------------------------------------------------
# ANNEXES
# ---------------------------------------------------------------------------
add_heading(doc, "Anexos", 1)
add_heading(doc, "A. Comandos útiles", 2)
add_code(
    doc,
    """# Local
npm install
npm run typecheck
npm run build
npm run dev

# Git
git status
git add .
git commit -m "Descripción del cambio"
git push origin main

# Netlify CLI
npm install -g netlify-cli
netlify login
netlify link
netlify env:list
netlify deploy --prod --dir=dist --functions=netlify/functions""",
)
add_heading(doc, "B. Variables de entorno", 2)
add_table(
    doc,
    ["Variable", "Dónde", "Valor / uso"],
    [
        ["SUPABASE_URL", "Netlify Functions", "https://TU-PROYECTO.supabase.co"],
        ["SUPABASE_ANON_KEY", "Netlify Functions", "anon public / publishable key"],
        ["DECOLECTA_API_KEY", "Netlify Functions (proxy)", "API key de Decolecta."],
        ["ALLOWED_ORIGIN", "Netlify Functions (opcional)", "https://TU-DOMINIO, sin barra final."],
        ["ShortLinkBase", "App → Ajustes → Integraciones", "https://TU-DOMINIO, sin /s, sin barra final."],
    ],
    widths=[Inches(1.6), Inches(2.1), Inches(2.95)],
)
add_para(doc, "No configures VITE_SUPABASE_URL ni VITE_SUPABASE_ANON_KEY para estas Functions. La app no depende de variables Vite; la configuración se guarda en Ajustes → Integraciones.")

add_heading(doc, "C. Rutas de la aplicación", 2)
add_table(
    doc,
    ["Ruta", "Función"],
    [
        ["/", "Aplicación completa. Úsala para administrar."],
        ["/s/CODIGO", "Seguimiento público corto (misma pantalla React que el enlace largo)."],
        ["/t/CODIGO", "Ticket de recepción Carta público con PDF."],
        ["/.netlify/functions/track", "API JSON del seguimiento."],
        ["/.netlify/functions/ticket", "API JSON del ticket y verificación DNI/RUC."],
        ["/.netlify/functions/decolecta", "Proxy de DNI/RUC."],
        ["/#/s/TOKEN?sb=...", "Enlace largo de seguimiento (compatibilidad)."],
        ["/#/t/CODIGO", "Ticket público por hash (compatibilidad)."],
    ],
    widths=[Inches(2.25), Inches(4.4)],
)

add_heading(doc, "D. Verificación SQL", 2)
add_code(
    doc,
    """-- Tablas
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('shops','shop_members','sync_rows','shop_counters');

-- Funciones nuevas
select proname
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('public_track_code','public_ticket_code','public_ticket_verify');

-- Prueba manual de ticket
select public.public_ticket_code('CODIGO');
select public.public_ticket_verify('CODIGO', 'DNI');

-- Conteo de datos sincronizados
select entity, count(*)
from public.sync_rows
where deleted = false
group by entity
order by entity;""",
)
add_para(doc, "Si public_ticket_code devuelve null, revisa que exista una orden con ese publicCode, ticketEnabled=true y no deleted. Si la función no existe, vuelve a ejecutar schema.sql completo.")

add_heading(doc, "E. Limpieza de datos de prueba", 2)
add_code(
    doc,
    """begin;

delete from public.shop_counters;
delete from public.sync_rows;
delete from public.shop_members;
delete from public.shops;

commit;""",
)
add_bullets(
    doc,
    [
        "No borra auth.users. Elimina usuarios de prueba desde Authentication → Users.",
        "Antes de ejecutar: respaldo, resets locales y todas las pestañas cerradas.",
        "Después: verifica los counts en cero y reconecta todos los dispositivos.",
    ],
)

add_heading(doc, "F. Enlaces útiles", 2)
add_bullets(
    doc,
    [
        "Supabase: https://supabase.com/dashboard",
        "Netlify: https://app.netlify.com",
        "Decolecta: https://decolecta.com",
        "Documentación del proyecto: README.md y docs/PRODUCCION.md",
        "Esquema SQL: supabase/schema.sql",
        "Funciones: netlify/functions/track.mjs, ticket.mjs y decolecta.mjs",
    ],
)

p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(18)
r = p.add_run("Fin de la guía. Mantén este documento junto con el respaldo JSON, el código de recuperación local y las credenciales en un gestor seguro.")
r.italic = True
r.font.size = Pt(9)
r.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)

# Save
OUT.parent.mkdir(parents=True, exist_ok=True)
doc.save(OUT)
print(f"Saved {OUT}")
