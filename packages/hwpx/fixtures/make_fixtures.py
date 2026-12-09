"""Generate HWPX test fixtures with python-hwpx 7.3.1 (an independent implementation).

Run: python3 packages/hwpx/fixtures/make_fixtures.py
The output files are test data for packages/hwpx; they are not shipped with the app.
"""
from pathlib import Path

from hwpx import HwpxDocument

here = Path(__file__).parent

doc = HwpxDocument.new()
doc.add_paragraph("첫째 문단입니다.")
p = doc.add_paragraph("보통 ")
p.add_run("진하게", bold=True)
p.add_run(" 그리고 ")
p.add_run("기울임", italic=True)
doc.add_heading("개요 제목", level=1)
table = doc.add_table(2, 2)
table.cell(0, 0).text = "표 안의 글"
doc.add_paragraph("표 다음 문단")
doc.save(here / "mixed.hwpx")
print("wrote mixed.hwpx")
