
"use strict";

// ========================================
// 1. MACHINE INVENTORY
// ========================================

const $ = id => document.getElementById(id);

const groups = [
  ["Emergency 1 — Snack", [2]],
  ["Emergency 1 — Sandwich", [18]],
  ["Emergency 2 — Hot drinks", [1]],
  ["Emergency 2 — Select", [5]],

  ["Select machines",
    [7, 9, 17, 22, 23, 24, 26, 27, 28]],

  ["Coins machines",
    [4, 8, 10, 12, 13, 14, 15]],

  ["No-coins machines",
    [29, 30, 31, 32, 33, 34, 35]],

  ["Floor 1 — Sandwich", [36]]
];

const ids = groups.flatMap(group => group[1]);

function kinds(id) {

  if (id === 2) {
    return ["cash", "card"];
  }

  if ([1, 5, 18].includes(id)) {
    return ["cash"];
  }

  return ["other"];
}

// ========================================
// 2. COLLECTION DATA MODEL
// ========================================

function today() {

  const d = new Date();

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

function blank() {

  return {

    meta: {
      date: today(),
      location: "",
      serial: "",
      customer: "",
      reference: "",
      collector: "",
      notes: ""
    },

    machines: Object.fromEntries(

      ids.map(id => [
        id,
        {
          cash: "",
          card: "",
          other: "",
          notes: "",
          done: false
        }
      ])

    )
  };
}

function normalize(data) {

  const result = blank();

  for (const key of Object.keys(result.meta)) {

    if (typeof data?.meta?.[key] === "string") {
      result.meta[key] = data.meta[key].slice(0, 2000);
    }
  }

  for (const id of ids) {

    const row = data?.machines?.[id];

    if (!row) continue;

    for (const k of kinds(id)) {

      const value = row[k];

      if (
        typeof value === "string" &&
        /^\d{0,8}(?:\.\d{0,2})?$/.test(value) &&
        value !== "."
      ) {
        result.machines[id][k] = value;
      }
    }

    result.machines[id].notes =
      typeof row.notes === "string"
        ? row.notes.slice(0, 2000)
        : "";

    result.machines[id].done = row.done === true;
  }

  return result;
}

const cents = value =>
  Math.round((Number(value) || 0) * 100);

const euro = value =>
  new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR"
  }).format(value / 100);

let state = blank();
let rev = 0;
let db = null;

let queue = Promise.resolve();

let pdfBlob;
let pdfUrl;
let backupUrl;

// ========================================
// 3. DATABASE CONFIGURATION
// ========================================

const KEY = "collection-money-v16:" +
  location.pathname
    .replace(/index\.html$/, "")
    .replace(/\/$/, "");

function status(message, detail = "") {

  $("saveStatus").textContent = message;
  $("saveDetail").textContent = detail;
}

function snapshot() {

  return {
    version: 1,
    rev,
    state: JSON.parse(JSON.stringify(state))
  };
}

function valid(saved) {

  return saved &&
    saved.version === 1 &&
    Number.isSafeInteger(saved.rev) &&
    saved.rev >= 0 &&
    saved.state &&
    typeof saved.state.meta === "object" &&
    saved.state.machines &&
    ids.every(id =>
      saved.state.machines[id] &&
      typeof saved.state.machines[id] === "object"
    );
}

// ========================================
// 4. LOCAL STORAGE
// ========================================

function readLocal() {

  try {

    const data = JSON.parse(
      localStorage.getItem(KEY) || "null"
    );

    return valid(data) ? data : null;

  } catch {

    return null;
  }
}

function writeLocal(saved) {

  try {

    const prior = readLocal();

    if (prior && prior.rev > saved.rev) {
      return false;
    }

    localStorage.setItem(
      KEY,
      JSON.stringify(saved)
    );

    return true;

  } catch {

    return false;
  }
}

// ========================================
// 5. CREATE INDEXEDDB DATABASE
// ========================================

