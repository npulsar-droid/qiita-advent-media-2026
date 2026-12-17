"""Generate <TimeSpan>-enabled Go/Backup/No-Go KML 2.2 & GeoJSON from P10/Mean/P90 ensemble weather ranges.

Zero external dependencies — uses only the Python 3 standard library.
Uses LineString perimeters + Point markers so elements render ON TOP OF Google Earth's
AI Weather Forecast overlay (per official Google Earth layer-ordering behavior).
"""

from __future__ import annotations

import json
import math
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

JST = timezone(timedelta(hours=9))

SCENARIOS = [
    {
        "id": "yumeshima_event",
        "name": "大阪・夢洲（屋外イベント設営・24時間/1時間刻み）",
        "lat": 34.6500,
        "lon": 135.3835,
        "radius_km": 1.2,
        "horizon": "24h",
        "step_hours": 1,
        "metric": "precip_mm",
        "threshold_max_precip": 3.0,
        "threshold_min_temp": 2.0,
        # (offset_h, precip_p10, precip_mean, precip_p90, temp_p10, temp_mean, temp_p90)
        "slots": [
            (0,  0.0, 0.1, 0.4, 8.2, 9.0, 9.8),
            (1,  0.0, 0.2, 0.6, 8.6, 9.5, 10.4),
            (2,  0.0, 0.3, 1.1, 9.3, 10.4, 11.5),
            (3,  0.1, 0.6, 2.2, 9.8, 11.1, 12.4),
            (4,  0.2, 1.2, 4.8, 10.0, 11.4, 12.8),  # Single-value trap! Mean OK, P90 > 3.0
            (5,  0.4, 1.9, 7.6, 9.8, 11.2, 12.6),   # Single-value trap! Mean OK, P90 >> 3.0
            (6,  0.6, 2.4, 9.4, 9.4, 10.8, 12.1),   # Single-value trap!
            (7,  1.4, 4.6, 12.8, 8.8, 10.1, 11.4),  # NO-GO
            (8,  2.1, 5.8, 14.2, 8.3, 9.6, 10.9),   # NO-GO
            (9,  0.8, 2.6, 8.5, 8.0, 9.2, 10.5),    # Trap
            (10, 0.2, 1.1, 3.8, 7.6, 8.8, 10.0),    # Trap
            (11, 0.0, 0.4, 1.4, 7.1, 8.2, 9.4),
            (12, 0.0, 0.2, 0.7, 6.5, 7.6, 8.8),
        ],
    },
    {
        "id": "chitose_concrete",
        "name": "北海道・千歳（冬期コンクリート打設・15日間/6時間刻み抜粋）",
        "lat": 42.7905,
        "lon": 141.7200,
        "radius_km": 1.4,
        "horizon": "15d",
        "step_hours": 6,
        "metric": "temp_c",
        "threshold_max_precip": 5.0,
        "threshold_min_temp": 0.0,
        "slots": [
            (0,   0.0, 0.2, 0.8, -1.2,  0.6,  2.4),  # Freeze trap: Mean > 0, P10 < 0
            (6,   0.0, 0.3, 1.2,  0.5,  2.3,  4.1),  # GO
            (12,  0.2, 0.9, 3.4, -0.8,  1.2,  3.1),  # Freeze trap
            (18,  0.8, 2.6, 7.8, -4.6, -1.8,  0.5),  # NO-GO (freeze)
            (24,  1.2, 3.8, 9.5, -5.8, -2.5,  0.2),  # NO-GO
            (30,  0.3, 1.4, 4.9, -2.9,  0.4,  2.9),  # Freeze trap
            (36,  0.0, 0.4, 1.8,  0.8,  3.1,  5.2),  # GO
            (42,  0.0, 0.3, 1.5,  0.4,  2.7,  4.9),  # GO
        ],
    },
    {
        "id": "kikuyo_drone",
        "name": "熊本・菊陽町（ドローン空撮ウィンドウ探索・24時間/1時間刻み）",
        "lat": 32.8855,
        "lon": 130.8225,
        "radius_km": 1.5,
        "horizon": "24h",
        "step_hours": 1,
        "metric": "precip_mm",
        "threshold_max_precip": 1.0,
        "threshold_min_temp": 3.0,
        "slots": [
            (0,  0.0, 0.0, 0.2, 7.8,  8.6,  9.4),
            (1,  0.0, 0.1, 0.3, 8.9,  9.8, 10.7),
            (2,  0.0, 0.1, 0.5, 10.2, 11.2, 12.2),
            (3,  0.0, 0.3, 1.4, 11.1, 12.3, 13.5),  # Trap for drone (P90 > 1.0)
            (4,  0.1, 0.6, 2.8, 11.5, 12.8, 14.0),  # Trap
            (5,  0.4, 1.6, 5.2, 11.2, 12.4, 13.6),  # NO-GO
            (6,  0.2, 0.8, 2.9, 10.6, 11.8, 13.0),  # Trap
            (7,  0.0, 0.2, 0.7, 9.8, 11.0, 12.1),
            (8,  0.0, 0.1, 0.4, 9.0, 10.1, 11.2),
        ],
    },
]

