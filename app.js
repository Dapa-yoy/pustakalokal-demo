let state = {
  user: null,
  books: [],
  members: [],
  loans: [],
  dashboard: {},
};

const TAB_META = {
  dashboard: {
    title: "Dashboard Perpustakaan",
    subtitle: "Ringkasan koleksi buku, pinjaman aktif, dan status pengembalian",
  },
  loans: {
    title: "Peminjaman & Pengembalian",
    subtitle: "Catat transaksi peminjaman baru dan proses pengembalian buku",
  },
  books: {
    title: "Katalog Buku",
    subtitle: "Kelola daftar buku, stok tersedia, dan kategori koleksi",
  },
  members: {
    title: "Data Anggota",
    subtitle: "Daftar anggota perpustakaan yang dapat meminjam buku",
  },
  profile: {
    title: "Profil Saya",
    subtitle: "Kelola informasi akun dan keamanan password Anda",
  },
};

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  checkSession();
});

function showAuthScreen() {
  document.getElementById("auth-screen").classList.remove("hidden");
  document.getElementById("app-layout").classList.add("hidden");
}

function showAppScreen() {
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-layout").classList.remove("hidden");
}

// === In-browser localStorage backend for Vercel static hosting ===
const STORE_KEY = "pustakalokal_demo_v1";
const SESSION_KEY = "pustakalokal_session_v1";
const FINE_PER_DAY = 1000;

function todayISO(offsetDays = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function daysBetween(dueISO, refISO) {
  const a = new Date(dueISO + "T00:00:00");
  const b = new Date(refISO + "T00:00:00");
  return Math.max(0, Math.round((b - a) / 86400000));
}

function defaultDB() {
  return {
    nextBookId: 8,
    nextMemberId: 5,
    nextLoanId: 5,
    users: [
      { id: 1, username: "admin", password: "admin123", fullName: "Petugas Perpustakaan", role: "ADMIN", memberCode: "PTG-001", email: "admin@pustakalokal.local", phone: "081200001111" },
      { id: 2, username: "aulia", password: "user123", fullName: "Aulia Rahman", role: "USER", memberCode: "ANG-001", email: "aulia.rahman@example.com", phone: "081234567890" },
    ],
    books: [
      { id: 1, isbn: "978-602-03-3295-6", title: "Laskar Pelangi", author: "Andrea Hirata", category: "Fiksi", year: 2005, totalCopies: 5, availableCopies: 4 },
      { id: 2, isbn: "978-979-1227-78-0", title: "Bumi Manusia", author: "Pramoedya Ananta Toer", category: "Sastra", year: 1980, totalCopies: 3, availableCopies: 2 },
      { id: 3, isbn: "978-602-424-694-5", title: "Filosofi Teras", author: "Henry Manampiring", category: "Pengembangan Diri", year: 2018, totalCopies: 4, availableCopies: 4 },
      { id: 4, isbn: "978-013-235-088-4", title: "Clean Code", author: "Robert C. Martin", category: "Teknologi", year: 2008, totalCopies: 3, availableCopies: 3 },
      { id: 5, isbn: "978-149-195-035-7", title: "Designing Data-Intensive Applications", author: "Martin Kleppmann", category: "Teknologi", year: 2017, totalCopies: 2, availableCopies: 1 },
      { id: 6, isbn: "978-602-063-317-6", title: "Atomic Habits (Edisi Indonesia)", author: "James Clear", category: "Pengembangan Diri", year: 2019, totalCopies: 6, availableCopies: 6 },
      { id: 7, isbn: "978-623-972-620-1", title: "Aldebaran Bagian 2", author: "Tere Liye", category: "Fiksi", year: 2024, totalCopies: 1, availableCopies: 0 },
    ],
    members: [
      { id: 1, memberCode: "ANG-001", name: "Aulia Rahman", email: "aulia.rahman@example.com", phone: "081234567890" },
      { id: 2, memberCode: "ANG-002", name: "Siti Nurhaliza", email: "siti.nur@example.com", phone: "081345678901" },
      { id: 3, memberCode: "ANG-003", name: "Budi Santoso", email: "budi.santoso@example.com", phone: "081456789012" },
      { id: 4, memberCode: "ANG-004", name: "Riozan", email: "riozan@example.com", phone: "081567890123" },
    ],
    loans: [
      { id: 1, bookId: 1, memberId: 1, loanDate: todayISO(-10), dueDate: todayISO(-3), returnDate: null, fine: 0 },
      { id: 2, bookId: 2, memberId: 2, loanDate: todayISO(-17), dueDate: todayISO(-10), returnDate: null, fine: 0 },
      { id: 3, bookId: 5, memberId: 3, loanDate: todayISO(-8), dueDate: todayISO(-1), returnDate: null, fine: 0 },
      { id: 4, bookId: 7, memberId: 4, loanDate: todayISO(-7), dueDate: todayISO(0), returnDate: null, fine: 0 },
    ],
  };
}

function loadDB() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const fresh = defaultDB();
  localStorage.setItem(STORE_KEY, JSON.stringify(fresh));
  return fresh;
}

