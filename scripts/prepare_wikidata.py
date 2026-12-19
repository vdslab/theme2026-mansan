"""Turn downloaded Wikidata batches into nodes, relationships and a filter report."""

import argparse
from collections import Counter
import json
from pathlib import Path
import re

from fetch_wikidata import DEFAULT_OUTPUT, save_json

ROOT = Path(__file__).resolve().parents[1]
QID = re.compile(r"Q[1-9][0-9]*")
CULTURES = {
    "greek": ("Greek", "Hellenic", "ギリシャ"),
    "norse": ("Norse", "北欧"),
    "japanese": ("Japanese", "日本"),
    "egyptian": ("Egyptian", "エジプト"),
    "hindu": ("Hindu", "Vedic", "ヒンドゥー"),
    "roman": ("Roman", "ローマ"),
    "chinese": ("Chinese", "中国"),
    "celtic": ("Celtic", "ケルト"),
    "slavic": ("Slavic", "スラヴ"),
    "mesopotamian": ("Mesopotamian", "Sumerian", "Babylonian", "Akkadian"),
    "aztec": ("Aztec", "アステカ"),
    "maya": ("Maya", "Mayan", "マヤ"),
    "yoruba": ("Yoruba", "ヨルバ"),
}
CULTURE_IDS = {
    "Q22989102": "greek", "Q101609": "greek",
    "Q16513881": "norse", "Q170358": "norse",
    "Q60994492": "japanese", "Q60995523": "japanese", "Q2366503": "japanese",
}
# Convert specialised classes to the same concepts used by explicit domains.
DOMAIN_CLASSES = {
    "Q842697": "Q83301",    # thunder deity → thunder
    "Q511056": "Q525",     # solar deity → Sun
}
TRAIT_CLASSES = {
    "Q16326794": "mythological-serpent",
    "Q2366503": "dragon",
}
RELATIONSHIPS = {
    "P22": ("parentOf", "reverse"),
    "P25": ("parentOf", "reverse"),
    "P40": ("parentOf", "forward"),
    "P3373": ("siblingOf", "symmetric"),
    "P26": ("spouseOf", "symmetric"),
    "P7047": ("enemyOf", "symmetric"),
    "P157": ("killedBy", "forward"),
}


def value(entity, field, language):
    return entity.get(field, {}).get(language, {}).get("value") or None


def claims(entity, property_id):
    result = []
    for statement in entity.get("claims", {}).get(property_id, []):
        if statement.get("rank") == "deprecated":
            continue
        raw = statement.get("mainsnak", {}).get("datavalue", {}).get("value")
        if isinstance(raw, dict):
            raw = raw.get("id")
        if isinstance(raw, str) and raw:
            result.append((raw, statement.get("id")))
    return result


def values(entity, property_id):
    return {raw for raw, _ in claims(entity, property_id)}


def culture_from(entity, classifications):
    explicit = {CULTURE_IDS[qid] for qid in classifications if qid in CULTURE_IDS}
    description = " ".join(value(entity, "descriptions", lang) or "" for lang in ("en", "ja"))
    matches = set()
    for culture, terms in CULTURES.items():
        for term in terms:
            pattern = (rf"\b{re.escape(term)}\s+(?:mythology|folklore|(?:solar |water |thunder )?"
                       r"(?:god(?:dess)?|deity|dragon|serpent|monster|mythical creature))\b"
                       if term.isascii() else rf"{term}(?:の)?(?:神話|民間伝承|神|竜|怪物)")
            if re.search(pattern, description, re.IGNORECASE):
                matches.add(culture)
    evidence = explicit | matches
    return next(iter(evidence)) if len(evidence) == 1 else None


def make_node(qid, entity, known_weapons):
    categories = values(entity, "P31")
    mythology = culture_from(entity, categories | values(entity, "P361"))
    domains = {item for item in values(entity, "P2925") if QID.fullmatch(item)}
    domains.update(DOMAIN_CLASSES[item] for item in categories if item in DOMAIN_CLASSES)
    traits = {TRAIT_CLASSES[item] for item in categories if item in TRAIT_CLASSES}
    weapons = values(entity, "P520") | (values(entity, "P2283") & known_weapons)
    description = value(entity, "descriptions", "en")
    kind = (
        "monster" if traits or "Q276453" in categories
        else "deity" if categories & (set(DOMAIN_CLASSES) | {"Q178885", "Q22989102", "Q16513881", "Q60994492", "Q60995523"})
        else "unknown"
    )
    return {
        "id": qid,
        "name": value(entity, "labels", "en") or value(entity, "labels", "ja") or qid,
        "nameJa": value(entity, "labels", "ja"),
        "mythology": mythology,
        "kind": kind,
        "domains": sorted(domains) or None,
        "traits": sorted(traits) or None,
        "images": sorted(values(entity, "P18")) or None,
        "weapons": sorted(weapons) or None,
        "symbols": None,
        "description": value(entity, "descriptions", "ja") or description,
        "sourceUrl": f"https://www.wikidata.org/wiki/{qid}",
    }


def prepare(raw, output, report_path):
    entities = {}
    for path in sorted(raw.glob("batch-*.json")):
        entities.update(json.loads(path.read_text(encoding="utf-8"))["entities"])
    if not entities:
        raise ValueError(f"{raw} に取得済みバッチがありません")

    summary_path = raw / "summary.json"
    if summary_path.exists():
        download = json.loads(summary_path.read_text(encoding="utf-8"))
        if len(entities) != download["requested"]:
            raise ValueError("バッチ内のID数が取得時の集計と一致しません")

    known_weapons = set().union(*(values(entity, "P520") for entity in entities.values()))
    nodes = {}
    excluded = Counter()
    for qid, entity in entities.items():
        if not QID.fullmatch(qid) or "missing" in entity or entity.get("id") != qid:
            excluded["invalid_or_missing_entity"] += 1
            continue
        node = make_node(qid, entity, known_weapons)
        if not node["mythology"]:
            excluded["unknown_or_ambiguous_mythology"] += 1
        elif not node["domains"] and not node["traits"]:
            excluded["no_comparable_attributes"] += 1
        else:
            nodes[qid] = node

    links = {}
    for qid in nodes:
        for prop, (kind, direction) in RELATIONSHIPS.items():
            for other, statement_id in claims(entities[qid], prop):
                if other not in nodes or other == qid:
                    continue
                if direction == "symmetric":
                    source, target = sorted((qid, other))
                elif direction == "reverse":
                    source, target = other, qid
                else:
                    source, target = qid, other
                url = f"https://www.wikidata.org/wiki/{qid}"
                if statement_id:
                    url += f"#{prop}"
                key = source, target, kind
                links.setdefault(key, {"source": source, "target": target, "type": kind, "sourceUrl": url})

    report = {
        "inputCount": len(entities),
        "nodeCount": len(nodes),
        "linkCount": len(links),
        "excludedByFirstReason": dict(sorted(excluded.items())),
        "nodesByMythology": dict(sorted(Counter(node["mythology"] for node in nodes.values()).items())),
        "linksByType": dict(sorted(Counter(link["type"] for link in links.values()).items())),
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    save_json(output, {"nodes": list(nodes.values()), "links": list(links.values())}, indent=2)
    save_json(report_path, report)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--output", type=Path, default=ROOT / "public/data/wikidata.json")
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    try:
        report = prepare(args.raw, args.output, args.report or args.raw / "preprocessing-summary.json")
    except (OSError, KeyError, ValueError) as error:
        parser.exit(1, f"整形に失敗しました。{error}\n")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