STATUS_STYLES = {
    "GO": {"kml_abgr": "ff5ec522", "hex": "#22C55E", "label": "🟢 GO（安全実行可）"},
    "BACKUP": {"kml_abgr": "ff0b9ef5", "hex": "#F59E0B", "label": "🟡 BACKUP（単一値トラップ：P10/P90超過）"},
    "NO-GO": {"kml_abgr": "ff6d4dff", "hex": "#FF4D6D", "label": "🔴 NO-GO（Mean自体が閾値超過）"},
}


def evaluate_slot(
    p_p10: float,
    p_mean: float,
    p_p90: float,
    t_p10: float,
    t_mean: float,
    t_p90: float,
    max_precip: float,
    min_temp: float,
) -> tuple[str, bool]:
    """Return (status, is_single_value_trap)."""
    mean_breach = (p_mean > max_precip) or (t_mean < min_temp)
    range_breach = (p_p90 > max_precip) or (t_p10 < min_temp)
    if mean_breach:
        return "NO-GO", False
    if range_breach:
        return "BACKUP", True
    return "GO", False


def perimeter_ring(lat: float, lon: float, radius_km: float) -> list[tuple[float, float]]:
    dlat = radius_km / 111.32
    dlon = radius_km / (111.32 * math.cos(math.radians(lat)))
    return [
        (round(lon - dlon, 6), round(lat - dlat, 6)),
        (round(lon + dlon, 6), round(lat - dlat, 6)),
        (round(lon + dlon, 6), round(lat + dlat, 6)),
        (round(lon - dlon, 6), round(lat + dlat, 6)),
        (round(lon - dlon, 6), round(lat - dlat, 6)),
    ]