function saveDB(db) {
  localStorage.setItem(STORE_KEY, JSON.stringify(db));
}

function sanitizeUser(u) {
  const { password, ...safe } = u;
  return safe;
}

function enrichLoan(loan, db) {
  const book = db.books.find((b) => b.id === loan.bookId);
  const member = db.members.find((m) => m.id === loan.memberId);
  const ref = loan.returnDate || todayISO(0);
  const overdueDays = loan.returnDate ? 0 : daysBetween(loan.dueDate, ref);
  const fine = loan.returnDate ? (loan.fine || 0) : overdueDays * FINE_PER_DAY;
  return {
    ...loan,
    bookTitle: book ? book.title : "Buku Dihapus",
    memberName: member ? member.name : "Anggota Dihapus",
    memberCode: member ? member.memberCode : "-",
    status: loan.returnDate ? "RETURNED" : (overdueDays > 0 ? "OVERDUE" : "BORROWED"),
    overdueDays,
    fine,
  };
}

async function api(url, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const db = loadDB();
  const uid = Number(localStorage.getItem(SESSION_KEY) || 0);
  const currentUser = db.users.find((u) => u.id === uid) || null;

  const requireAuth = () => {
    if (!currentUser) {
      state.user = null;
      showAuthScreen();
      throw new Error("Sesi berakhir, silakan login kembali");
    }
  };

  if (url === "/api/auth/me" && method === "GET") {
    if (!currentUser) throw new Error("Belum login");
    return sanitizeUser(currentUser);
  }
  if (url === "/api/auth/login" && method === "POST") {
    const user = db.users.find((u) => u.username === (body.username || "").trim() && u.password === body.password);
    if (!user) throw new Error("Username atau password salah");
    localStorage.setItem(SESSION_KEY, String(user.id));
    return { user: sanitizeUser(user) };
  }
  if (url === "/api/auth/logout" && method === "POST") {
    localStorage.removeItem(SESSION_KEY);
    return { ok: true };
  }

  requireAuth();

  if (url === "/api/profile" && method === "PUT") {
    currentUser.fullName = body.fullName || currentUser.fullName;
    currentUser.email = body.email ?? currentUser.email;
    currentUser.phone = body.phone ?? currentUser.phone;
    saveDB(db);
    return { user: sanitizeUser(currentUser) };
  }
  if (url === "/api/profile/password" && method === "PUT") {
    if (body.oldPassword !== currentUser.password) throw new Error("Password lama tidak sesuai");
    if (!body.newPassword || body.newPassword.length < 6) throw new Error("Password baru minimal 6 karakter");
    currentUser.password = body.newPassword;
    saveDB(db);
    return { ok: true };
  }
  if (url === "/api/dashboard" && method === "GET") {
    const enriched = db.loans.map((l) => enrichLoan(l, db));
    const active = enriched.filter((l) => !l.returnDate);
    const overdue = active.filter((l) => l.overdueDays > 0);
    const returnedFines = enriched.filter((l) => l.returnDate).reduce((s, l) => s + (l.fine || 0), 0);
    const activeFines = overdue.reduce((s, l) => s + (l.fine || 0), 0);
    return {
      totalTitles: db.books.length,
      totalCopies: db.books.reduce((s, b) => s + b.totalCopies, 0),
      availableCopies: db.books.reduce((s, b) => s + b.availableCopies, 0),
      activeLoans: active.length,
      totalMembers: db.members.length,
      overdueLoans: overdue.length,
      totalFines: returnedFines + activeFines,
    };
  }
  if (url === "/api/books" && method === "GET") {
    return [...db.books].sort((a, b) => b.id - a.id);
  }
  if (url === "/api/books" && method === "POST") {
    const copies = Number(body.totalCopies || 1);
    const b = { id: db.nextBookId++, isbn: body.isbn || "-", title: body.title, author: body.author, category: body.category || "Umum", year: Number(body.year || 2025), totalCopies: copies, availableCopies: copies };
    db.books.push(b);
    saveDB(db);
    return b;
  }
  const bookMatch = url.match(/^\/api\/books\/(\d+)$/);
  if (bookMatch) {
    const id = Number(bookMatch[1]);
    const idx = db.books.findIndex((b) => b.id === id);
    if (idx === -1) throw new Error("Buku tidak ditemukan");
    if (method === "PUT") {
      const old = db.books[idx];
      const borrowed = old.totalCopies - old.availableCopies;
      const newTotal = Math.max(borrowed, Number(body.totalCopies || old.totalCopies));
      db.books[idx] = { ...old, ...body, totalCopies: newTotal, availableCopies: newTotal - borrowed };
      saveDB(db);
      return db.books[idx];
    }
    if (method === "DELETE") {
      if (db.loans.some((l) => l.bookId === id && !l.returnDate)) throw new Error("Buku sedang dipinjam dan tidak dapat dihapus");
      db.books.splice(idx, 1);
      saveDB(db);
      return { ok: true };
    }
  }
  if (url === "/api/members" && method === "GET") {
    return [...db.members].sort((a, b) => b.id - a.id).map((m) => ({
      ...m,
      activeLoanCount: db.loans.filter((l) => l.memberId === m.id && !l.returnDate).length,
    }));
  }
  if (url === "/api/members" && method === "POST") {
    const code = body.memberCode || `ANG-${String(db.nextMemberId).padStart(3, "0")}`;
    const m = { id: db.nextMemberId++, memberCode: code, name: body.name, email: body.email || "-", phone: body.phone || "-" };
    db.members.push(m);
    saveDB(db);
    return m;
  }
  const memberMatch = url.match(/^\/api\/members\/(\d+)$/);
  if (memberMatch && method === "DELETE") {
    const id = Number(memberMatch[1]);
    if (db.loans.some((l) => l.memberId === id && !l.returnDate)) throw new Error("Anggota masih memiliki pinjaman aktif");
    db.members = db.members.filter((m) => m.id !== id);
    saveDB(db);
    return { ok: true };
  }
  if (url === "/api/loans" && method === "GET") {
    return [...db.loans].sort((a, b) => b.id - a.id).map((l) => enrichLoan(l, db));
  }
  if (url === "/api/loans" && method === "POST") {
    const book = db.books.find((b) => b.id === Number(body.bookId));
    const member = db.members.find((m) => m.id === Number(body.memberId));
    if (!book || book.availableCopies < 1) throw new Error("Stok buku tidak tersedia");
    if (!member) throw new Error("Anggota tidak ditemukan");
    const loan = { id: db.nextLoanId++, bookId: book.id, memberId: member.id, loanDate: todayISO(0), dueDate: body.dueDate || todayISO(7), returnDate: null, fine: 0 };
    book.availableCopies -= 1;
    db.loans.push(loan);
    saveDB(db);
    return enrichLoan(loan, db);
  }
  const returnMatch = url.match(/^\/api\/loans\/(\d+)\/return$/);
  if (returnMatch && method === "POST") {
    const id = Number(returnMatch[1]);
    const loan = db.loans.find((l) => l.id === id);
    if (!loan || loan.returnDate) throw new Error("Transaksi tidak valid");
    const today = todayISO(0);
    loan.returnDate = today;
    loan.fine = daysBetween(loan.dueDate, today) * FINE_PER_DAY;
    const book = db.books.find((b) => b.id === loan.bookId);
    if (book && book.availableCopies < book.totalCopies) book.availableCopies += 1;
    saveDB(db);
    return { ...enrichLoan(loan, db), fineAmount: loan.fine };
  }

  throw new Error("Endpoint tidak ditemukan: " + url);
}

