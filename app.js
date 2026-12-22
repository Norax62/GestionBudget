const SUPABASE_URL = "https://fzvdjctvppufukscjwck.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_MJWbLMYPJHkGiOLRFTAjRQ_wDkm4YhK";

const STORAGE_KEY = "mon_budget_pwa_v1";
const BUDGET_KEY = "mon_budget_pwa_limit_v1";
const CHART_COLORS = ["#0f766e", "#0284c7", "#d97706", "#dc2626", "#7c3aed", "#4b5563"];

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const els = {
  authForm: document.getElementById("authForm"),
  authEmail: document.getElementById("authEmail"),
  authPassword: document.getElementById("authPassword"),
  authSession: document.getElementById("authSession"),
  authUser: document.getElementById("authUser"),
  logoutBtn: document.getElementById("logoutBtn"),
  authStatus: document.getElementById("authStatus"),
  monthFilter: document.getElementById("monthFilter"),
  totalIncome: document.getElementById("totalIncome"),
  totalExpense: document.getElementById("totalExpense"),
  balance: document.getElementById("balance"),
  budgetLimit: document.getElementById("budgetLimit"),
  categoryChart: document.getElementById("categoryChart"),
  categoryLegend: document.getElementById("categoryLegend"),
  incomeBar: document.getElementById("incomeBar"),
  expenseBar: document.getElementById("expenseBar"),
  incomePct: document.getElementById("incomePct"),
  expensePct: document.getElementById("expensePct"),
  budgetText: document.getElementById("budgetText"),
  budgetBar: document.getElementById("budgetBar"),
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

let currentUser = null;
let realtimeChannel = null;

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

function renderDashboard(filtered, income, expense) {
  const ctx = els.categoryChart.getContext("2d");
  const w = els.categoryChart.width;
  const h = els.categoryChart.height;
  ctx.clearRect(0, 0, w, h);

  const byCategory = new Map();
  for (const tx of filtered) {
    if (tx.type !== "expense") continue;
    const key = tx.category || "Autre";
    byCategory.set(key, (byCategory.get(key) || 0) + tx.amount);
  }

  const entries = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  els.categoryLegend.innerHTML = "";

  if (!entries.length || expense <= 0) {
    ctx.fillStyle = "#6b7280";
    ctx.font = "13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Aucune dépense ce mois", w / 2, h / 2);
  } else {
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.38;
    let start = -Math.PI / 2;

    entries.forEach(([cat, val], i) => {
      const color = CHART_COLORS[i % CHART_COLORS.length];
      const slice = (val / expense) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, start, start + slice);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      start += slice;

      const li = document.createElement("li");
      const pct = Math.round((val / expense) * 100);
      const left = document.createElement("span");
      const swatch = document.createElement("i");
      swatch.className = "swatch";
      swatch.style.background = color;
      left.append(swatch, document.createTextNode(cat));

      const right = document.createElement("strong");
      right.textContent = `${fmtMoney.format(val)} (${pct}%)`;

      li.append(left, right);
      els.categoryLegend.append(li);
    });
  }

  const totalFlow = income + expense;
  const incPct = totalFlow ? Math.round((income / totalFlow) * 100) : 0;
  const expPct = totalFlow ? Math.round((expense / totalFlow) * 100) : 0;
  els.incomeBar.style.width = `${incPct}%`;
  els.expenseBar.style.width = `${expPct}%`;
  els.incomePct.textContent = `${incPct}%`;
  els.expensePct.textContent = `${expPct}%`;

  const limit = Number.parseFloat(localStorage.getItem(BUDGET_KEY) || "");
  if (Number.isFinite(limit) && limit > 0) {
    const rawPct = Math.round((expense / limit) * 100);
    const ratio = Math.min(100, rawPct);
    els.budgetBar.style.width = `${ratio}%`;
    els.budgetBar.className = `bar ${expense > limit ? "bar-expense" : "bar-accent"}`;
    els.budgetText.textContent = `${fmtMoney.format(expense)} / ${fmtMoney.format(limit)} (${rawPct}%)`;
  } else {
    els.budgetBar.style.width = "0%";
    els.budgetBar.className = "bar bar-accent";
    els.budgetText.textContent = "Non défini";
  }
}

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
    delBtn.addEventListener("click", async () => {
      if (currentUser) {
        const { error } = await sb.from("transactions").delete().eq("id", tx.id);
        if (error) {
          els.authStatus.textContent = "Erreur suppression : " + error.message;
          return;
        }
        await fetchTransactions();
      } else {
        transactions = transactions.filter((item) => item.id !== tx.id);
        saveTx(transactions);
        render();
      }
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
  renderDashboard(filtered, income, expense);
}

async function fetchTransactions() {
  if (!currentUser) {
    transactions = loadTx();
    render();
    return;
  }

  const { data, error } = await sb
    .from("transactions")
    .select("id, type, amount, category, tx_date, note")
    .order("tx_date", { ascending: false });

  if (error) {
    els.authStatus.textContent = "Erreur lecture : " + error.message;
    return;
  }

  transactions = (data || []).map((row) => ({
    id: row.id,
    type: row.type,
    amount: Number(row.amount),
    category: row.category,
    date: row.tx_date,
    note: row.note || "",
  }));
  saveTx(transactions);
  render();
}

function subscribeRealtime() {
  if (realtimeChannel) {
    sb.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }
  if (!currentUser) return;

  realtimeChannel = sb
    .channel("transactions-live")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "transactions" },
      () => {
        fetchTransactions();
      }
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        els.authStatus.textContent = "Connecté • Synchro en direct active.";
      }
    });
}

