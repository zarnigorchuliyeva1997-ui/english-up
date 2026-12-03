
/* ENGLISH UP — RESULTS MANAGEMENT
   Timeweb + PostgreSQL API
*/

(() => {
  "use strict";

  const API_BASE = "/api/results";
  const TOKEN_KEY = "englishUpToken";

  const $ = (id) => document.getElementById(id);

  const el = {
    total: $("totalResults"),
    students: $("totalStudents"),
    average: $("averageScore"),
    high: $("highScores"),
    search: $("studentSearch"),
    level: $("levelFilter"),
    type: $("resultTypeFilter"),
    table: $("studentsResultsTable"),
    count: $("studentResultsCount"),
    panel: $("studentDetailPanel"),
    info: $("selectedStudentInfo"),
    detailTotal: $("detailTotalTests"),
    detailAverage: $("detailAverage"),
    detailBest: $("detailBest"),
    detailTable: $("studentDetailResults"),
    detailCount: $("detailResultsCount"),
    refresh: $("refreshResults"),
    close: $("closeStudentDetails")
  };

  let results = [];
  let students = [];
  let selectedStudentId = null;
  let loading = false;

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function showMessage(message, type = "error") {
    if (typeof window.showToast === "function") {
      window.showToast(message, type);
      return;
    }

    alert(message);
  }

  async function apiRequest(path) {
    const token = getToken();

    if (!token) {
      window.location.href = "../login/index.html";
      throw new Error("Admin tizimiga qayta kiring.");
    }

    const response = await fetch(`${API_BASE}${path}`, {
      method: "GET",
      headers: {
        "Accept": "application/json",
        "Authorization": `Bearer ${token}`
      }
    });

    let data = {};

    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (response.status === 401 || response.status === 403) {
      localStorage.removeItem(TOKEN_KEY);
      window.location.href = "../login/index.html";
      throw new Error("Ruxsat berilmadi. Qayta tizimga kiring.");
    }

    if (!response.ok || data.success === false) {
      throw new Error(data.message || "Server bilan bog‘lanishda xatolik.");
    }

    return data;
  }

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleString("uz-UZ", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function getPercentage(item) {
    const score = Number(item.score || 0);
    return Math.max(0, Math.min(100, Math.round(score)));
  }

  function getScoreClass(score) {
    if (score >= 80) return "good";
    if (score >= 60) return "medium";
    return "low";
  }

  function getTypeLabel(type) {
    const labels = {
      test: "Test",
      reading: "Reading"
    };

    return labels[type] || type || "—";
  }

  function normalizeResult(item) {
    return {
      id: item.id,
      userId: item.user_id,
      studentName: item.student_name || "",
      studentEmail: item.student_email || "",
      title: item.title || "Nomsiz topshiriq",
      type: item.result_type || "test",
      totalQuestions: Number(item.total_questions || 0),
      correctAnswers: Number(item.correct_answers || 0),
      score: Number(item.score || 0),
      date: item.created_at || null
    };
  }

  function buildStudents() {
    const map = new Map();

    results.forEach((item) => {
      const id = String(item.userId);

      if (!map.has(id)) {
        map.set(id, {
          id: item.userId,
          name: item.studentName || "Noma’lum o‘quvchi",
          email: item.studentEmail || "",
          results: []
        });
      }

      const student = map.get(id);
      student.results.push(item);

      if (item.studentName) student.name = item.studentName;
      if (item.studentEmail) student.email = item.studentEmail;
    });

    students = Array.from(map.values()).map((student) => {
      const scores = student.results.map(getPercentage);
      const average = scores.length
        ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
        : 0;

      const dates = student.results
        .map((item) => new Date(item.date || 0).getTime())
        .filter(Number.isFinite);

      return {
        ...student,
        average,
        best: scores.length ? Math.max(...scores) : 0,
        lastActivity: dates.length
          ? new Date(Math.max(...dates)).toISOString()
          : null
      };
    });
  }

  function updateStats() {
    const scores = results.map(getPercentage);

    const average = scores.length
      ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
      : 0;

    el.total.textContent = results.length;
    el.students.textContent = students.length;
    el.average.textContent = `${average}%`;
    el.high.textContent = scores.filter((score) => score >= 80).length;
  }

  function getFilteredStudents() {
    const query = el.search.value.trim().toLowerCase();
    const type = el.type.value;

    return students
      .filter((student) => {
        const matchesSearch =
          student.name.toLowerCase().includes(query) ||
          student.email.toLowerCase().includes(query) ||
          String(student.id).includes(query);

        const matchesType =
          type === "all" ||
          student.results.some((item) => item.type === type);

        return matchesSearch && matchesType;
      })
      .sort((a, b) =>
        new Date(b.lastActivity || 0) - new Date(a.lastActivity || 0)
      );
  }

  function renderStudents() {
    const filtered = getFilteredStudents();

    if (!filtered.length) {
      el.table.innerHTML = `
        <tr>
          <td colspan="7" class="results-empty">
            Hozircha natijalar mavjud emas.
          </td>
        </tr>
      `;
    } else {
      el.table.innerHTML = filtered.map((student) => `
        <tr>
          <td>
            <div class="student-name">${escapeHTML(student.name)}</div>
            <div class="student-email">${escapeHTML(student.email)}</div>
          </td>
          <td>
            <span class="student-uid">${escapeHTML(student.id)}</span>
          </td>
          <td>—</td>
          <td>${student.results.length}</td>
          <td>
            <span class="result-score ${getScoreClass(student.average)}">
              ${student.average}%
            </span>
          </td>
          <td>${escapeHTML(formatDate(student.lastActivity))}</td>
          <td>
            <button
              type="button"
              class="view-results-btn"
              data-student-id="${escapeHTML(student.id)}">
              Natijalarni ko‘rish
            </button>
          </td>
        </tr>
      `).join("");
    }

    el.count.textContent = `Jami: ${filtered.length} ta o‘quvchi`;
    updateStats();
  }

  function renderStudentDetails(student, detailResults) {
    const scores = detailResults.map(getPercentage);

    const average = scores.length
      ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
      : 0;

    const best = scores.length ? Math.max(...scores) : 0;

    el.info.textContent =
      `${student.name || "Noma’lum o‘quvchi"} — ${student.email || ""}`;

    el.detailTotal.textContent = detailResults.length;
    el.detailAverage.textContent = `${average}%`;
    el.detailBest.textContent = `${best}%`;

    if (!detailResults.length) {
      el.detailTable.innerHTML = `
        <tr>
          <td colspan="6">Bu o‘quvchida natijalar mavjud emas.</td>
        </tr>
      `;
    } else {
      el.detailTable.innerHTML = detailResults.map((item) => {
        const score = getPercentage(item);

        return `
          <tr>
            <td>${escapeHTML(item.title || "Nomsiz topshiriq")}</td>
            <td>${escapeHTML(getTypeLabel(item.type))}</td>
            <td>—</td>
            <td>${Number(item.correct_answers || 0)} / ${Number(item.total_questions || 0)}</td>
            <td>
              <span class="result-score ${getScoreClass(score)}">
                ${score}%
              </span>
            </td>
            <td>${escapeHTML(formatDate(item.created_at || item.date))}</td>
          </tr>
        `;
      }).join("");
    }

    el.detailCount.textContent = `Jami: ${detailResults.length} ta natija`;
    el.panel.hidden = false;
    el.panel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function openStudentDetails(userId) {
    selectedStudentId = userId;

    try {
      const data = await apiRequest(
        `/admin/student/${encodeURIComponent(userId)}`
      );

      const student = data.student || {};
      const testResults = (data.tests || []).map((item) => ({
        ...item,
        type: "test"
      }));

      const readingResults = (data.reading || []).map((item) => ({
        ...item,
        type: "reading"
      }));

      const detailResults = [...testResults, ...readingResults]
        .sort((a, b) =>
          new Date(b.created_at || 0) - new Date(a.created_at || 0)
        );

      renderStudentDetails(student, detailResults);
    } catch (error) {
      showMessage(error.message);
    }
  }

  async function loadResults() {
    if (loading) return;

    loading = true;
    el.table.innerHTML = `
      <tr>
        <td colspan="7">Natijalar yuklanmoqda...</td>
      </tr>
    `;

    try {
      const data = await apiRequest("/admin/all?limit=100&offset=0");

      results = (data.results || []).map(normalizeResult);
      buildStudents();
      renderStudents();

      if (data.total > results.length) {
        el.count.textContent =
          `Ko‘rsatilmoqda: ${results.length} / ${data.total} ta natija.`;
      }
    } catch (error) {
      el.table.innerHTML = `
        <tr>
          <td colspan="7" class="results-empty">
            Natijalarni yuklab bo‘lmadi.
          </td>
        </tr>
      `;
      showMessage(error.message);
    } finally {
      loading = false;
    }
  }

  function bindEvents() {
    el.search.addEventListener("input", renderStudents);
    el.type.addEventListener("change", renderStudents);

    el.level.addEventListener("change", () => {
      showMessage(
        "Daraja filtri API natijalarida hozircha mavjud emas.",
        "info"
      );
    });

    el.table.addEventListener("click", (event) => {
      const button = event.target.closest("[data-student-id]");
      if (!button) return;

      openStudentDetails(button.dataset.studentId);
    });

    el.refresh.addEventListener("click", loadResults);

    el.close.addEventListener("click", () => {
      selectedStudentId = null;
      el.panel.hidden = true;
    });
  }

  function init() {
    bindEvents();
    el.panel.hidden = true;
    loadResults();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
