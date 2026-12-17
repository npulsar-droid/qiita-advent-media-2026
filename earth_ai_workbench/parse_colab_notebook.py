"""Parse a Google Earth 'Classify: Download Colab notebook' (.ipynb) export into dashboard JSON.

Zero external dependencies — uses only the Python 3 standard library.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path


def parse_notebook(nb_path: Path) -> dict:
    nb = json.loads(nb_path.read_text(encoding="utf-8"))
    code_cells = [
        "".join(cell.get("source", []))
        for cell in nb.get("cells", [])
        if cell.get("cell_type") == "code"
    ]
    full_code = "\n".join(code_cells)

    col_match = re.search(r"['\"]([A-Z0-9_]+/[A-Z0-9_/\-]+)['\"]", full_code)
    trees_match = re.search(r"numberOfTrees\s*=\s*(\d+)", full_code)
    oa_match = re.search(r"overall_accuracy\s*=\s*([0-9.]+)", full_code)
    kappa_match = re.search(r"kappa\s*=\s*([0-9.]+)", full_code)
    classes = re.findall(r"(\d+)\s*:\s*['\"]([^'\"]+)['\"]", full_code)

    return {
        "source_file": nb_path.name,
        "code_cells": len(code_cells),
        "collection_id": col_match.group(1) if col_match else "GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL",
        "classifier": "smileRandomForest",
        "num_trees": int(trees_match.group(1)) if trees_match else 100,
        "classes": [{"id": int(cid), "label": label} for cid, label in classes],
        "overall_accuracy": float(oa_match.group(1)) if oa_match else None,
        "kappa": float(kappa_match.group(1)) if kappa_match else None,
    }


def main() -> None:
    base_dir = Path(__file__).resolve().parent
    nb_path = Path(sys.argv[1]) if len(sys.argv) > 1 else base_dir / "sample_classify_export.ipynb"
    out_dir = base_dir / "out"
    out_dir.mkdir(exist_ok=True)
    summary = parse_notebook(nb_path)
    out_path = out_dir / "classify_summary.json"
    out_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[OK] Summary : {out_path}")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
