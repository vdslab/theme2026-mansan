"""Download Wikidata deity and monster candidates and their entity JSON."""

import argparse
import gzip
import json
import re
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

QUERY_URL = "https://query.wikidata.org/sparql"
ENTITY_URL = "https://www.wikidata.org/w/api.php"
DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "data/raw/wikidata"
USER_AGENT = "MansanMythologyStudy/1.0 (https://github.com/vdslab/theme2026-mansan)"
CANDIDATE_QUERY = """
SELECT DISTINCT ?item WHERE {
  {
    SELECT DISTINCT ?type WHERE {
      { wd:Q178885 ^wdt:P279* ?type }
      UNION
      { wd:Q276453 ^wdt:P279* ?type }
    }
  }
  ?item wdt:P31 ?type .
  hint:Prior hint:runLast true .
}
"""


def request_json(endpoint, params):
    request = Request(
        endpoint + "?" + urlencode(params),
        headers={"User-Agent": USER_AGENT, "Accept-Encoding": "gzip"},
    )
    for attempt in range(5):
        retry_after = ""
        try:
            with urlopen(request, timeout=90) as response:
                raw = response.read()
                if response.headers.get("Content-Encoding") == "gzip":
                    raw = gzip.decompress(raw)
            data = json.loads(raw)
            if "error" not in data:
                return data
            error = data["error"]
            if error.get("code") not in {"maxlag", "ratelimited"}:
                raise RuntimeError(f"Wikidata API: {error}")
        except HTTPError as exc:
            if exc.code not in {429, 500, 502, 503, 504}:
                raise
            error = exc
            retry_after = exc.headers.get("Retry-After", "")
        except (URLError, TimeoutError) as exc:
            error = exc
        if attempt == 4:
            raise RuntimeError(f"Wikidata request failed: {error}")
        delay = max(2 ** (attempt + 1), int(retry_after) if retry_after.isdigit() else 0)
        print(f"再試行まで {delay} 秒: {error}", file=sys.stderr, flush=True)
        time.sleep(delay)


def save_json(path, data, *, indent=None):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=indent) + "\n", encoding="utf-8")
    temporary.replace(path)


def fetch_all(output):
    output.mkdir(parents=True, exist_ok=True)
    candidates_path = output / "candidates.json"
    if candidates_path.exists():
        candidates = json.loads(candidates_path.read_text(encoding="utf-8"))
    else:
        candidates = request_json(QUERY_URL, {"query": CANDIDATE_QUERY, "format": "json"})
        save_json(candidates_path, candidates)

    rows = candidates["results"]["bindings"]
    ids = {row["item"]["value"].rsplit("/", 1)[-1] for row in rows}
    if not ids or any(not re.fullmatch(r"Q[1-9][0-9]*", qid) for qid in ids):
        raise ValueError("候補一覧に有効なQIDがありません、または不正なQIDが含まれます")
    ids = sorted(ids, key=lambda qid: int(qid[1:]))
    batches = [ids[i:i + 50] for i in range(0, len(ids), 50)]
    print(f"{len(ids):,}件を {len(batches)} バッチで取得します", flush=True)

    missing = []
    for index, batch in enumerate(batches, start=1):
        path = output / f"batch-{index:03}.json"
        data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
        reused = data is not None and set(data.get("entities", {})) == set(batch)
        if not reused:
            data = request_json(ENTITY_URL, {
                "action": "wbgetentities",
                "ids": "|".join(batch),
                "props": "info|labels|descriptions|aliases|claims|sitelinks",
                "format": "json",
            })
            if set(data.get("entities", {})) != set(batch):
                raise ValueError(f"バッチ {index} の応答に要求したQIDが揃っていません")
            save_json(path, data)
        missing.extend(qid for qid in batch if "missing" in data["entities"][qid])
        status = "保存済み" if reused else "取得済み"
        print(f"{index}/{len(batches)} {status}", flush=True)
        if not reused and index < len(batches):
            time.sleep(0.25)

    save_json(output / "summary.json", {
        "requested": len(ids),
        "retrieved": len(ids) - len(missing),
        "missing": missing,
        "batchCount": len(batches),
    })
    print(f"完了 {len(ids) - len(missing):,}/{len(ids):,}件 → {output}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    try:
        fetch_all(args.output)
    except (OSError, KeyError, TypeError, ValueError, RuntimeError) as error:
        parser.exit(1, f"取得を中断しました。同じコマンドで再開できます。\n{error}\n")


if __name__ == "__main__":
    main()
