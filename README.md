# Public library

[Open the live library](https://kvngnsn.github.io/epstein-library/) · [Upload folder on GitHub](https://github.com/kvngnsn/epstein-library/tree/main/website/files)

A static, display-only library for **17 full-document recovery editions with 25 verified restorations highlighted in yellow**. The editions preserve all **1,212 original pages** and append 18 pages of source notes. The reader scrolls through the full document, offers zoom and page controls, and jumps directly to restored text or source notes. These remain partial recoveries: other redactions retain their released appearance.

The layout follows [DOJ Disclosures](https://www.justice.gov/epstein/doj-disclosures): navy masthead, library navigation, collection accordions and file lists. It is labeled as an independent archive.

## Publish through GitHub

1. Open [`website/files`](https://github.com/kvngnsn/epstein-library/tree/main/website/files) and choose the original collection, such as `data-set-8`.
2. Use **Add file → Upload files** to add your publication-ready PDF. Keep its DOJ file number in the filename, for example `EFTA00013555.pdf`.
3. Commit to `main`. The **Publish library** action rebuilds and deploys the site automatically.

The public site has no upload interface or credentials. GitHub handles file management. You can upload multiple PDFs in one commit. A PDF is published because you placed it in this publication folder; the site does not inspect it or certify its recovery, approval, or privacy status. Use the recovery project's existing review process before placing an edition here. No source corpus, candidate report, or recovery workspace is copied into the Pages artifact.

To remove an edition, delete its PDF and optional metadata file in GitHub, then commit. The next deployment removes it from the live catalogue and downloads. Git history and copies already downloaded are separate.

## Optional descriptions

A PDF works without metadata. To add context, upload a JSON file alongside it with the same stem, such as `EFTA00013555.json`:

```json
{
  "id": "EFTA00013555",
  "title": "DOJ prosecution-review decision",
  "published": "2026-12-05",
  "description": "A short description of this edition.",
  "source_url": "https://www.justice.gov/epstein/files/DataSet%208/EFTA00013555.pdf",
  "recovery_note": "State exactly what was restored, supporting sources, and remaining uncertainty."
}
```

That is a format example, **not a statement that the named file has been recovered**. Dates are `YYYY-MM-DD`. Source links point to justice.gov. Only the listed metadata fields are used. Titles, descriptions, and restored text are searchable; full original-page OCR search is not included. IDs and titles default to the filename. “Newest first” uses the optional `published` date; undated editions follow dated ones.

## Local preview

From the `epstein-library` repository root:

```sh
python3 scripts/build_site.py
python3 -m http.server 8766 --directory dist/site --bind 127.0.0.1
```

Open `http://127.0.0.1:8766`. Use the local HTTP server for the scrolling PDF reader. `dist/` is ignored by Git. The reader bundles PDF.js 6.5.438 locally; it uses no external CDN, fonts, analytics, or runtime services. PDF.js attribution and license are included under `website/assets/pdfjs/`. `all-files.html` supplies a JavaScript-free file list.

## Hosting

The workflow is `.github/workflows/pages.yml`. In repository **Settings → Pages**, the source is **GitHub Actions**. Only `dist/site` is deployed, in this separate public repository. The recovery repository and its research notes remain private. [GitHub's documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) explains private-repository plan support. [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) include a 1 GB published-site maximum; GitHub's browser uploader also has its own file-size limits. Those are hosting constraints, not new project restrictions.

## Design reference

The source site's palette informed navy `#162e51`, link blue `#005ea2`, text `#1b1b1b`, gray `#f0f0f0` and a restrained gold rule `#d6b66a`. Georgia headings and Arial text keep the publication self-contained. The government seal and official-government banner are replaced with this archive's own document mark and attribution. Collection structure follows the live DOJ page checked December 5, 2026.