function openDB() {

  return new Promise(resolve => {

    let settled = false;

    const finish = value => {

      if (settled) {

        if (value) value.close();

        return;
      }

      settled = true;
      resolve(value);
    };

    const timer = setTimeout(
      () => finish(null),
      2500
    );

    try {

      const request = indexedDB.open(
        "collection-money-v16",
        1
      );

      request.onupgradeneeded = () => {

        request.result.createObjectStore("drafts");
      };

      request.onsuccess = () => {

        clearTimeout(timer);
        finish(request.result);
      };

      request.onerror = request.onblocked = () => {

        clearTimeout(timer);
        finish(null);
      };

    } catch {

      clearTimeout(timer);
      finish(null);
    }
  });
}

// ========================================
// 6. READ THE DATABASE
// ========================================

function readDB() {

  return new Promise(resolve => {

    if (!db) return resolve(null);

    try {

      const request = db
        .transaction("drafts")
        .objectStore("drafts")
        .get(KEY);

      request.onsuccess = () => {

        resolve(
          valid(request.result)
            ? request.result
            : null
        );
      };

      request.onerror = () => resolve(null);

    } catch {

      resolve(null);
    }
  });
}

// ========================================
// 7. SAVE TO THE DATABASE
// ========================================

function writeDB(saved) {

  return new Promise(resolve => {

    if (!db) return resolve(false);

    try {

      const transaction = db.transaction(
        "drafts",
        "readwrite"
      );

      transaction.oncomplete = () => resolve(true);

      transaction.onerror =
      transaction.onabort = () => resolve(false);

      const store =
        transaction.objectStore("drafts");

      const request = store.get(KEY);

      request.onsuccess = () => {

        if (
          !valid(request.result) ||
          request.result.rev <= saved.rev
        ) {
          store.put(saved, KEY);
        }
      };

    } catch {

      resolve(false);
    }
  });
}

function sync() {

  const saved = snapshot();

  const local = writeLocal(saved);

  status(
    local ? "Saved on this device" : "Saving...",
    local
      ? "You can close the page."
      : "Waiting for IndexedDB."
  );

  queue = queue.catch(() => {}).then(async () => {

    const indexed = await writeDB(saved);

    if (saved.rev !== rev) return;

    status(

      local || indexed
        ? "Saved on this device"
        : "NOT SAVED — download a backup",

      local && indexed
        ? "localStorage + IndexedDB"
        : local
          ? "localStorage only"
          : indexed
            ? "IndexedDB only"
            : "Keep the page open and create a backup."

    );
  });

  return queue;
}

function changed() {

  rev = Math.max(Date.now(), rev + 1);

  invalidateReport();
  updateTotals();
  sync();
}

// ========================================
// 8. CALCULATE TOTALS
// ========================================

function totals() {

  const total = {
    cash: 0,
    card: 0,
    other: 0,
    done: 0
  };

  for (const id of ids) {

    const row = state.machines[id];

    for (const kind of kinds(id)) {
      total[kind] += cents(row[kind]);
    }

    if (row.done) total.done++;
  }

  total.all =
    total.cash +
    total.card +
    total.other;

  return total;
}

function updateTotals() {

  const total = totals();

  $("grand").textContent = euro(total.all);
  $("cashSum").textContent = euro(total.cash);
  $("cardSum").textContent = euro(total.card);
  $("otherSum").textContent = euro(total.other);

  $("progress").textContent =
    total.done + " / " + ids.length;
}

// ========================================
// 9. DISPLAY ALL 28 MACHINES
// ========================================