def build_outputs(base_start: datetime) -> tuple[str, dict, dict]:
    kml = ET.Element("kml", xmlns="http://www.opengis.net/kml/2.2")
    doc = ET.SubElement(kml, "Document")
    ET.SubElement(doc, "name").text = "AI on Earth - P10〜P90 気象リスク判定タイムライン"
    ET.SubElement(doc, "description").text = (
        "Google Earth AI気象予報（24h/15d）のオーバーレイ上に重なるLineString＆Point＋TimeSpan判定パック"
    )

    for status_key, st in STATUS_STYLES.items():
        style = ET.SubElement(doc, "Style", id=f"risk_{status_key.lower()}")
        line = ET.SubElement(style, "LineStyle")
        ET.SubElement(line, "color").text = st["kml_abgr"]
        ET.SubElement(line, "width").text = "4"

    geojson_features = []
    summary_scenarios = []

    for sc in SCENARIOS:
        folder = ET.SubElement(doc, "Folder")
        ET.SubElement(folder, "name").text = sc["name"]
        ring = perimeter_ring(sc["lat"], sc["lon"], sc["radius_km"])
        coords_str = " ".join(f"{lon},{lat},0" for lon, lat in ring)

        counts = {"GO": 0, "BACKUP": 0, "NO-GO": 0}
        traps = 0
        slot_records = []

        for offset_h, p10, pmean, p90, t10, tmean, t90 in sc["slots"]:
            t_begin = base_start + timedelta(hours=offset_h)
            t_end = t_begin + timedelta(hours=sc["step_hours"])
            status, is_trap = evaluate_slot(
                p10, pmean, p90, t10, tmean, t90,
                sc["threshold_max_precip"], sc["threshold_min_temp"],
            )
            counts[status] += 1
            if is_trap:
                traps += 1

            pm = ET.SubElement(folder, "Placemark")
            ET.SubElement(pm, "name").text = (
                f"[+{offset_h:02d}h] {status} | 雨 {pmean:.1f}mm (P90:{p90:.1f}) / 気温 {tmean:.1f}°C (P10:{t10:.1f})"
            )
            ET.SubElement(pm, "styleUrl").text = f"#risk_{status.lower()}"
            ET.SubElement(pm, "description").text = (
                f"{sc['name']}\n"
                f"判定: {STATUS_STYLES[status]['label']}\n"
                f"降水量 P10 / Mean / P90: {p10:.1f} / {pmean:.1f} / {p90:.1f} mm (上限 {sc['threshold_max_precip']} mm)\n"
                f"気温   P10 / Mean / P90: {t10:.1f} / {tmean:.1f} / {t90:.1f} °C (下限 {sc['threshold_min_temp']} °C)"
            )

            ts = ET.SubElement(pm, "TimeSpan")
            ET.SubElement(ts, "begin").text = t_begin.isoformat()
            ET.SubElement(ts, "end").text = t_end.isoformat()

            look = ET.SubElement(pm, "LookAt")
            ET.SubElement(look, "longitude").text = str(sc["lon"])
            ET.SubElement(look, "latitude").text = str(sc["lat"])
            ET.SubElement(look, "altitude").text = "0"
            ET.SubElement(look, "tilt").text = "45"
            ET.SubElement(look, "range").text = str(int(sc["radius_km"] * 2800))

            # Use MultiGeometry(LineString + Point) so it renders ON TOP of Weather overlays!
            mg = ET.SubElement(pm, "MultiGeometry")
            ls = ET.SubElement(mg, "LineString")
            ET.SubElement(ls, "tessellate").text = "1"
            ET.SubElement(ls, "coordinates").text = coords_str
            pt = ET.SubElement(mg, "Point")
            ET.SubElement(pt, "coordinates").text = f"{sc['lon']},{sc['lat']},0"

            slot_records.append(
                {
                    "offset_h": offset_h,
                    "begin": t_begin.isoformat(),
                    "end": t_end.isoformat(),
                    "status": status,
                    "is_single_value_trap": is_trap,
                    "precip_mm": {"p10": p10, "mean": pmean, "p90": p90},
                    "temp_c": {"p10": t10, "mean": tmean, "p90": t90},
                }
            )

        # Summary worst-case GeoJSON perimeter per scenario
        worst = "NO-GO" if counts["NO-GO"] else ("BACKUP" if counts["BACKUP"] else "GO")
        geojson_features.append(
            {
                "type": "Feature",
                "properties": {
                    "id": sc["id"],
                    "name": sc["name"],
                    "horizon": sc["horizon"],
                    "step_hours": sc["step_hours"],
                    "go_slots": counts["GO"],
                    "backup_trap_slots": traps,
                    "nogo_slots": counts["NO-GO"],
                    "stroke": STATUS_STYLES[worst]["hex"],
                    "stroke-width": 3,
                },
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[lon, lat] for lon, lat in ring],
                },
            }
        )
        summary_scenarios.append(
            {
                "id": sc["id"],
                "name": sc["name"],
                "horizon": sc["horizon"],
                "counts": counts,
                "single_value_traps": traps,
                "slots": slot_records,
            }
        )

    ET.indent(kml, space="  ")
    kml_text = ET.tostring(kml, encoding="unicode", xml_declaration=True)
    geojson_obj = {"type": "FeatureCollection", "features": geojson_features}
    summary_obj = {
        "generated_at": base_start.isoformat(),
        "scenarios": summary_scenarios,
    }
    return kml_text, geojson_obj, summary_obj


def main() -> None:
    base_dir = Path(__file__).resolve().parent
    out_dir = base_dir / "out"
    out_dir.mkdir(exist_ok=True)

    start = datetime(2026, 12, 17, 9, 0, tzinfo=JST)
    kml_text, geojson_obj, summary_obj = build_outputs(start)

    kml_path = out_dir / "weather_risk_timeline.kml"
    gj_path = out_dir / "weather_risk_perimeters.geojson"
    sum_path = out_dir / "weather_risk_summary.json"

    kml_path.write_text(kml_text, encoding="utf-8")
    gj_path.write_text(json.dumps(geojson_obj, ensure_ascii=False, indent=2), encoding="utf-8")
    sum_path.write_text(json.dumps(summary_obj, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"[OK] KML     : {kml_path} ({kml_path.stat().st_size:,} bytes)")
    print(f"[OK] GeoJSON : {gj_path} ({gj_path.stat().st_size:,} bytes)")
    print(f"[OK] Summary : {sum_path} ({sum_path.stat().st_size:,} bytes)")
    for s in summary_obj["scenarios"]:
        print(
            f"     - {s['id']:18s}: GO={s['counts']['GO']} BACKUP(Trap)={s['single_value_traps']} NO-GO={s['counts']['NO-GO']}"
        )


if __name__ == "__main__":
    main()
