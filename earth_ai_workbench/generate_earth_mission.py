"""Generate styled KML and GeoJSON AOI packs for Google Earth AI (Detect change / Classify).

Zero external dependencies — uses only the Python 3 standard library.
Outputs:
  - out/japan_change_hunt.kml
  - out/japan_change_hunt.geojson
"""

from __future__ import annotations

import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path

SPOTS = [
    {
        "id": "yumeshima",
        "name": "大阪・夢洲（万博会場・IR開発エリア）",
        "lat": 34.6500,
        "lon": 135.3835,
        "radius_km": 1.4,
        "years": "2017 → 2025",
        "color_hex": "#FF4D6D",
        "kml_line_abgr": "ff6d4dff",
        "kml_fill_abgr": "446d4dff",
        "classify_hint": "埋立地・更地 / 大屋根リング・施設 / 海域",
        "summary": "広大な埋立地から2025年大阪・関西万博会場・周辺インフラへ劇的に変貌した人工島。",
    },
    {
        "id": "kikuyo_jasm",
        "name": "熊本・菊陽町（セミコンテクノパーク周辺）",
        "lat": 32.8855,
        "lon": 130.8225,
        "radius_km": 1.6,
        "years": "2017 → 2025",
        "color_hex": "#00D4FF",
        "kml_line_abgr": "ffffd400",
        "kml_fill_abgr": "44ffd400",
        "classify_hint": "農地・畑 / 半導体工場・工業施設 / 森林・緑地",
        "summary": "農地中心のエリアに大型半導体工場や関連施設が急速に集積した変化の代表例。",
    },
    {
        "id": "chitose_rapidus",
        "name": "北海道・千歳（美々ワールド工業団地周辺）",
        "lat": 42.7905,
        "lon": 141.7200,
        "radius_km": 1.5,
        "years": "2017 → 2025",
        "color_hex": "#A855F7",
        "kml_line_abgr": "fff755a8",
        "kml_fill_abgr": "44f755a8",
        "classify_hint": "森林 / 造成地・建設エリア / 工場・舗装",
        "summary": "新千歳空港東側の森林・工業団地から最先端半導体拠点の建設が進むエリア。",
    },
    {
        "id": "takanawa_gateway",
        "name": "東京・高輪ゲートウェイシティ",
        "lat": 35.6358,
        "lon": 139.7407,
        "radius_km": 0.7,
        "years": "2017 → 2025",
        "color_hex": "#22C55E",
        "kml_line_abgr": "ff5ec522",
        "kml_fill_abgr": "445ec522",
        "classify_hint": "鉄道用地 / 超高層複合街区 / 既存市街地",
        "summary": "旧車両基地跡から新駅と大規模複合街区が立ち上がった都心の再開発拠点。",
    },
    {
        "id": "azabudai_hills",
        "name": "東京・麻布台ヒルズ周辺",
        "lat": 35.6608,
        "lon": 139.7411,
        "radius_km": 0.6,
        "years": "2017 → 2025",
        "color_hex": "#F59E0B",
        "kml_line_abgr": "ff0b9ef5",
        "kml_fill_abgr": "440b9ef5",
        "classify_hint": "超高層タワー / 広場・緑地 / 周辺市街地",
        "summary": "細街路の住宅密集地から超高層ビル群と緑地広場へ生まれ変わった都市再開発。",
    },
]


def rect_ring(lat: float, lon: float, radius_km: float) -> list[tuple[float, float]]:
    """Return a counter-clockwise closed bounding rectangle [(lon, lat), ...]."""
    dlat = radius_km / 111.32
    dlon = radius_km / (111.32 * math.cos(math.radians(lat)))
    return [
        (round(lon - dlon, 6), round(lat - dlat, 6)),
        (round(lon + dlon, 6), round(lat - dlat, 6)),
        (round(lon + dlon, 6), round(lat + dlat, 6)),
        (round(lon - dlon, 6), round(lat + dlat, 6)),
        (round(lon - dlon, 6), round(lat - dlat, 6)),
    ]


def build_geojson(spots: list[dict]) -> dict:
    features = []
    for s in spots:
        ring = [[lon, lat] for lon, lat in rect_ring(s["lat"], s["lon"], s["radius_km"])]
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "id": s["id"],
                    "name": s["name"],
                    "recommended_years": s["years"],
                    "classify_hint": s["classify_hint"],
                    "summary": s["summary"],
                    "stroke": s["color_hex"],
                    "fill": s["color_hex"],
                    "fill-opacity": 0.25,
                },
                "geometry": {"type": "Polygon", "coordinates": [ring]},
            }
        )
    return {"type": "FeatureCollection", "features": features}


def build_kml(spots: list[dict]) -> str:
    kml = ET.Element("kml", xmlns="http://www.opengis.net/kml/2.2")
    doc = ET.SubElement(kml, "Document")
    ET.SubElement(doc, "name").text = "AI on Earth - 日本の激変スポット検証パック"
    ET.SubElement(doc, "description").text = (
        "Google Earth Web の Detect change / Classify / 15-day AI Weather 検証用 AOI パック"
    )

    for s in spots:
        style = ET.SubElement(doc, "Style", id=f"style_{s['id']}")
        line = ET.SubElement(style, "LineStyle")
        ET.SubElement(line, "color").text = s["kml_line_abgr"]
        ET.SubElement(line, "width").text = "3"
        poly = ET.SubElement(style, "PolyStyle")
        ET.SubElement(poly, "color").text = s["kml_fill_abgr"]

        pm = ET.SubElement(doc, "Placemark")
        ET.SubElement(pm, "name").text = s["name"]
        ET.SubElement(pm, "description").text = (
            f"{s['summary']}\n推奨比較年: {s['years']}\nClassify クラス例: {s['classify_hint']}"
        )
        ET.SubElement(pm, "styleUrl").text = f"#style_{s['id']}"

        look = ET.SubElement(pm, "LookAt")
        ET.SubElement(look, "longitude").text = str(s["lon"])
        ET.SubElement(look, "latitude").text = str(s["lat"])
        ET.SubElement(look, "altitude").text = "0"
        ET.SubElement(look, "heading").text = "0"
        ET.SubElement(look, "tilt").text = "45"
        ET.SubElement(look, "range").text = str(int(s["radius_km"] * 2800))

        polygon = ET.SubElement(pm, "Polygon")
        ET.SubElement(polygon, "tessellate").text = "1"
        outer = ET.SubElement(polygon, "outerBoundaryIs")
        lr = ET.SubElement(outer, "LinearRing")
        coords = " ".join(
            f"{lon},{lat},0" for lon, lat in rect_ring(s["lat"], s["lon"], s["radius_km"])
        )
        ET.SubElement(lr, "coordinates").text = coords

    ET.indent(kml, space="  ")
    return ET.tostring(kml, encoding="unicode", xml_declaration=True)


def main() -> None:
    base_dir = Path(__file__).resolve().parent
    out_dir = base_dir / "out"
    out_dir.mkdir(exist_ok=True)
    geojson_path = out_dir / "japan_change_hunt.geojson"
    kml_path = out_dir / "japan_change_hunt.kml"

    geojson_path.write_text(
        json.dumps(build_geojson(SPOTS), ensure_ascii=False, indent=2), encoding="utf-8"
    )
    kml_path.write_text(build_kml(SPOTS), encoding="utf-8")
    print(f"[OK] KML     : {kml_path} ({kml_path.stat().st_size:,} bytes)")
    print(f"[OK] GeoJSON : {geojson_path} ({geojson_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