async function checkSession() {
  try {
    const user = await api("/api/auth/me");
    state.user = user;
    renderProfile();
    showAppScreen();
    await refreshAll();
  } catch {
    state.user = null;
    showAuthScreen();
  }
}

async function submitLogin(e) {
  e.preventDefault();
  try {
    const res = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        username: document.getElementById("login-username").value,
        password: document.getElementById("login-password").value,
      }),
    });
    state.user = res.user;
    document.getElementById("login-password").value = "";
    renderProfile();
    showAppScreen();
    switchTab("dashboard");
    showToast(`Selamat datang, ${res.user.full_name}`);
    await refreshAll();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function logout() {
  try {
    await api("/api/auth/logout", { method: "POST" });
  } catch {
    // tetap kembali ke layar login
  }
  state.user = null;
  showAuthScreen();
  showToast("Anda telah keluar dari akun");
}

function switchTab(tabId) {
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabId);
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `tab-${tabId}`);
  });
  document.getElementById("page-title").textContent = TAB_META[tabId].title;
  document.getElementById("page-subtitle").textContent = TAB_META[tabId].subtitle;
}

function renderProfile() {
  const u = state.user;
  if (!u) return;
  const initial = (u.full_name || u.username || "U").trim().charAt(0).toUpperCase();

  document.getElementById("sidebar-avatar").textContent = initial;
  document.getElementById("sidebar-user-name").textContent = u.full_name;
  document.getElementById("sidebar-user-role").textContent = u.role === "ADMIN" ? "Petugas (ADMIN)" : "Anggota (USER)";

  document.getElementById("profile-avatar-lg").textContent = initial;
  document.getElementById("profile-display-name").textContent = u.full_name;
  document.getElementById("profile-display-username").textContent = `@${u.username}`;
  document.getElementById("profile-role-badge").textContent = u.role;
  document.getElementById("profile-code-badge").textContent = u.member_code || "-";
  document.getElementById("profile-info-email").textContent = u.email || "-";
  document.getElementById("profile-info-phone").textContent = u.phone || "-";

  document.getElementById("profile-fullname").value = u.full_name || "";
  document.getElementById("profile-email").value = u.email || "";
  document.getElementById("profile-phone").value = u.phone || "";
}