function updateAuthUI() {
  if (currentUser) {
    els.authForm.hidden = true;
    els.authSession.hidden = false;
    els.authUser.textContent = `Connecté : ${currentUser.email}`;
  } else {
    els.authForm.hidden = false;
    els.authSession.hidden = true;
    els.authUser.textContent = "";
    els.authStatus.textContent = "Mode local actif. Connecte-toi sur PC et iPhone avec le même compte.";
  }
}

els.authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = els.authEmail.value.trim();
  const password = els.authPassword.value;
  els.authStatus.textContent = "Connexion en cours...";

  const signInRes = await sb.auth.signInWithPassword({ email, password });
  if (!signInRes.error) return;

  const signUpRes = await sb.auth.signUp({ email, password });
  if (signUpRes.error) {
    els.authStatus.textContent = signUpRes.error.message;
    return;
  }
  els.authStatus.textContent =
    "Compte créé. Si la confirmation e-mail est active, valide le lien reçu puis reconnecte-toi.";
});

els.logoutBtn.addEventListener("click", async () => {
  await sb.auth.signOut();
});

els.monthFilter.addEventListener("change", render);

els.form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const amount = Number.parseFloat(els.amount.value);
  if (!Number.isFinite(amount) || amount <= 0) return;

  const payload = {
    type: els.type.value,
    amount,
    category: els.category.value.trim(),
    tx_date: els.date.value || todayISO(),
    note: els.note.value.trim(),
  };

  if (currentUser) {
    const { error } = await sb.from("transactions").insert(payload);
    if (error) {
      els.authStatus.textContent = "Erreur ajout : " + error.message;
      return;
    }
    await fetchTransactions();
  } else {
    transactions.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      type: payload.type,
      amount: payload.amount,
      category: payload.category,
      date: payload.tx_date,
      note: payload.note,
    });
    saveTx(transactions);
    render();
  }

  els.amount.value = "";
  els.note.value = "";
  if (els.date.value && !els.monthFilter.value) {
    els.monthFilter.value = els.date.value.slice(0, 7);
  }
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

    const normalized = data
      .filter((item) => item && typeof item.amount === "number" && item.date && item.type)
      .map((item) => ({
        type: item.type === "income" ? "income" : "expense",
        amount: Math.abs(item.amount),
        category: String(item.category || "Autre"),
        tx_date: String(item.date).slice(0, 10),
        note: String(item.note || ""),
      }));

    if (currentUser && normalized.length) {
      const { error } = await sb.from("transactions").insert(normalized);
      if (error) throw error;
      await fetchTransactions();
    } else {
      const map = new Map(transactions.map((t) => [t.id, t]));
      for (const row of normalized) {
        const id = crypto.randomUUID ? crypto.randomUUID() : String(Math.random());
        map.set(id, {
          id,
          type: row.type,
          amount: row.amount,
          category: row.category,
          date: row.tx_date,
          note: row.note,
        });
      }
      transactions = [...map.values()];
      saveTx(transactions);
      render();
    }
    alert("Import réussi.");
  } catch {
    alert("Fichier JSON invalide ou import refusé.");
  } finally {
    e.target.value = "";
  }
});

els.clearAll.addEventListener("click", async () => {
  if (!confirm("Supprimer toutes les opérations ?")) return;
  if (currentUser) {
    const { error } = await sb.from("transactions").delete().eq("user_id", currentUser.id);
    if (error) {
      els.authStatus.textContent = "Erreur suppression : " + error.message;
      return;
    }
    await fetchTransactions();
  } else {
    transactions = [];
    saveTx(transactions);
    render();
  }
});

els.budgetLimit.value = localStorage.getItem(BUDGET_KEY) || "";
els.budgetLimit.addEventListener("input", () => {
  const val = Number.parseFloat(els.budgetLimit.value);
  if (Number.isFinite(val) && val > 0) {
    localStorage.setItem(BUDGET_KEY, String(val));
  } else {
    localStorage.removeItem(BUDGET_KEY);
  }
  render();
});

els.date.value = todayISO();
els.monthFilter.value = todayISO().slice(0, 7);

sb.auth.onAuthStateChange(async (_event, session) => {
  currentUser = session?.user ?? null;
  updateAuthUI();
  subscribeRealtime();
  await fetchTransactions();
});

(async () => {
  const { data } = await sb.auth.getSession();
  currentUser = data?.session?.user ?? null;
  updateAuthUI();
  subscribeRealtime();
  await fetchTransactions();
})();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
