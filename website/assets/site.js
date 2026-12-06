"use strict";
(() => {
  const catalog = window.ARCHIVE_CATALOG;
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const collection = catalog.collections.find(item => item.id === params.get("collection"));
  const view = params.get("view") || "home";
  let query = params.get("q") || "";
  let page = 1;
  const pageSize = 25;
  const fileWord = count => `${count} ${count === 1 ? "file" : "files"}`;
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function link(text, href) {
    const node = element("a", text);
    node.href = href;
    return node;
  }
  function collectionRow(item) {
    const row = element("div", undefined, "dataset");
    row.append(link(item.title, `?collection=${encodeURIComponent(item.id)}`), element("span", fileWord(item.count)));
    return row;
  }
  for (const item of catalog.collections.filter(item => item.id.startsWith("data-set-"))) $("datasets").append(collectionRow(item));
  for (const item of catalog.collections.filter(item => !item.id.startsWith("data-set-"))) {
    const group = element("details", undefined, "collection-group");
    const body = element("div", undefined, "collection-body");
    body.append(element("p", `${fileWord(item.count)} published in this collection.`), link("View files", `?collection=${encodeURIComponent(item.id)}`));
    group.append(element("summary", item.title), body);
    $("other-collections").append(group);
  }
  $("sidebar-count").textContent = catalog.files.length ? `${fileWord(catalog.files.length)} available to read.` : "No files published yet.";
  $("total-count").textContent = fileWord(catalog.files.length);
  $("search").value = query;
  const nav = view === "about" ? "about" : collection || query || view === "files" ? "files" : "home";
  document.querySelectorAll(`[data-nav="${nav}"], [data-side="${nav}"]`).forEach(node => node.setAttribute("aria-current", "page"));

  function card(file) {
    const article = element("article", undefined, "file");
    const heading = element("h3");
    heading.append(link(file.title, `reader.html?id=${encodeURIComponent(file.id)}`));
    const meta = element("div", undefined, "file-meta");
    meta.append(element("span", file.id), element("span", file.collection_title), element("span", `PDF · ${file.size_label}`));
    if (file.published) meta.append(element("span", `Published ${file.published}`));
    if (file.original_pages) meta.append(element("span", `${file.original_pages} original pages`));
    article.append(heading, meta);
    if (file.description) article.append(element("p", file.description, "file-description"));
    if (file.recovery_note) article.append(element("p", file.recovery_note, "file-note"));
    const actions = element("div", undefined, "file-actions");
    const download = link("Download PDF", file.path);
    download.download = file.filename;
    actions.append(link("Read & scroll", `reader.html?id=${encodeURIComponent(file.id)}`), download);
    if (file.restored_pages?.length) actions.append(link("Jump to restored text", `reader.html?id=${encodeURIComponent(file.id)}#page=${file.restored_pages[0]}`));
    if (file.source_url) actions.append(link("Original DOJ file", file.source_url));
    article.append(actions);
    return article;
  }
  function render() {
    const searching = Boolean(query.trim());
    const showResults = searching || Boolean(collection) || view === "files";
    $("collections").hidden = showResults;
    $("results").hidden = !showResults;
    if (!showResults) return;
    let files = catalog.files.filter(file => !collection || file.collection === collection.id);
    const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    files = files.filter(file => words.every(word => `${file.id} ${file.title} ${file.description} ${file.collection_title} ${(file.restorations || []).map(r => r.value).join(" ")}`.toLowerCase().includes(word)));
    const sort = $("sort").value;
    files.sort((a,b) => sort === "newest" ? b.published.localeCompare(a.published) || a.id.localeCompare(b.id) : sort === "title" ? a.title.localeCompare(b.title) : a.id.localeCompare(b.id, undefined, {numeric:true}));
    const pages = Math.max(1, Math.ceil(files.length / pageSize));
    page = Math.min(page, pages);
    $("result-count").textContent = searching ? `${fileWord(files.length)} matching “${query}”${collection ? ` in ${collection.title}` : ""}` : `${fileWord(files.length)} available`;
    $("results-heading").textContent = searching ? "Search results" : "Published files";
    $("file-list").replaceChildren();
    for (const file of files.slice((page-1)*pageSize,page*pageSize)) $("file-list").append(card(file));
    if (!files.length) {
      const empty = element("div", undefined, "empty");
      empty.append(element("h3", searching ? "No matching files" : "No files published yet"), element("p", searching ? "Try a different file number or a shorter search." : "Recovered editions will appear here as they are published."), link("Browse all collections", "./"));
      $("file-list").append(empty);
    }
    $("pagination").replaceChildren();
    if (pages > 1) {
      for (const [text, direction] of [["Previous",-1],["Next",1]]) {
        const button = element("button", text);
        button.type = "button";
        button.disabled = direction === -1 ? page === 1 : page === pages;
        button.addEventListener("click", () => { page += direction; render(); $("results-heading").focus(); });
        if(direction === 1) $("pagination").append(element("span", `Page ${page} of ${pages}`));
        $("pagination").append(button);
      }
    }
  }
  if (view === "about") {
    $("page-title").textContent = "About this archive";
    $("page-lead").textContent = "Public access to recovered text and its comparison sources.";
    $("library-view").hidden = true;
    $("about-view").hidden = false;
  } else {
    if (collection) {
      $("page-title").textContent = `${collection.title} files`;
      $("page-lead").textContent = `Highlighted recovery editions from ${collection.title}.`;
    } else if (view === "files") {
      $("page-title").textContent = "Search the library";
      $("page-lead").textContent = "Find a published document by file number, title, or keyword.";
    }
    render();
  }
  $("crumb").textContent = $("page-title").textContent;
  document.title = `${$("page-title").textContent} | Epstein Library`;
  $("search-form").addEventListener("submit", event => {
    event.preventDefault();
    query = $("search").value.trim(); page = 1;
    const next = new URL(location.href);
    if(query) next.searchParams.set("q",query); else next.searchParams.delete("q");
    history.replaceState(null,"",next);
    render();
    if (!$("results").hidden) $("results-heading").focus();
  });
  $("search").addEventListener("input", () => {
    if (!$("search").value) { query="";page=1;const next=new URL(location.href);next.searchParams.delete("q");history.replaceState(null,"",next);render(); }
  });
  $("sort").addEventListener("change", () => {page=1;render();});
})();