async function submitProfileUpdate(e) {
  e.preventDefault();
  try {
    const res = await api("/api/profile", {
      method: "PUT",
      body: JSON.stringify({
        full_name: document.getElementById("profile-fullname").value,
        email: document.getElementById("profile-email").value,
        phone: document.getElementById("profile-phone").value,
      }),
    });
    state.user = res.user;
    renderProfile();
    showToast("Profil berhasil diperbarui");
  } catch (err) {
    showToast(err.message, true);
  }
}

async function submitPasswordChange(e) {
  e.preventDefault();
  const currentPassword = document.getElementById("pwd-current").value;
  const newPassword = document.getElementById("pwd-new").value;
  const confirmPassword = document.getElementById("pwd-confirm").value;

  if (newPassword !== confirmPassword) {
    showToast("Konfirmasi password baru tidak cocok", true);
    return;
  }

  try {
    await api("/api/profile/password", {
      method: "PUT",
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    });
    document.getElementById("pwd-current").value = "";
    document.getElementById("pwd-new").value = "";
    document.getElementById("pwd-confirm").value = "";
    showToast("Password berhasil diubah");
  } catch (err) {
    showToast(err.message, true);
  }
}

async function refreshAll() {
  try {
    const [dashboard, books, members, loans] = await Promise.all([
      api("/api/dashboard"),
      api("/api/books"),
      api("/api/members"),
      api("/api/loans"),
    ]);
    state = { ...state, dashboard, books, members, loans };
    renderDashboard();
    renderCategoryFilter();
    renderBooks();
    renderMembers();
    renderLoans();
  } catch (err) {
    showToast(err.message, true);
  }
}