function render() {

  for (const element of
    document.querySelectorAll("[data-meta]")) {

    element.value =
      state.meta[element.dataset.meta];
  }

  const root = $("machines");

  root.replaceChildren();

  for (const [group, list] of groups) {

    const section = document.createElement("section");

    section.className = "category";

    const heading = document.createElement("h2");

    heading.textContent = group;

    section.append(heading);

    for (const id of list) {

      const row = document.createElement("div");

      row.className = "machine";

      // Machine checkbox

      const title = document.createElement("label");

      title.className = "machine-title";

      const checkbox = document.createElement("input");

      checkbox.type = "checkbox";

      checkbox.checked = state.machines[id].done;

      checkbox.setAttribute(
        "aria-label",
        "Machine " + id + " completed"
      );

      checkbox.onchange = () => {

        state.machines[id].done = checkbox.checked;

        changed();
      };

      const name = document.createElement("strong");

      name.textContent = "ID " + id;

      title.append(checkbox, name);

      // Money fields

      const amounts = document.createElement("div");

      amounts.className = "amount";

      for (const kind of kinds(id)) {

        const label = document.createElement("label");

        label.textContent =
          kind === "other"
            ? "Total (€)"
            : kind === "cash"
              ? "Cash (€)"
              : "Card (€)";

        const input = document.createElement("input");

        input.type = "text";
        input.inputMode = "decimal";
        input.maxLength = 11;
        input.placeholder = "0.00";

        input.value = state.machines[id][kind];

        input.setAttribute(
          "aria-label",
          "Machine " + id + " " + label.textContent
        );

        input.oninput = () => {

          const value = input.value.replace(",", ".");

          if (!/^\d{0,8}(?:\.\d{0,2})?$/.test(value)) {

            input.value = state.machines[id][kind];

            return;
          }

          state.machines[id][kind] =
            value === "." ? "" : value;

          input.value = value;

          changed();
        };

        input.onblur = () => {

          if (input.value === ".") {
            input.value = "";
          }

          sync();
        };

        label.append(input);
        amounts.append(label);
      }

      // Machine notes

      const detail = document.createElement("details");

      const summary = document.createElement("summary");

      summary.textContent =
        state.machines[id].notes
          ? "Notes (saved)"
          : "Notes";

      const note = document.createElement("textarea");

      note.rows = 2;
      note.maxLength = 2000;
      note.placeholder = "Machine observations";

      note.value = state.machines[id].notes;

      note.oninput = () => {

        state.machines[id].notes = note.value;

        summary.textContent =
          note.value ? "Notes (saved)" : "Notes";

        changed();
      };

      detail.append(summary, note);

      row.append(title, amounts, detail);

      section.append(row);
    }

    root.append(section);
  }

  updateTotals();
}

// ========================================
// 10. SAVE COLLECTION INFORMATION
// ========================================

for (const element of
  document.querySelectorAll("[data-meta]")) {

  element.maxLength = 2000;

  element.addEventListener("input", () => {

    state.meta[element.dataset.meta] = element.value;

    changed();
  });
}

$("saveNow").onclick = sync;

$("protect").onclick = async () => {

  try {

    const granted =
      await navigator.storage.persist();

    status(
      granted
        ? "Persistent storage granted"
        : "Persistent storage not granted",
      "Keep a backup regardless."
    );

  } catch {

    status(
      "Persistence request unavailable",
      "Keep a backup."
    );
  }
};

// ========================================
// 11. CLEAR ALL INFORMATION
// ========================================

$("clear").onclick = () => {

  $("confirmClear").hidden = false;
};

$("clearNo").onclick = () => {

  $("confirmClear").hidden = true;
};

$("clearYes").onclick = () => {

  state = blank();

  $("confirmClear").hidden = true;

  $("backupText").value = "";
  $("backupStatus").textContent = "";

  render();

  changed();

  window.scrollTo(0, 0);
};

// ========================================
// 12. BACKUP AND RESTORE
// ========================================

function backupJSON() {

  return JSON.stringify({

    format: "collection-money-backup",
    version: 1,
    state

  }, null, 2);
}

$("backupDownload").onclick = () => {

  if (backupUrl) URL.revokeObjectURL(backupUrl);

  backupUrl = URL.createObjectURL(

    new Blob(
      [backupJSON()],
      { type: "application/json" }
    )

  );

  $("backupDownload").href = backupUrl;

  $("backupDownload").download =
    "Collection_Money_Backup_" + today() + ".json";
};

$("backupTextBtn").onclick = () => {

  $("backupText").value = backupJSON();

  $("backupText").focus();
  $("backupText").select();

  $("backupStatus").textContent =
    "Copy the backup text into a private file.";
};

function restoreBackup(text) {

  try {

    const data = JSON.parse(text);

    if (
      !data ||
      data.format !== "collection-money-backup" ||
      !valid({
        version: data.version,
        rev: 0,
        state: data.state
      })
    ) {
      throw Error("Invalid Collection Money backup.");
    }

    if (!confirm(
      "Replace the current collection with this backup?"
    )) return;

    state = normalize(data.state);

    render();
    changed();

    $("backupText").value = "";

    $("backupStatus").textContent =
      "Backup restored.";

  } catch (error) {

    $("backupStatus").textContent =
      "Restore failed: " + error.message;
  }
}

