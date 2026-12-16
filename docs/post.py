import sys
from docx import Document
from docx.shared import Pt, RGBColor
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
d=Document(sys.argv[1])
for t in d.tables:
    tblPr=t._tbl.tblPr; b=OxmlElement('w:tblBorders')
    for e in ("top","bottom","insideH"):
        x=OxmlElement(f'w:{e}'); x.set(qn('w:val'),'single'); x.set(qn('w:sz'),'4'); x.set(qn('w:color'),'C9D0D7'); b.append(x)
    for e in ("left","right","insideV"):
        x=OxmlElement(f'w:{e}'); x.set(qn('w:val'),'nil'); b.append(x)
    old=tblPr.find(qn('w:tblBorders'))
    if old is not None: tblPr.remove(old)
    tblPr.append(b)
    for i,row in enumerate(t.rows):
        if i==0:
            trPr=row._tr.get_or_add_trPr(); h=OxmlElement('w:tblHeader'); trPr.append(h)  # repeat header across pages
        for c in row.cells:
            tcPr=c._tc.get_or_add_tcPr(); mar=OxmlElement('w:tcMar')
            for side in ("top","bottom"):
                m=OxmlElement(f'w:{side}'); m.set(qn('w:w'),'50'); m.set(qn('w:type'),'dxa'); mar.append(m)
            tcPr.append(mar)
            if i==0:
                sh=OxmlElement('w:shd'); sh.set(qn('w:val'),'clear'); sh.set(qn('w:fill'),'E8EEF5'); tcPr.append(sh)
            for p in c.paragraphs:
                for r in p.runs:
                    r.font.size=Pt(9.5)
                    if i==0: r.font.bold=True; r.font.color.rgb=RGBColor(0x00,0x37,0x67)
d.save(sys.argv[2])
