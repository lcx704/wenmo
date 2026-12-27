#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
make-docx.py —— 把本项目的 Markdown 文档转成可提交的 Word（.docx）。
支持：标题、段落、加粗/行内代码、无序/有序列表、表格、引用块、图片（含图注）、代码块。
用法：python scripts/make-docx.py <input.md> <output.docx> [footer]
"""
import os, re, sys
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

BODY_FONT = '宋体'
HEAD_FONT = '微软雅黑'
MONO_FONT = 'Consolas'
INK = RGBColor(0x1F, 0x1F, 0x1F)
GRAY = RGBColor(0x77, 0x77, 0x77)
ACCENT = RGBColor(0x8E, 0x2B, 0x22)   # 朱红


def set_run_font(run, name=BODY_FONT, size=None, bold=None, color=None, italic=None):
    run.font.name = name
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn('w:rFonts'))
    if rFonts is None:
        rFonts = OxmlElement('w:rFonts'); rPr.append(rFonts)
    rFonts.set(qn('w:eastAsia'), name)
    rFonts.set(qn('w:ascii'), name)
    rFonts.set(qn('w:hAnsi'), name)
    if size is not None: run.font.size = Pt(size)
    if bold is not None: run.bold = bold
    if italic is not None: run.italic = italic
    if color is not None: run.font.color.rgb = color


def shade_cell(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd'); shd.set(qn('w:val'), 'clear'); shd.set(qn('w:fill'), hexcolor)
    tcPr.append(shd)


def add_inline(par, text, size=10.5, color=INK, base_bold=False):
    """处理 **加粗** 与 `行内代码`"""
    for tok in re.split(r'(\*\*.+?\*\*|`[^`]+`)', text):
        if not tok: continue
        if tok.startswith('**') and tok.endswith('**') and len(tok) > 4:
            r = par.add_run(tok[2:-2]); set_run_font(r, BODY_FONT, size, True, color)
        elif tok.startswith('`') and tok.endswith('`') and len(tok) > 2:
            r = par.add_run(tok[1:-1]); set_run_font(r, MONO_FONT, size - 1, base_bold, RGBColor(0x33, 0x33, 0x33))
        else:
            r = par.add_run(tok); set_run_font(r, BODY_FONT, size, base_bold, color)


def add_page_number_footer(section, footer_text):
    p = section.footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(footer_text + '　·　第 '); set_run_font(r, BODY_FONT, 8.5, color=GRAY)
    run = p.add_run()
    fld1 = OxmlElement('w:fldChar'); fld1.set(qn('w:fldCharType'), 'begin')
    instr = OxmlElement('w:instrText'); instr.set(qn('xml:space'), 'preserve'); instr.text = 'PAGE'
    fld2 = OxmlElement('w:fldChar'); fld2.set(qn('w:fldCharType'), 'end')
    run._r.append(fld1); run._r.append(instr); run._r.append(fld2)
    set_run_font(run, BODY_FONT, 8.5, color=GRAY)
    r2 = p.add_run(' 页'); set_run_font(r2, BODY_FONT, 8.5, color=GRAY)


def build_table(doc, rows):
    header = rows[0]; body = rows[1:]
    ncol = max(len(r) for r in rows)
    t = doc.add_table(rows=len(rows), cols=ncol)
    t.style = 'Table Grid'
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = True
    for i, row in enumerate(rows):
        for j in range(ncol):
            cell = t.cell(i, j)
            cell.text = ''
            par = cell.paragraphs[0]
            txt = row[j] if j < len(row) else ''
            add_inline(par, txt.strip(), 9.5, INK, base_bold=(i == 0))
            if i == 0:
                shade_cell(cell, 'EFE7D6')
    return t


def parse_md(path):
    """切成块：(type, payload)"""
    lines = open(path, encoding='utf-8').read().splitlines()
    blocks = []
    i = 0
    while i < len(lines):
        line = lines[i]
        s = line.strip()
        if not s:
            i += 1; continue
        if s.startswith('```'):
            i += 1; code = []
            while i < len(lines) and not lines[i].strip().startswith('```'):
                code.append(lines[i]); i += 1
            i += 1
            blocks.append(('code', '\n'.join(code))); continue
        m = re.match(r'^!\[(.*?)\]\((.*?)\)\s*$', s)
        if m:
            blocks.append(('img', (m.group(1), m.group(2)))); i += 1; continue
        if s.startswith('# '):
            blocks.append(('h0', s[2:].strip())); i += 1; continue
        if s.startswith('### '):
            blocks.append(('h2', s[4:].strip())); i += 1; continue
        if s.startswith('## '):
            blocks.append(('h1', s[3:].strip())); i += 1; continue
        if s.startswith('|') and i + 1 < len(lines) and re.match(r'^\s*\|[\s\-:|]+\|\s*$', lines[i + 1]):
            rows = []
            while i < len(lines) and lines[i].strip().startswith('|'):
                raw = lines[i].strip().strip('|')
                cells = [c.strip() for c in raw.split('|')]
                # 跳过 Markdown 表头分隔行（|---|---|）
                if not all(re.match(r'^:?-{2,}:?$', c) for c in cells if c != ''):
                    rows.append(cells)
                i += 1
            blocks.append(('table', rows)); continue
        if s.startswith('- '):
            items = []
            while i < len(lines) and lines[i].strip().startswith('- '):
                items.append(lines[i].strip()[2:].strip()); i += 1
            blocks.append(('ul', items)); continue
        if re.match(r'^\d+\.\s', s):
            items = []
            while i < len(lines) and re.match(r'^\d+\.\s', lines[i].strip()):
                items.append(re.sub(r'^\d+\.\s+', '', lines[i].strip())); i += 1
            blocks.append(('ol', items)); continue
        if s.startswith('> '):
            items = []
            while i < len(lines) and lines[i].strip().startswith('>'):
                items.append(lines[i].strip().lstrip('>').strip()); i += 1
            blocks.append(('quote', ' '.join(items))); continue
        if s == '---':
            blocks.append(('hr', '')); i += 1; continue
        blocks.append(('p', s)); i += 1
    return blocks


def convert(md_path, out_path, footer_text=''):
    base = os.path.dirname(os.path.abspath(md_path))
    doc = Document()
    sec = doc.sections[0]
    sec.page_width = Cm(21.0); sec.page_height = Cm(29.7)
    sec.top_margin = Cm(2.2); sec.bottom_margin = Cm(2.0)
    sec.left_margin = Cm(2.2); sec.right_margin = Cm(2.2)
    if footer_text:
        add_page_number_footer(sec, footer_text)

    st = doc.styles['Normal']
    st.font.name = BODY_FONT; st.font.size = Pt(10.5)
    st.element.rPr.rFonts.set(qn('w:eastAsia'), BODY_FONT)

    for kind, payload in parse_md(md_path):
        if kind == 'h0':
            p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = Pt(6); p.paragraph_format.space_after = Pt(14)
            r = p.add_run(payload); set_run_font(r, HEAD_FONT, 20, True, INK)
        elif kind == 'h1':
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(16); p.paragraph_format.space_after = Pt(6)
            p.paragraph_format.keep_with_next = True
            r = p.add_run(payload); set_run_font(r, HEAD_FONT, 15, True, ACCENT)
            # 标题下细线
            pPr = p._p.get_or_add_pPr(); pbdr = OxmlElement('w:pBdr')
            bottom = OxmlElement('w:bottom')
            bottom.set(qn('w:val'), 'single'); bottom.set(qn('w:sz'), '6'); bottom.set(qn('w:space'), '4'); bottom.set(qn('w:color'), 'B9A88A')
            pbdr.append(bottom); pPr.append(pbdr)
        elif kind == 'h2':
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(10); p.paragraph_format.space_after = Pt(4)
            p.paragraph_format.keep_with_next = True
            r = p.add_run(payload); set_run_font(r, HEAD_FONT, 12.5, True, INK)
        elif kind == 'p':
            p = doc.add_paragraph()
            p.paragraph_format.line_spacing = 1.45
            p.paragraph_format.space_after = Pt(5)
            p.paragraph_format.first_line_indent = Pt(0)
            add_inline(p, payload)
        elif kind == 'ul':
            for it in payload:
                p = doc.add_paragraph(style='List Bullet')
                p.paragraph_format.line_spacing = 1.4
                p.paragraph_format.space_after = Pt(2)
                add_inline(p, it)
        elif kind == 'ol':
            for it in payload:
                p = doc.add_paragraph(style='List Number')
                p.paragraph_format.line_spacing = 1.4
                p.paragraph_format.space_after = Pt(2)
                add_inline(p, it)
        elif kind == 'quote':
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.6)
            p.paragraph_format.space_after = Pt(6)
            r = p.add_run(payload); set_run_font(r, BODY_FONT, 9.5, False, GRAY, italic=True)
        elif kind == 'code':
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.4)
            pPr = p._p.get_or_add_pPr(); shd = OxmlElement('w:shd')
            shd.set(qn('w:val'), 'clear'); shd.set(qn('w:fill'), 'F3EFE6'); pPr.append(shd)
            r = p.add_run(payload); set_run_font(r, MONO_FONT, 9, False, RGBColor(0x33, 0x33, 0x33))
        elif kind == 'hr':
            p = doc.add_paragraph(); pPr = p._p.get_or_add_pPr(); pbdr = OxmlElement('w:pBdr')
            b = OxmlElement('w:bottom'); b.set(qn('w:val'), 'single'); b.set(qn('w:sz'), '4'); b.set(qn('w:space'), '1'); b.set(qn('w:color'), 'CCCCCC')
            pbdr.append(b); pPr.append(pbdr)
        elif kind == 'table':
            build_table(doc, payload)
            doc.add_paragraph().paragraph_format.space_after = Pt(2)
        elif kind == 'img':
            alt, src = payload
            img_path = os.path.normpath(os.path.join(base, src))
            if not os.path.exists(img_path):
                print('  !! missing image:', img_path); continue
            p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = Pt(6); p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.keep_with_next = True
            p.add_run().add_picture(img_path, width=Cm(15.4))
            cap = doc.add_paragraph(); cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
            cap.paragraph_format.space_after = Pt(10)
            r = cap.add_run(alt); set_run_font(r, BODY_FONT, 9, False, GRAY)
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    doc.save(out_path)
    print('docx ->', out_path, f'({os.path.getsize(out_path)//1024} KB)')


if __name__ == '__main__':
    if len(sys.argv) < 3:
        print(__doc__); sys.exit(1)
    convert(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else '')
