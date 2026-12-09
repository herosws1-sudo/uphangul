"""Cross-check HWPX files written by K-Word AI with python-hwpx 7.3.1, an independent implementation.

Usage: python3 verify_with_python_hwpx.py <dir with .hwpx files written by package.test.ts (KW_HWPX_OUT)>
Checks: package structure, schema validation, and the text python-hwpx reads back.
"""
import subprocess
import sys
from pathlib import Path

from hwpx import HwpxDocument

EXPECTED_TEXT = {
    "roundtrip-mixed.hwpx": ["첫째 문단입니다.", "보통 진하게 그리고 기울임", "개요 제목", "표 다음 문단"],
    "edited-mixed.hwpx": ["수정된 표 다음 문단"],
    "edited-new.hwpx": ["한글 문서", " 저장 시험"],
}

out_dir = Path(sys.argv[1])
failures = 0
for name, expected in EXPECTED_TEXT.items():
    path = out_dir / name
    for tool in ("hwpx-validate-package", "hwpx-validate"):
        result = subprocess.run([tool, str(path)], capture_output=True, text=True)
        if result.returncode != 0:
            failures += 1
            print(f"FAIL {tool} {name}\n{result.stdout}{result.stderr}")
    doc = HwpxDocument.open(path)
    paragraphs = [p.text for p in doc.paragraphs]
    for line in expected:
        if line not in paragraphs:
            failures += 1
            print(f"FAIL text {name}: {line!r} not in {paragraphs!r}")
    if name == "roundtrip-mixed.hwpx" and len(doc.tables) != 1:
        failures += 1
        print(f"FAIL table count {name}: {len(doc.tables)}")
    print(f"checked {name}: {len(paragraphs)} paragraphs")
sys.exit(1 if failures else 0)