$("restoreText").onclick = () => {

  restoreBackup($("backupText").value);
};

$("restoreFile").onchange = async event => {

  const file = event.target.files[0];

  if (file) {

    try {

      restoreBackup(await file.text());

    } catch {

      $("backupStatus").textContent =
        "Could not read the file.";
    }
  }

  event.target.value = "";
};

// ========================================
// 13. GENERATE FULL REPORT
// ========================================

function reportLines() {

  const total = totals();
  const meta = state.meta;

  const lines = [

    "COLLECTION MONEY",

    "Date: " + (meta.date || "Not entered"),
    "Location: " + (meta.location || "Not entered"),
    "Serial bags: " + (meta.serial || "—"),
    "Customer: " + (meta.customer || "—"),
    "Reference: " + (meta.reference || "—"),
    "Collected by: " + (meta.collector || "—"),

    ""
  ];

  for (const [group, list] of groups) {

    lines.push(group.toUpperCase());

    for (const id of list) {

      const row = state.machines[id];

      const values = kinds(id).map(kind => {

        const label =
          kind === "other"
            ? "Total"
            : kind === "cash"
              ? "Cash"
              : "Card";

        return label + ": " +
          (row[kind] === ""
            ? "Not entered"
            : euro(cents(row[kind])));
      });

      lines.push(

        "ID " + id +

        " | " +

        values.join(" | ") +

        (row.done ? " [Done]" : "")
      );

      if (row.notes) {

        lines.push("  Notes: " + row.notes);
      }
    }

    lines.push("");
  }

  lines.push(

    "COLLECTION SUMMARY",

    "Cash: " + euro(total.cash),
    "Card: " + euro(total.card),
    "Other totals: " + euro(total.other),

    "COMBINED RECORDED: " + euro(total.all),

    "Checked: " + total.done + " / " + ids.length
  );

  if (meta.notes) {

    lines.push("General notes: " + meta.notes);
  }

  return lines;
}

function invalidateReport() {

  if (pdfUrl) URL.revokeObjectURL(pdfUrl);

  pdfBlob = null;
  pdfUrl = null;

  $("pdfActions").hidden = true;
  $("report").hidden = true;
}

function showReport() {

  $("reportText").textContent =
    reportLines().join("\n");

  $("report").hidden = false;

  $("reportStatus").textContent = "";
}

$("viewReport").onclick = () => {

  showReport();

  $("report").scrollIntoView({
    behavior: "smooth"
  });
};

// ========================================
// 14. COPY REPORT TO NOTION
// ========================================

$("copyReport").onclick = async () => {

  try {

    await navigator.clipboard.writeText(
      reportLines().join("\n")
    );

    $("reportStatus").textContent =
      "Copied. Paste into Notion.";

  } catch {

    const selection = window.getSelection();

    const range = document.createRange();

    range.selectNodeContents($("reportText"));

    selection.removeAllRanges();
    selection.addRange(range);

    $("reportStatus").textContent =
      "Long-press the selected text and choose Copy.";
  }
};

// ========================================
// 15. CREATE PDF WITHOUT EXTERNAL LIBRARIES
// ========================================

