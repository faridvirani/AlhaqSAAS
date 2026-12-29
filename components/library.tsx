"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, CircleAlert, Download, FileSpreadsheet, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { LibraryBook, LibraryCategory, normalizeLibraryBookCode } from "@/lib/data";
import { deleteLibraryBook, deleteLibraryCategory, saveLibraryBook, saveLibraryCategory, subscribeLibraryBooks, subscribeLibraryCategories, subscribeLibraryIssues } from "@/lib/realtime-data";
import { hasPortfolioWriteAccess, useCurrentPerson } from "@/lib/use-current-person";

export function Library() {
  const { person, loading } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "library");
  const [categories, setCategories] = useState<LibraryCategory[]>([]), [books, setBooks] = useState<LibraryBook[]>([]), [issuedBookIds, setIssuedBookIds] = useState<string[]>([]);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false), [booksLoaded, setBooksLoaded] = useState(false), [issuesLoaded, setIssuesLoaded] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState(""), [categoryForm, setCategoryForm] = useState(false), [bookForm, setBookForm] = useState(false), [editingCategory, setEditingCategory] = useState<LibraryCategory | null>(null), [editingBook, setEditingBook] = useState<LibraryBook | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), [uploadMessage, setUploadMessage] = useState(""), [uploadIssues, setUploadIssues] = useState<string[]>([]), [uploadStatus, setUploadStatus] = useState(""), [bookSearch, setBookSearch] = useState("");
  const [bookCategoryId, setBookCategoryId] = useState("");
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => subscribeLibraryCategories((items) => { setCategories(items); setCategoriesLoaded(true); setSelectedCategoryId((current) => current && (["all-books", "uncategorized", "unverified"].includes(current) || items.some((item) => item.id === current)) ? current : items[0]?.id || "all-books"); }, setError), []);
  useEffect(() => subscribeLibraryBooks((items) => { setBooks(items); setBooksLoaded(true); }, setError), []);
  useEffect(() => subscribeLibraryIssues((items) => { setIssuedBookIds(items.filter((item) => !item.returnedAt).map((item) => item.bookId)); setIssuesLoaded(true); }, setError), []);
  const unassignedBooks = useMemo(() => books.filter((book) => book.categoryId !== "unverified" && !categories.some((category) => category.id === book.categoryId)), [books, categories]);
  const unverifiedBooks = useMemo(() => books.filter((book) => book.categoryId === "unverified"), [books]);
  const selectedCategory = selectedCategoryId === "all-books" ? { id: "all-books", name: "All Books", code: "" } as LibraryCategory : selectedCategoryId === "uncategorized" ? { id: "uncategorized", name: "Unassigned books", code: "" } as LibraryCategory : selectedCategoryId === "unverified" ? { id: "unverified", name: "Unverified Catalog", code: "UNV" } as LibraryCategory : categories.find((item) => item.id === selectedCategoryId) || null;
  const selectedBooks = useMemo(() => selectedCategoryId === "all-books" ? books : selectedCategoryId === "uncategorized" ? unassignedBooks : selectedCategoryId === "unverified" ? unverifiedBooks : books.filter((book) => book.categoryId === selectedCategoryId), [books, selectedCategoryId, unassignedBooks, unverifiedBooks]);
  const visibleBooks = useMemo(() => { const query = bookSearch.trim().toLowerCase(); return query ? selectedBooks.filter((book) => [book.code, book.name, book.author, book.publisher, book.language, book.romanName].some((value) => value?.toLowerCase().includes(query))) : selectedBooks; }, [bookSearch, selectedBooks]);
  const bookCountsByCategory = useMemo(() => books.reduce<Record<string, number>>((counts, book) => { counts[book.categoryId] = (counts[book.categoryId] || 0) + 1; return counts; }, {}), [books]);
  const bookCodeOptions = useMemo(() => Array.from(new Set([
    ...categories.flatMap((category) => [category.code, ...(category.aliases || [])].map((code) => code.trim().toUpperCase())),
    ...books.map((book) => book.code.includes("-") ? book.code.slice(0, book.code.lastIndexOf("-")).trim().toUpperCase() : book.code.trim().toUpperCase()),
  ].filter(Boolean))).sort(), [books, categories]);

  async function downloadWorkbook(workbook: import("exceljs").Workbook, fileName: string) {
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob), anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function exportCatalog() {
    if (!booksLoaded || !issuesLoaded) { setError("The catalog is still loading. Please try exporting again in a moment."); return; }
    try {
      setBusy(true); setError(""); setUploadMessage("");
      const { default: ExcelJS } = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "AlHaq REC"; workbook.created = new Date();
      const sheet = workbook.addWorksheet("Library Catalog", { views: [{ state: "frozen", ySplit: 1 }] });
      sheet.columns = [
        { header: "Category Code", key: "categoryCode", width: 18 },
        { header: "Category", key: "categoryName", width: 24 },
        { header: "Book Code", key: "code", width: 18 },
        { header: "Book Name", key: "name", width: 42 },
        { header: "Publisher", key: "publisher", width: 28 },
        { header: "Language", key: "language", width: 16 },
        { header: "Author", key: "author", width: 30 },
        { header: "Roman Name", key: "romanName", width: 30 },
        { header: "Status", key: "status", width: 16 },
      ];
      books.forEach((book) => sheet.addRow({
        categoryCode: book.categoryCode,
        categoryName: book.categoryName,
        code: book.code,
        name: book.name,
        publisher: book.publisher || "",
        language: book.language || "",
        author: book.author,
        romanName: book.romanName || "",
        status: book.categoryId === "unverified" ? "Unverified" : issuedBookIds.includes(book.id) ? "Issued" : "Available",
      }));
      sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF123B63" } };
      sheet.getRow(1).alignment = { vertical: "middle" };
      sheet.getRow(1).height = 24;
      sheet.autoFilter = { from: "A1", to: `I${Math.max(1, books.length + 1)}` };
      sheet.eachRow((row, index) => { if (index > 1) row.alignment = { vertical: "top", wrapText: true }; });
      await downloadWorkbook(workbook, "library-catalog.xlsx");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to export the library catalog.");
    } finally { setBusy(false); }
  }

  async function downloadUploadTemplate() {
    try {
      setBusy(true); setError(""); setUploadMessage("");
      const { default: ExcelJS } = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "AlHaq REC";
      const catalogSheet = workbook.addWorksheet("Catalog", { views: [{ state: "frozen", ySplit: 1 }] });
      catalogSheet.columns = [
        { header: "Category Code", key: "categoryCode", width: 18 },
        { header: "Book Code", key: "code", width: 18 },
        { header: "Book Name", key: "name", width: 42 },
        { header: "Publisher", key: "publisher", width: 28 },
        { header: "Language", key: "language", width: 16 },
        { header: "Author", key: "author", width: 30 },
        { header: "Roman Name", key: "romanName", width: 30 },
      ];
      catalogSheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      catalogSheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF123B63" } };
      catalogSheet.getRow(1).height = 24;
      const instructions = workbook.addWorksheet("Instructions", { views: [{ showGridLines: false }] });
      instructions.addRows([
        ["Library Catalog Upload Template"],
        ["Add one book per row on the Catalog sheet. Keep the column headers unchanged."],
        ["Rows with a missing or unknown Category Code are added to the Unverified Catalog for review."],
        ["Book Code is independent from Category Code and does not need the category prefix."],
        ["Recommended columns: Category Code, Book Code, Book Name. Publisher, Language, Author, and Roman Name are optional."],
        ["Rows with a missing category code, book code, or book name are saved to the Unverified Catalog. Missing book codes and names get temporary placeholders."],
        ["Upload adds new book codes. Existing or repeated codes are skipped; existing books are not overwritten."],
      ]);
      instructions.getColumn(1).width = 105;
      instructions.getRow(1).font = { bold: true, size: 16, color: { argb: "FF123B63" } };
      instructions.eachRow((row, index) => { if (index > 1) row.alignment = { wrapText: true, vertical: "top" }; });
      await downloadWorkbook(workbook, "library-catalog-upload-template.xlsx");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to create the upload template.");
    } finally { setBusy(false); }
  }

  function cellText(value: unknown) {
    if (typeof value === "string" || typeof value === "number") return String(value).trim();
    if (value && typeof value === "object" && "text" in value) return String((value as { text: unknown }).text ?? "").trim();
    if (value && typeof value === "object" && "result" in value) return String((value as { result: unknown }).result ?? "").trim();
    return "";
  }

  async function uploadCatalog(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!categoriesLoaded || !booksLoaded) { setUploadIssues(["The catalog is still loading. Please try uploading again in a moment."]); return; }
    try {
      setBusy(true); setError(""); setUploadMessage(""); setUploadIssues([]); setUploadStatus("Reading workbook...");
      const { default: ExcelJS } = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      setUploadStatus("Checking rows...");
      const sheet = workbook.getWorksheet("Catalog") || workbook.worksheets[0];
      if (!sheet || sheet.rowCount < 2) throw new Error("The workbook has no book rows to upload.");
      const headerRow = sheet.getRow(1);
      const headers = Array.from({ length: headerRow.cellCount }, (_, index) => cellText(headerRow.getCell(index + 1).value).toLowerCase().replace(/\s+/g, " "));
      const column = (...names: string[]) => headers.findIndex((header) => names.includes(header)) + 1;
      const categoryCodeColumn = column("category code", "categorycode");
      const bookCodeColumn = column("book code", "book code (e.g. an-001)", "code");
      const bookNameColumn = column("book name", "bookname", "title");
      const publisherColumn = column("publisher");
      const languageColumn = column("language");
      const authorColumn = column("author", "speaker / author", "speaker", "speaker/author");
      const romanNameColumn = column("roman name", "romanname");
      const categoryByCode = new Map(categories.flatMap((category) => [category.code, ...(category.aliases || [])].map((code) => [code.trim().toUpperCase(), category] as const)));
      const existingCodes = new Set(books.map((book) => normalizeLibraryBookCode(book.code)));
      const seenCodes = new Set<string>();
      const rowsToImport: { rowNumber: number; category: LibraryCategory | null; categoryCode: string; code: string; name: string; publisher: string; language: string; author: string; romanName: string; unverified: boolean }[] = [];
      const skipped: string[] = [];
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const categoryCode = categoryCodeColumn ? cellText(row.getCell(categoryCodeColumn).value).toUpperCase() : "";
        const rawCode = bookCodeColumn ? cellText(row.getCell(bookCodeColumn).value) : "";
        const name = bookNameColumn ? cellText(row.getCell(bookNameColumn).value) : "";
        const publisher = publisherColumn ? cellText(row.getCell(publisherColumn).value) : "";
        const language = languageColumn ? cellText(row.getCell(languageColumn).value) : "";
        const author = authorColumn ? cellText(row.getCell(authorColumn).value) : "";
        const romanName = romanNameColumn ? cellText(row.getCell(romanNameColumn).value) : "";
        if (!categoryCode && !rawCode && !name && !publisher && !language && !author && !romanName) return;
        const category = categoryByCode.get(categoryCode) || null;
        const unverified = !category || !rawCode || !name;
        const code = rawCode.trim() || `UNV-${Date.now().toString(36).toUpperCase()}-${rowNumber}`;
        const bookName = name || `Unverified listing (row ${rowNumber})`;
        const duplicateKey = normalizeLibraryBookCode(code);
        if (existingCodes.has(duplicateKey) || seenCodes.has(duplicateKey)) { skipped.push(`Row ${rowNumber}: duplicate book code ${code} was skipped.`); return; }
        seenCodes.add(duplicateKey);
        rowsToImport.push({ rowNumber, category, categoryCode, code, name: bookName, publisher, language, author, romanName, unverified });
      });

      let imported = 0, unverifiedImported = 0, saveIndex = 0;
      setUploadStatus(`Saving 0 of ${rowsToImport.length} books...`);
      for (const row of rowsToImport) {
        saveIndex += 1;
        setUploadStatus(`Saving ${saveIndex} of ${rowsToImport.length} books...`);
        try {
          await saveLibraryBook({
            categoryId: row.unverified ? "unverified" : row.category!.id,
            categoryName: row.unverified ? "Unverified Catalog" : row.category!.name,
            categoryCode: row.unverified ? row.categoryCode || "UNV" : row.category!.code,
            code: row.code,
            name: row.name,
            publisher: row.publisher,
            language: row.language,
            author: row.author,
            romanName: row.romanName,
          });
          imported += 1;
          if (row.unverified) unverifiedImported += 1;
        } catch (reason) {
          skipped.push(`Row ${row.rowNumber}: ${reason instanceof Error ? reason.message : "unable to save this book."}`);
        }
      }
      setUploadMessage(`Imported ${imported} book${imported === 1 ? "" : "s"}; added ${unverifiedImported} to Unverified Catalog; skipped ${skipped.length} row${skipped.length === 1 ? "" : "s"}.`);
      if (skipped.length) setUploadIssues(skipped);
    } catch (reason) {
      setUploadIssues([reason instanceof Error ? reason.message : "Unable to read this catalog workbook."]);
    } finally { setBusy(false); setUploadStatus(""); }
  }

  async function submitCategory(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); try { setBusy(true); setError(""); const id = await saveLibraryCategory({ name: String(form.get("name") || ""), code: String(form.get("code") || ""), aliases: String(form.get("aliases") || "").split(/[,;\n]+/).map((code) => code.trim()).filter(Boolean) }, editingCategory?.id); setSelectedCategoryId(id); setCategoryForm(false); setEditingCategory(null); } catch (e) { setError(e instanceof Error ? e.message : "Unable to save category."); } finally { setBusy(false); } }
  async function submitBook(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget), category = categories.find((item) => item.id === String(form.get("categoryId") || "")), codePrefix = String(form.get("codePrefix") || "").trim(), codeNumber = String(form.get("codeNumber") || "").trim(); if (!category) return setError("Select a category for this book."); if (!codePrefix || !codeNumber) return setError("Select a code and enter its number."); const code = `${codePrefix}-${codeNumber}`; try { setBusy(true); setError(""); await saveLibraryBook({ categoryId: category.id, categoryName: category.name, categoryCode: category.code, code, name: String(form.get("name") || ""), publisher: String(form.get("publisher") || ""), language: String(form.get("language") || ""), author: String(form.get("author") || ""), romanName: String(form.get("romanName") || "") }, editingBook?.id); setBookForm(false); setEditingBook(null); } catch (e) { setError(e instanceof Error ? e.message : "Unable to save book."); } finally { setBusy(false); } }
  async function deleteBook(book: LibraryBook) { if (!window.confirm(`Delete “${book.name}” from the catalog?`)) return; try { await deleteLibraryBook(book.id); } catch (e) { setError(e instanceof Error ? e.message : "Unable to delete book."); } }
  async function deleteCategory(category: LibraryCategory) { if (!window.confirm(`Delete category “${category.name}”?`)) return; try { await deleteLibraryCategory(category.id); } catch (e) { setError(e instanceof Error ? e.message : "Unable to delete category."); } }

  return <AppShell><PageHeader title="Library Catalog" subtitle="Select a category to open its book table." action={<Link href="/portfolio/library/manage" className="btn-secondary">Issue & Return</Link>} />
    {error && <p className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
    {uploadMessage && <p className="mb-4 whitespace-pre-wrap rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{uploadMessage}</p>}
    {loading ? <p className="text-sm text-slate-500">Checking Library access...</p> : <div className="space-y-4">
      <section className="card p-3"><div className="flex flex-wrap items-center gap-2"><span className="mr-2 text-sm font-semibold text-slate-600">Categories</span><button onClick={() => { setSelectedCategoryId("all-books"); setBookForm(false); }} className={`rounded-lg border px-3 py-2 text-sm font-semibold ${selectedCategoryId === "all-books" ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>All Books ({books.length})</button>{categories.map((category) => <button key={category.id} onClick={() => { setSelectedCategoryId(category.id); setBookForm(false); }} className={`rounded-lg border px-3 py-2 text-sm font-semibold ${selectedCategoryId === category.id ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{category.name} <span className="text-xs opacity-75">({[category.code, ...(category.aliases || [])].join(", ")}) · {bookCountsByCategory[category.id] || 0}</span></button>)}{unverifiedBooks.length > 0 && <button onClick={() => { setSelectedCategoryId("unverified"); setBookForm(false); }} className={`rounded-lg border px-3 py-2 text-sm font-semibold ${selectedCategoryId === "unverified" ? "border-rose-600 bg-rose-600 text-white" : "border-rose-200 text-rose-800 hover:bg-rose-50"}`}>Unverified Catalog ({unverifiedBooks.length})</button>}{unassignedBooks.length > 0 && <button onClick={() => { setSelectedCategoryId("uncategorized"); setBookForm(false); }} className={`rounded-lg border px-3 py-2 text-sm font-semibold ${selectedCategoryId === "uncategorized" ? "border-amber-600 bg-amber-500 text-white" : "border-amber-200 text-amber-800 hover:bg-amber-50"}`}>Unassigned ({unassignedBooks.length})</button>}{canWrite && <button className="btn-secondary" onClick={() => { setEditingCategory(null); setCategoryForm(true); }}><Plus size={15} /> Category</button>}</div></section>
      {!selectedCategory ? <section className="card p-8 text-center"><BookOpen className="mx-auto h-8 w-8 text-blue-500" /><h2 className="mt-3 font-bold text-slate-900">Create your first category</h2><p className="mt-1 text-sm text-slate-500">Example: Animal with category code AN.</p></section> : <section className="card overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3"><div><h2 className="font-bold text-slate-900">{selectedCategory.name}</h2><p className="text-xs text-slate-500">{selectedCategory.code ? <>Category code: <b>{selectedCategory.code}</b></> : selectedCategoryId === "all-books" ? `${books.length} books in the catalog` : selectedCategoryId === "uncategorized" ? "Books without an assigned category" : "Choose a category when editing a book to assign it."}</p></div><div className="flex flex-wrap items-center gap-2">{canWrite && selectedCategoryId !== "uncategorized" && selectedCategoryId !== "unverified" && selectedCategoryId !== "all-books" && <><button className="btn-icon" title="Edit category" onClick={() => { setEditingCategory(selectedCategory); setCategoryForm(true); }}><Pencil size={15} /></button><button className="btn-icon text-rose-600" title="Delete category" onClick={() => deleteCategory(selectedCategory)}><Trash2 size={15} /></button><button type="button" className="btn-secondary" onClick={() => void downloadUploadTemplate()} disabled={busy}><FileSpreadsheet size={16} /> Template</button><button type="button" className="btn-secondary" onClick={() => uploadInputRef.current?.click()} disabled={busy || !categoriesLoaded || !booksLoaded}><Upload size={16} /> Upload Excel</button><input ref={uploadInputRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(event) => void uploadCatalog(event)} /></>}{canWrite && selectedCategoryId === "all-books" && <><button type="button" className="btn-secondary" onClick={() => void downloadUploadTemplate()} disabled={busy}><FileSpreadsheet size={16} /> Template</button><button type="button" className="btn-secondary" onClick={() => uploadInputRef.current?.click()} disabled={busy || !categoriesLoaded || !booksLoaded}><Upload size={16} /> Upload Excel</button><input ref={uploadInputRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(event) => void uploadCatalog(event)} /></>}<button type="button" className="btn-secondary" onClick={() => void exportCatalog()} disabled={busy || !booksLoaded || !issuesLoaded}><Download size={16} /> Export Excel</button>{canWrite && selectedCategoryId !== "uncategorized" && selectedCategoryId !== "unverified" && selectedCategoryId !== "all-books" && <button className="btn-primary" onClick={() => { setEditingBook(null); setBookCategoryId(selectedCategory.id); setBookForm((current) => !current); }}><Plus size={15} /> Add book</button>}</div></div>{bookForm && canWrite && <form onSubmit={submitBook} className="grid items-end gap-4 border-b border-blue-100 bg-blue-50/50 p-5 sm:grid-cols-2 xl:grid-cols-4">
        <label className="field flex min-w-0 flex-col gap-1"><span className="text-xs font-semibold text-slate-600">Category</span><select className="input h-11 w-full" name="categoryId" value={categories.some((category) => category.id === bookCategoryId) ? bookCategoryId : ""} onChange={(event) => setBookCategoryId(event.target.value)} required><option value="" disabled>Select a category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name} ({category.code})</option>)}</select></label>
        <label className="field flex min-w-0 flex-col gap-1"><span className="text-xs font-semibold text-slate-600">Book code</span><div className="flex gap-2"><select className="input h-11 w-28 shrink-0" name="codePrefix" defaultValue={editingBook?.code.includes("-") ? editingBook.code.slice(0, editingBook.code.lastIndexOf("-")).toUpperCase() : ""} required><option value="" disabled>Code</option>{bookCodeOptions.map((code) => <option key={code} value={code}>{code}</option>)}</select><input className="input h-11 min-w-0 w-full" name="codeNumber" defaultValue={editingBook?.code.split("-").pop() || ""} placeholder="001" required /></div></label>
        <label className="field flex min-w-0 flex-col gap-1"><span className="text-xs font-semibold text-slate-600">Name of book</span><input className="input h-11 w-full" name="name" defaultValue={editingBook?.name || ""} required /></label>
        <label className="field flex min-w-0 flex-col gap-1"><span className="text-xs font-semibold text-slate-600">Publisher</span><input className="input h-11 w-full" name="publisher" defaultValue={editingBook?.publisher || ""} /></label>
        <label className="field flex min-w-0 flex-col gap-1"><span className="text-xs font-semibold text-slate-600">Language</span><select className="input h-11 w-full" name="language" defaultValue={editingBook?.language || "English"}><option>Urdu</option><option>English</option><option>Other</option></select></label>
        <label className="field flex min-w-0 flex-col gap-1"><span className="text-xs font-semibold text-slate-600">Author</span><input className="input h-11 w-full" name="author" defaultValue={editingBook?.author || ""} /></label>
        <label className="field flex min-w-0 flex-col gap-1"><span className="text-xs font-semibold text-slate-600">Roman name</span><input className="input h-11 w-full" name="romanName" defaultValue={editingBook?.romanName || ""} /></label>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => { setBookForm(false); setEditingBook(null); }}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? "Saving..." : "Save book"}</button></div>
      </form>}<div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3"><label className="relative block w-full sm:max-w-md"><Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><input className="input h-10 w-full pl-9" type="search" value={bookSearch} onChange={(event) => setBookSearch(event.target.value)} placeholder="Search books by code, title, author..." aria-label="Search books" /></label><span className="text-sm text-slate-500">Showing {visibleBooks.length} of {selectedBooks.length} books</span></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Book name</th><th className="px-4 py-3">Publisher</th><th className="px-4 py-3">Language</th><th className="px-4 py-3">Author</th><th className="px-4 py-3">Roman name</th><th className="px-4 py-3">Status</th><th /></tr></thead><tbody className="divide-y divide-slate-100">{visibleBooks.map((book) => { const unverified = book.categoryId === "unverified", available = !issuedBookIds.includes(book.id); return <tr key={book.id}><td className="px-4 py-3 font-semibold">{book.code}</td><td className="px-4 py-3">{book.name}</td><td className="px-4 py-3">{book.publisher || "—"}</td><td className="px-4 py-3">{book.language || "—"}</td><td className="px-4 py-3">{book.author || "—"}</td><td className="px-4 py-3">{book.romanName || "—"}</td><td className="px-4 py-3"><Badge tone={unverified ? "rose" : available ? "green" : "amber"}>{unverified ? "Unverified" : available ? "Available" : "Issued"}</Badge></td><td className="px-4 py-3 text-right">{canWrite && <span className="inline-flex gap-1"><button className="btn-icon" onClick={() => { setEditingBook(book); setBookCategoryId(categories.some((category) => category.id === book.categoryId) ? book.categoryId : ""); setBookForm(true); }}><Pencil size={15} /></button><button className="btn-icon text-rose-600" onClick={() => deleteBook(book)}><Trash2 size={15} /></button></span>}</td></tr>; })}</tbody></table>{!visibleBooks.length && <Empty text={bookSearch.trim() ? "No books match your search." : "No books in this section yet."} />}</div></section>}
    </div>}
    {categoryForm && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/30 p-4"><form onSubmit={submitCategory} className="card w-full max-w-md p-5"><h2 className="text-lg font-bold">{editingCategory ? "Edit category" : "Add category"}</h2><div className="mt-4 grid gap-4"><label className="field flex flex-col gap-1.5"><span>Category name</span><input className="input h-11 w-full" name="name" defaultValue={editingCategory?.name || ""} placeholder="Animal" required /></label><label className="field flex flex-col gap-1.5"><span>Category code</span><input className="input h-11 w-full" name="code" defaultValue={editingCategory?.code || ""} placeholder="AN" maxLength={6} required /></label><label className="field flex flex-col gap-1.5"><span>Additional codes</span><input className="input h-11 w-full" name="aliases" defaultValue={(editingCategory?.aliases || []).join(", ")} placeholder="IS, ISS" /><span className="text-xs text-slate-500">Optional. Separate codes with commas. Each code can identify this category.</span></label></div><div className="mt-5 flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setCategoryForm(false)}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? "Saving..." : "Save category"}</button></div></form></div>}
    {uploadStatus && <div className="fixed inset-0 z-[55] grid place-items-center bg-slate-950/40 p-4"><section className="card flex w-full max-w-sm items-center gap-4 p-5 shadow-2xl" role="status" aria-live="polite"><span className="h-8 w-8 shrink-0 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" /><div><h2 className="font-bold text-slate-900">Uploading catalog</h2><p className="mt-1 text-sm text-slate-600">{uploadStatus}</p><p className="mt-2 text-xs text-slate-500">Please keep this page open until it finishes.</p></div></section></div>}
    {uploadIssues.length > 0 && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/40 p-4" role="presentation"><section className="card w-full max-w-2xl p-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="upload-issues-title"><div className="flex items-start gap-3"><CircleAlert className="mt-0.5 shrink-0 text-rose-600" size={22} /><div className="min-w-0 flex-1"><h2 id="upload-issues-title" className="text-lg font-bold text-slate-900">Catalog upload issues</h2><p className="mt-1 text-sm text-slate-600">{uploadIssues.length} row{uploadIssues.length === 1 ? " needs" : "s need"} attention. Review the details below.</p></div></div><ul className="mt-4 max-h-[55vh] space-y-2 overflow-y-auto rounded-xl border border-rose-100 bg-rose-50/60 p-4 text-sm text-slate-700">{uploadIssues.map((issue, index) => <li key={`${index}-${issue}`} className="break-words">{issue}</li>)}</ul><div className="mt-5 flex justify-end"><button type="button" className="btn-primary" onClick={() => setUploadIssues([])}>Close</button></div></section></div>}
  </AppShell>;
}
