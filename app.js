const STORAGE_KEY = "mon_budget_pwa_v1";

const els = {
  monthFilter: document.getElementById("monthFilter"),
  totalIncome: document.getElementById("totalIncome"),
  totalExpense: document.getElementById("totalExpense"),
  balance: document.getElementById("balance"),
  form: document.getElementById("txForm"),
  type: document.getElementById("type"),
  amount: document.getElementById("amount"),
  category: document.getElementById("category"),
  date: document.getElementById("date"),
  note: document.getElementById("note"),
  txList: document.getElementById("txList"),
  emptyState: document.getElementById("emptyState"),
  exportJson: document.getElementById("exportJson"),
  exportCsv: document.getElementById("exportCsv"),
  importJson: document.getElementById("importJson"),
  clearAll: document.getElementById("clearAll"),
};

const fmtMoney = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
});

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function loadTx() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTx(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

let transactions = loadTx();

function render() {
  const month = els.monthFilter.value;
  const filtered = transactions
    .filter((t) => !month || t.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date));

  let income = 0;
  let expense = 0;

  els.txList.innerHTML = "";
  for (const tx of filtered) {
    if (tx.type === "income") income += tx.amount;
    else expense += tx.amount;

    const li = document.createElement("li");
    li.className = "tx-item";

    const meta = document.createElement("div");
    meta.className = "tx-meta";

    const title = document.createElement("span");
    title.className = "tx-title";
    title.textContent = tx.category;

    const sub = document.createElement("span");
    sub.className = "tx-sub";
    sub.textContent = tx.note ? `${tx.date} • ${tx.note}` : tx.date;

    meta.append(title, sub);

    const right = document.createElement("div");
    right.className = "tx-right";

    const amountEl = document.createElement("strong");
    amountEl.className = `amount ${tx.type}`;
    amountEl.style.fontSize = "1rem";
    amountEl.style.marginTop = "0";
    const sign = tx.type === "income" ? "+" : "-";
    amountEl.textContent = `${sign}${fmtMoney.format(tx.amount)}`;

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "tx-delete";
    delBtn.setAttribute("aria-label", "Supprimer");
    delBtn.textContent = "×";
    delBtn.addEventListener("click", () => {
      transactions = transactions.filter((item) => item.id !== tx.id);
      saveTx(transactions);
      render();
    });

    right.append(amountEl, delBtn);
    li.append(meta, right);
    els.txList.append(li);
  }

  const balance = income - expense;
  els.totalIncome.textContent = fmtMoney.format(income);
  els.totalExpense.textContent = fmtMoney.format(expense);
  els.balance.textContent = fmtMoney.format(balance);
  els.balance.className = `amount ${balance >= 0 ? "income" : "expense"}`;

  els.emptyState.style.display = filtered.length ? "none" : "block";
}

els.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const amount = Number.parseFloat(els.amount.value);
  if (!Number.isFinite(amount) || amount <= 0) return;

  const tx = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    type: els.type.value,
    amount,
    category: els.category.value.trim(),
    date: els.date.value || todayISO(),
    note: els.note.value.trim(),
  };

  transactions.push(tx);
  saveTx(transactions);

  els.amount.value = "";
  els.note.value = "";
  if (els.date.value && !els.monthFilter.value) {
    els.monthFilter.value = els.date.value.slice(0, 7);
  }
  render();
});

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

els.exportJson.addEventListener("click", () => {
  downloadFile(
    `budget-${todayISO()}.json`,
    JSON.stringify(transactions, null, 2),
    "application/json"
  );
});

els.exportCsv.addEventListener("click", () => {
  const escapeCsv = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const rows = [
    ["date", "type", "category", "amount", "note"].map(escapeCsv).join(";"),
    ...transactions.map((t) =>
      [t.date, t.type, t.category, t.amount.toFixed(2), t.note]
        .map(escapeCsv)
        .join(";")
    ),
  ];
  downloadFile(`budget-${todayISO()}.csv`, rows.join("\n"), "text/csv;charset=utf-8");
});

els.importJson.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!Array.isArray(data)) throw new Error("Format invalide");

    const map = new Map(transactions.map((t) => [t.id, t]));
    for (const item of data) {
      if (item && typeof item.amount === "number" && item.date && item.type) {
        const id = item.id || String(Math.random());
        map.set(id, {
          id,
          type: item.type === "income" ? "income" : "expense",
          amount: Math.abs(item.amount),
          category: String(item.category || "Autre"),
          date: String(item.date).slice(0, 10),
          note: String(item.note || ""),
        });
      }
    }
    transactions = [...map.values()];
    saveTx(transactions);
    render();
    alert("Import réussi (fusionné par ID).");
  } catch {
    alert("Fichier JSON invalide.");
  } finally {
    e.target.value = "";
  }
});

els.clearAll.addEventListener("click", () => {
  if (!confirm("Supprimer toutes les opérations enregistrées sur cet appareil ?")) return;
  transactions = [];
  saveTx(transactions);
  render();
});

els.date.value = todayISO();
els.monthFilter.value = todayISO().slice(0, 7);
render();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
