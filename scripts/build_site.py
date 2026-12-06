"""Build the public display site from website assets and the explicit files folder."""
import argparse
import hashlib
import html
import json
import shutil
from datetime import date
from pathlib import Path
from urllib.parse import quote, urlparse

ROOT = Path(__file__).resolve().parents[1]
COLLECTIONS = [(f"data-set-{i}", f"Data Set {i}") for i in range(1, 13)] + [
    ("court-records", "Court records"),
    ("foia", "Freedom of Information Act (FOIA)"),
    ("prior-disclosures", "Prior DOJ disclosures"),
]


def build(source, output):
    source, output = Path(source).resolve(), Path(output).resolve()
    if source == output or source in output.parents or output in source.parents:
        raise ValueError("The output must be separate from the source directory.")
    if output.exists() and any(output.iterdir()):
        if not (output / ".archive-build").is_file():
            raise ValueError("Output is nonempty and is not a previous archive build.")
        shutil.rmtree(output)
    output.mkdir(parents=True, exist_ok=True)
    (output / ".archive-build").touch()
    files = []
    allowed = dict(COLLECTIONS)
    files_dir = source / "files"
    for path in sorted(files_dir.rglob("*")):
        if path.suffix.lower() != ".pdf" or not path.is_file():
            continue
        if path.is_symlink() or files_dir.resolve() not in path.resolve().parents:
            raise ValueError("PDFs must be regular files inside website/files.")
        relative = path.relative_to(files_dir)
        if len(relative.parts) != 2 or relative.parts[0] not in allowed:
            raise ValueError(f"Put {relative} directly inside a collection folder.")
        with path.open("rb") as stream:
            if stream.read(5) != b"%PDF-":
                raise ValueError(f"Not a PDF: {relative}")
        sidecar = path.with_suffix(".json")
        if sidecar.is_symlink():
            raise ValueError("Metadata must be a regular file.")
        meta = json.loads(sidecar.read_text()) if sidecar.exists() else {}
        if not isinstance(meta, dict):
            raise ValueError(f"Metadata must be an object: {relative}")
        for key in ("title", "id", "description", "published", "source_url", "recovery_note"):
            if key in meta and not isinstance(meta[key], str):
                raise ValueError(f"Metadata {key} must be text: {relative}")
        published = meta.get("published", "")
        if published:
            date.fromisoformat(published)
        numbers = {}
        for key in ("pages", "original_pages", "notes_page"):
            if key in meta:
                if type(meta[key]) is not int or meta[key] < 1:
                    raise ValueError(f"Metadata {key} must be a positive page number: {relative}")
                numbers[key] = meta[key]
        restored_pages = meta.get("restored_pages", [])
        if not isinstance(restored_pages, list) or any(type(p) is not int or p < 1 for p in restored_pages):
            raise ValueError(f"Invalid restored pages: {relative}")
        restorations = meta.get("restorations", [])
        if not isinstance(restorations, list) or any(not isinstance(r, dict) or type(r.get("page")) is not int or r["page"] < 1 or not isinstance(r.get("value"), str) for r in restorations):
            raise ValueError(f"Invalid restorations: {relative}")
        page_sizes = meta.get("page_sizes", [])
        if not isinstance(page_sizes, list) or any(not isinstance(s, list) or len(s) != 2 or any(type(n) not in (int, float) or not 0 < n < float('inf') for n in s) for s in page_sizes):
            raise ValueError(f"Invalid page sizes: {relative}")
        if page_sizes and len(page_sizes) != numbers.get("pages"):
            raise ValueError(f"Page-size count differs from page count: {relative}")
        source_url = meta.get("source_url", "")
        if source_url:
            parsed = urlparse(source_url)
            if parsed.scheme != "https" or parsed.hostname not in ("justice.gov", "www.justice.gov") or parsed.username or parsed.password:
                raise ValueError(f"source_url must link to the original DOJ file: {relative}")
        size = path.stat().st_size
        record = {
            "id": meta.get("id", path.stem), "title": meta.get("title", path.name),
            "filename": path.name, "collection": relative.parts[0],
            "collection_title": allowed[relative.parts[0]],
            "path": "files/" + "/".join(quote(part, safe="") for part in relative.parts),
            "description": meta.get("description", ""), "published": published,
            "source_url": source_url, "recovery_note": meta.get("recovery_note", ""),
            "bytes": size, "size_label": f"{size / 1048576:.1f} MB" if size >= 1048576 else f"{max(1, round(size / 1024))} KB",
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            **numbers, "restored_pages": sorted(set(restored_pages)),
            "restorations": [{"page": r["page"], "value": r["value"]} for r in restorations],
            "page_sizes": page_sizes,
        }
        target = output / "files" / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, target)
        files.append(record)
    for filename in ("index.html",):
        shutil.copyfile(source / filename, output / filename)
    if (source / "reader.html").is_file():
        shutil.copyfile(source / "reader.html", output / "reader.html")
    shutil.copytree(source / "assets", output / "assets")
    catalog = {"collections": [{"id": cid, "title": title, "count": sum(f["collection"] == cid for f in files)} for cid, title in COLLECTIONS], "files": files}
    serialized = json.dumps(catalog, ensure_ascii=True, indent=2)
    (output / "catalog.json").write_text(serialized + "\n")
    (output / "catalog.js").write_text("window.ARCHIVE_CATALOG = " + serialized + ";\n")
    listing = "\n".join(f'<li><a href="{html.escape(f["path"], quote=True)}">{html.escape(f["title"])}</a> — {html.escape(f["collection_title"])}</li>' for f in files)
    empty = "<p>No files published yet. Recovered editions will appear here as they are published.</p>"
    (output / "all-files.html").write_text(f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Complete file list | Epstein Library</title><link rel="stylesheet" href="assets/site.css"><body><div class="independent"><div class="container">Independent archive. Not affiliated with the U.S. Department of Justice.</div></div><main class="container nojs-list"><p><a href="./">Back to the library</a></p><h1>Complete file list</h1>{"<ul>" + listing + "</ul>" if files else empty}</main></body></html>')
    (output / ".nojekyll").touch()
    return catalog


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "website")
    parser.add_argument("--output", type=Path, default=ROOT / "dist" / "site")
    args = parser.parse_args()
    result = build(args.source, args.output)
    print(f"Built {len(result['files'])} published PDFs into {args.output}")
