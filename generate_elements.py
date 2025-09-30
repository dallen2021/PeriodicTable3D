import json
from pathlib import Path

def normalize(category: str) -> str:
    mapping = {
        "actinide": "actinoid",
        "lanthanide": "lanthanoid",
        "alkali metal": "alkali-metal",
        "alkaline earth metal": "alkaline-earth-metal",
        "transition metal": "transition-metal",
        "post-transition metal": "metal",
        "metalloid": "metalloid",
        "diatomic nonmetal": "nonmetal",
        "polyatomic nonmetal": "nonmetal",
        "noble gas": "noble-gas",
        "unknown, but predicted to be an alkali metal": "alkali-metal",
        "unknown, predicted to be noble gas": "noble-gas",
        "unknown, probably metalloid": "metalloid",
        "unknown, probably post-transition metal": "metal",
        "unknown, probably transition metal": "transition-metal",
    }
    return mapping.get(category, "metal")

source = Path("data/periodic.json")
target = Path("elements.js")

data = json.loads(source.read_text(encoding="utf-8"))
out = []
for el in data["elements"]:
    try:
        number = int(el["number"])
    except (KeyError, TypeError, ValueError):
        continue
    if number > 118:
        continue
    summary = (el.get("summary") or "").encode("ascii", "ignore").decode("ascii")
    out.append(
        {
            "number": number,
            "symbol": el.get("symbol"),
            "name": el.get("name"),
            "atomicMass": el.get("atomic_mass"),
            "group": el.get("group"),
            "period": el.get("period"),
            "category": normalize(el.get("category", "")),
            "summary": summary,
        }
    )

out.sort(key=lambda item: item["number"])
json_text = json.dumps(out, indent=2)
module_text = "// Auto-generated from Bowserinator periodic table dataset\n" "export const elements = " + json_text + ";\n"

target.write_text(module_text, encoding="utf-8")