function formatRupiah(num) {
  return "Rp " + Number(num || 0).toLocaleString("id-ID");
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderDashboard() {
  const d = state.dashboard;
  document.getElementById("kpi-titles").textContent = d.total_titles ?? 0;
  document.getElementById("kpi-copies").textContent = `${d.total_copies ?? 0} total eksemplar`;
  document.getElementById("kpi-available").textContent = d.available_copies ?? 0;
  document.getElementById("kpi-active").textContent = d.active_loans ?? 0;
  document.getElementById("kpi-members").textContent = `${d.total_members ?? 0} anggota terdaftar`;
  document.getElementById("kpi-overdue").textContent = d.overdue_loans ?? 0;
  document.getElementById("kpi-fines").textContent = `Total denda: ${formatRupiah(d.total_fines)}`;

  const activeLoans = state.loans.filter((l) => l.status === "dipinjam").slice(0, 6);
  const tbody = document.getElementById("dashboard-loans-body");
  if (activeLoans.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#64748b;">Tidak ada pinjaman aktif saat ini.</td></tr>`;
    return;
  }
  tbody.innerHTML = activeLoans
    .map((l) => `
      <tr>
        <td><strong>${escapeHtml(l.book_title)}</strong></td>
        <td>${escapeHtml(l.member_name)} (${escapeHtml(l.member_code)})</td>
        <td>${l.borrow_date}</td>
        <td>${l.due_date}</td>
        <td>${renderLoanBadge(l)}</td>
        <td>
          <button class="btn btn-sm btn-success" onclick="returnBook(${l.id})">Kembalikan</button>
        </td>
      </tr>
    `)
    .join("");
}

function renderLoanBadge(loan) {
  if (loan.status === "dikembalikan") {
    return `<span class="badge badge-returned">Dikembalikan</span>`;
  }
  if (loan.is_overdue) {
    return `<span class="badge badge-overdue">Terlambat ${loan.days_late} hari</span>`;
  }
  return `<span class="badge badge-active">Dipinjam</span>`;
}

function renderCategoryFilter() {
  const select = document.getElementById("book-category-filter");
  const current = select.value;
  const categories = [...new Set(state.books.map((b) => b.category))].sort();
  select.innerHTML = `<option value="all">Semua Kategori</option>` +
    categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  if (categories.includes(current)) {
    select.value = current;
  }
}

function renderBooks() {
  const q = document.getElementById("book-search").value.toLowerCase();
  const cat = document.getElementById("book-category-filter").value;
  const filtered = state.books.filter((b) => {
    const matchText =
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.isbn.toLowerCase().includes(q);
    const matchCat = cat === "all" || b.category === cat;
    return matchText && matchCat;
  });

  const tbody = document.getElementById("books-table-body");
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:#64748b;">Buku tidak ditemukan.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((b) => `
      <tr>
        <td><code>${escapeHtml(b.isbn)}</code></td>
        <td><strong>${escapeHtml(b.title)}</strong></td>
        <td>${escapeHtml(b.author)}</td>
        <td>${escapeHtml(b.category)}</td>
        <td>${b.year}</td>
        <td>
          <span class="badge ${b.stock_available > 0 ? "badge-returned" : "badge-empty"}">
            ${b.stock_available} / ${b.stock_total} tersedia
          </span>
        </td>
        <td>
          <button class="btn btn-sm btn-ghost" onclick="openBookModal(${b.id})">Edit</button>
          <button class="btn btn-sm btn-danger" onclick="deleteBook(${b.id})">Hapus</button>
        </td>
      </tr>
    `)
    .join("");
}

function renderMembers() {
  const q = document.getElementById("member-search").value.toLowerCase();
  const filtered = state.members.filter(
    (m) =>
      m.name.toLowerCase().includes(q) ||
      m.member_code.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q)
  );

  const tbody = document.getElementById("members-table-body");
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#64748b;">Anggota tidak ditemukan.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((m) => `
      <tr>
        <td><code>${escapeHtml(m.member_code)}</code></td>
        <td><strong>${escapeHtml(m.name)}</strong></td>
        <td>${escapeHtml(m.email)}</td>
        <td>${escapeHtml(m.phone)}</td>
        <td>${m.active_loans} buku</td>
        <td>
          <button class="btn btn-sm btn-danger" onclick="deleteMember(${m.id})">Hapus</button>
        </td>
      </tr>
    `)
    .join("");
}

function renderLoans() {
  const q = document.getElementById("loan-search").value.toLowerCase();
  const filter = document.getElementById("loan-filter").value;

  const filtered = state.loans.filter((l) => {
    const matchText =
      l.book_title.toLowerCase().includes(q) ||
      l.member_name.toLowerCase().includes(q) ||
      l.member_code.toLowerCase().includes(q);
    if (!matchText) return false;
    if (filter === "dipinjam") return l.status === "dipinjam";
    if (filter === "terlambat") return l.status === "dipinjam" && l.is_overdue;
    if (filter === "dikembalikan") return l.status === "dikembalikan";
    return true;
  });

  const tbody = document.getElementById("loans-table-body");
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:#64748b;">Belum ada data transaksi peminjaman.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((l) => `
      <tr>
        <td>#${l.id}</td>
        <td><strong>${escapeHtml(l.book_title)}</strong></td>
        <td>${escapeHtml(l.member_name)}<br><small style="color:#64748b">${escapeHtml(l.member_code)}</small></td>
        <td>${l.borrow_date}</td>
        <td>${l.due_date}</td>
        <td>${l.return_date || "-"}</td>
        <td>${renderLoanBadge(l)}</td>
        <td>${formatRupiah(l.estimated_fine)}</td>
        <td>
          ${
            l.status === "dipinjam"
              ? `<button class="btn btn-sm btn-success" onclick="returnBook(${l.id})">Kembalikan</button>`
              : `<span style="color:#64748b;font-size:12px;">Selesai</span>`
          }
        </td>
      </tr>
    `)
    .join("");
}

function openModal(id) { document.getElementById(id).classList.add("open"); }
function closeModal(id) { document.getElementById(id).classList.remove("open"); }

function openLoanModal() {
  const memberSelect = document.getElementById("loan-member-id");
  const bookSelect = document.getElementById("loan-book-id");

  memberSelect.innerHTML = state.members
    .map((m) => `<option value="${m.id}">${escapeHtml(m.member_code)} — ${escapeHtml(m.name)}</option>`)
    .join("");

  const availableBooks = state.books.filter((b) => b.stock_available > 0);
  if (availableBooks.length === 0) {
    bookSelect.innerHTML = `<option value="">Tidak ada buku yang tersedia</option>`;
  } else {
    bookSelect.innerHTML = availableBooks
      .map((b) => `<option value="${b.id}">${escapeHtml(b.title)} (Sisa: ${b.stock_available})</option>`)
      .join("");
  }

  const today = new Date();
  const due = new Date(today);
  due.setDate(today.getDate() + 7);
  document.getElementById("loan-borrow-date").value = today.toISOString().split("T")[0];
  document.getElementById("loan-due-date").value = due.toISOString().split("T")[0];
  document.getElementById("loan-notes").value = "";

  openModal("modal-loan");
}

async function submitLoan(e) {
  e.preventDefault();
  try {
    await api("/api/loans", {
      method: "POST",
      body: JSON.stringify({
        member_id: document.getElementById("loan-member-id").value,
        book_id: document.getElementById("loan-book-id").value,
        borrow_date: document.getElementById("loan-borrow-date").value,
        due_date: document.getElementById("loan-due-date").value,
        notes: document.getElementById("loan-notes").value,
      }),
    });
    closeModal("modal-loan");
    showToast("Peminjaman buku berhasil dicatat");
    refreshAll();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function returnBook(loanId) {
  try {
    const res = await api(`/api/loans/${loanId}/return`, { method: "POST" });
    const fineMsg = res.fine > 0 ? ` (Denda: ${formatRupiah(res.fine)})` : "";
    showToast(`Buku dikembalikan${fineMsg}`);
    refreshAll();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openBookModal(bookId = null) {
  const titleEl = document.getElementById("book-modal-title");
  if (bookId) {
    const b = state.books.find((x) => x.id === bookId);
    titleEl.textContent = "Edit Data Buku";
    document.getElementById("book-id").value = b.id;
    document.getElementById("book-isbn").value = b.isbn;
    document.getElementById("book-year").value = b.year;
    document.getElementById("book-title").value = b.title;
    document.getElementById("book-author").value = b.author;
    document.getElementById("book-category").value = b.category;
    document.getElementById("book-stock").value = b.stock_total;
  } else {
    titleEl.textContent = "Tambah Buku Baru";
    document.getElementById("book-id").value = "";
    document.getElementById("book-isbn").value = "";
    document.getElementById("book-year").value = new Date().getFullYear();
    document.getElementById("book-title").value = "";
    document.getElementById("book-author").value = "";
    document.getElementById("book-category").value = "";
    document.getElementById("book-stock").value = 1;
  }
  openModal("modal-book");
}

async function submitBook(e) {
  e.preventDefault();
  const id = document.getElementById("book-id").value;
  const payload = {
    isbn: document.getElementById("book-isbn").value,
    year: document.getElementById("book-year").value,
    title: document.getElementById("book-title").value,
    author: document.getElementById("book-author").value,
    category: document.getElementById("book-category").value,
    stock_total: document.getElementById("book-stock").value,
  };

  try {
    if (id) {
      await api(`/api/books/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("Data buku berhasil diperbarui");
    } else {
      await api("/api/books", { method: "POST", body: JSON.stringify(payload) });
      showToast("Buku baru berhasil ditambahkan");
    }
    closeModal("modal-book");
    refreshAll();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteBook(bookId) {
  if (!confirm("Yakin ingin menghapus buku ini dari katalog?")) return;
  try {
    await api(`/api/books/${bookId}`, { method: "DELETE" });
    showToast("Buku berhasil dihapus");
    refreshAll();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openMemberModal() {
  const nextNum = String(state.members.length + 1).padStart(3, "0");
  document.getElementById("member-code").value = `ANG-${nextNum}`;
  document.getElementById("member-name").value = "";
  document.getElementById("member-email").value = "";
  document.getElementById("member-phone").value = "";
  openModal("modal-member");
}

async function submitMember(e) {
  e.preventDefault();
  try {
    await api("/api/members", {
      method: "POST",
      body: JSON.stringify({
        member_code: document.getElementById("member-code").value,
        name: document.getElementById("member-name").value,
        email: document.getElementById("member-email").value,
        phone: document.getElementById("member-phone").value,
      }),
    });
    closeModal("modal-member");
    showToast("Anggota baru berhasil ditambahkan");
    refreshAll();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteMember(memberId) {
  if (!confirm("Yakin ingin menghapus anggota ini?")) return;
  try {
    await api(`/api/members/${memberId}`, { method: "DELETE" });
    showToast("Anggota berhasil dihapus");
    refreshAll();
  } catch (err) {
    showToast(err.message, true);
  }
}

function showToast(msg, isError = false) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = "toast show" + (isError ? " error" : "");
  setTimeout(() => {
    el.className = "toast";
  }, 3000);
}