function makePDF(lines) {

  const clean = text => String(text)

    .replace(/€/g, "EUR ")
    .replace(/[—–]/g, "-")

    .replace(/[^\x20-\x7e\n]/g, character => {

      const normalized = character
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

      return /^[\x20-\x7e]$/.test(normalized)
        ? normalized
        : "?";
    });

  const wrap = text => {

    const result = [];

    for (const line of clean(text).split("\n")) {

      let remaining = line;

      while (remaining.length > 88) {

        let position = remaining.lastIndexOf(" ", 88);

        if (position < 1) position = 88;

        result.push(remaining.slice(0, position));

        remaining = remaining
          .slice(position)
          .trimStart();
      }

      result.push(remaining);
    }

    return result;
  };

  const all = lines.flatMap(wrap);

  const pages = [];

  for (let i = 0; i < all.length; i += 48) {

    pages.push(all.slice(i, i + 48));
  }

  const objects = [

    "",

    "<< /Type /Catalog /Pages 2 0 R >>",

    "",

    "<< /Type /Font /Subtype /Type1 " +
    "/BaseFont /Courier >>"
  ];

  const kids = [];

  const escape = text =>
    text.replace(/([\\()])/g, "\\$1");

  for (let i = 0; i < pages.length; i++) {

    const page = objects.length;
    const content = page + 1;

    kids.push(page + " 0 R");

    const commands =

      "BT /F1 9.5 Tf 14 TL 44 788 Td " +

      pages[i].map((line, index) =>

        (index ? "T* " : "") +

        "(" + escape(line) + ") Tj"

      ).join("\n") +

      "\nET\n" +

      "BT /F1 9 Tf 44 25 Td " +

      "(Page " + (i + 1) + " of " +

      pages.length + ") Tj ET\n";

    objects.push(

      "<< /Type /Page /Parent 2 0 R " +

      "/MediaBox [0 0 595 842] " +

      "/Resources << /Font << /F1 3 0 R >> >> " +

      "/Contents " + content + " 0 R >>",

      "<< /Length " + commands.length + " >>\n" +

      "stream\n" + commands + "endstream"
    );
  }

  objects[2] =

    "<< /Type /Pages /Count " + pages.length +

    " /Kids [" + kids.join(" ") + "] >>";

  let pdf = "%PDF-1.4\n";

  const offsets = [0];

  for (let i = 1; i < objects.length; i++) {

    offsets[i] = pdf.length;

    pdf += i + " 0 obj\n" +

      objects[i] +

      "\nendobj\n";
  }

  const position = pdf.length;

  pdf +=

    "xref\n0 " + objects.length +

    "\n0000000000 65535 f \n" +

    offsets.slice(1).map(offset =>

      String(offset).padStart(10, "0") +

      " 00000 n \n"

    ).join("") +

    "trailer\n<< /Size " + objects.length +

    " /Root 1 0 R >>\nstartxref\n" +

    position + "\n%%EOF\n";

  return new Blob(
    [pdf],
    { type: "application/pdf" }
  );
}

// ========================================
// 16. DOWNLOAD, OPEN AND SHARE PDF
// ========================================

function filename() {

  return "Collection_Money_" +

    (state.meta.date || today())
      .replace(/[^0-9-]/g, "") +

    ".pdf";
}

$("pdfPrepare").onclick = () => {

  if (pdfUrl) URL.revokeObjectURL(pdfUrl);

  pdfBlob = makePDF(reportLines());

  pdfUrl = URL.createObjectURL(pdfBlob);

  $("pdfDownload").href = pdfUrl;

  $("pdfDownload").download = filename();

  $("pdfOpen").href = pdfUrl;

  $("pdfActions").hidden = false;

  $("reportStatus").textContent =
    "PDF ready. Download, Share or Open PDF.";
};

$("pdfShare").onclick = async () => {

  if (!pdfBlob) return;

  try {

    const file = new File(

      [pdfBlob],
      filename(),
      { type: "application/pdf" }

    );

    if (
      navigator.share &&
      (
        !navigator.canShare ||
        navigator.canShare({ files: [file] })
      )
    ) {

      await navigator.share({

        files: [file],
        title: "Collection Money"

      });

      return;
    }

  } catch (error) {

    if (error.name === "AbortError") return;
  }

  $("reportStatus").textContent =
    "File sharing unavailable. Use Download or Open PDF.";
};

$("print").onclick = () => {

  showReport();

  window.print();
};

// ========================================
// 17. START APPLICATION AND LOAD DATA
// ========================================

async function init() {

  const local = readLocal();

  db = await openDB();

  const indexed = await readDB();

  const saved = [local, indexed]

    .filter(Boolean)

    .sort((a, b) => b.rev - a.rev)[0];

  if (saved) {

    state = normalize(saved.state);
    rev = saved.rev;

  } else {

    rev = Date.now();
  }

  render();

  $("loading").hidden = true;
  $("app").hidden = false;

  sync();
}

init();
