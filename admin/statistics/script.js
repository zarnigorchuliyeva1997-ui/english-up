
/* ==========================================
   ENGLISH UP — ADMIN STATISTICS
   Timeweb API + PostgreSQL
   ========================================== */

"use strict";

(() => {
  const $ = (id) => document.getElementById(id);

  const elements = {
    totalStudents: $("totalStudents"),
    activeSubscriptions: $("activeSubscriptions"),
    totalResults: $("totalResults"),
    averageScore: $("averageScore"),
    levelStats: $("levelStats"),
    resultStats: $("resultStats"),
    recentResults: $("recentResults"),
    refreshButton: $("refreshStats")
  };

  let loading = false;

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);

  function showMessage(container, message) {
    if (!container) return;

    container.innerHTML = `
      <p class="empty-state">${escapeHTML(message)}</p>
    `;
  }

  function getScore(result) {
    const score = Number(result.score);

    if (Number.isFinite(score) && score >= 0 && score <= 100) {
      return score;
    }

    const correct = Number(result.correct_answers);
    const total = Number(result.total_questions);

    if (
      Number.isFinite(correct) &&
      Number.isFinite(total) &&
      total > 0
    ) {
      return Math.max(
        0,
        Math.min(100, (correct / total) * 100)
      );
    }

    return null;
  }

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("uz-UZ");
  }

  async function loadAllStudents() {
    const firstPage = await window.AdminAPI.get(
      "/admin/students?page=1&limit=100"
    );

    const students = Array.isArray(firstPage.students)
      ? [...firstPage.students]
      : [];

    const totalPages = Number(
      firstPage.pagination?.totalPages || 1
    );

    for (let page = 2; page <= totalPages; page++) {
      const data = await window.AdminAPI.get(
        `/admin/students?page=${page}&limit=100`
      );

      if (Array.isArray(data.students)) {
        students.push(...data.students);
      }
    }

    return students;
  }

  function renderSummary(statistics) {
    const students = statistics.students || {};
    const subscriptions = statistics.subscriptions || {};
    const tests = statistics.tests || {};
    const reading = statistics.reading || {};

    const totalResults =
      Number(tests.attempts || 0) +
      Number(reading.attempts || 0);

    const totalScore =
      Number(tests.average_score || 0) *
        Number(tests.attempts || 0) +
      Number(reading.average_score || 0) *
        Number(reading.attempts || 0);

    const average = totalResults
      ? Math.round(totalScore / totalResults)
      : 0;

    elements.totalStudents.textContent =
      Number(students.total || 0);

    elements.activeSubscriptions.textContent =
      Number(subscriptions.active || 0);

    elements.totalResults.textContent = totalResults;

    elements.averageScore.textContent = `${average}%`;
  }

  function renderLevels(students) {
    const levels = [
      ["beginner", "Beginner"],
      ["elementary", "Elementary"],
      ["pre-intermediate", "Pre-Intermediate"],
      ["intermediate", "Intermediate"],
      ["upper-intermediate", "Upper-Intermediate"],
      ["ielts", "IELTS"]
    ];

    if (!students.length) {
      showMessage(
        elements.levelStats,
        "Hozircha o‘quvchilar yo‘q."
      );
      return;
    }

    const counts = levels.map(([key, label]) => ({
      label,
      count: students.filter((student) => {
        const level = String(student.level || "")
          .toLowerCase()
          .replace(/_/g, "-");

        return level === key;
      }).length
    }));

    const knownLevels = levels.map(([key]) => key);

    const unknown = students.filter((student) => {
      const level = String(student.level || "")
        .toLowerCase()
        .replace(/_/g, "-");

      return !knownLevels.includes(level);
    }).length;

    if (unknown) {
      counts.push({
        label: "Boshqa / belgilanmagan",
        count: unknown
      });
    }

    elements.levelStats.innerHTML = counts.map((item) => {
      const percent = students.length
        ? (item.count / students.length) * 100
        : 0;

      return `
        <div class="level-stat-item">
          <div class="level-stat-top">
            <span>${escapeHTML(item.label)}</span>
            <strong>${item.count}</strong>
          </div>

          <div class="progress-track">
            <div
              class="progress-fill"
              style="width:${percent}%">
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderResultStats(statistics) {
    const categories = [
      {
        label: "Test",
        count: Number(statistics.tests?.attempts || 0)
      },
      {
        label: "Reading",
        count: Number(statistics.reading?.attempts || 0)
      },
      {
        label: "Writing",
        count: Number(statistics.writing?.submissions || 0)
      },
      {
        label: "Speaking",
        count: Number(statistics.speaking?.submissions || 0)
      }
    ].filter((item) => item.count > 0);

    if (!categories.length) {
      showMessage(
        elements.resultStats,
        "Hozircha natijalar mavjud emas."
      );
      return;
    }

    elements.resultStats.innerHTML = categories.map((item) => `
      <div class="result-stat-item">
        <span>${escapeHTML(item.label)}</span>
        <strong>${item.count}</strong>
      </div>
    `).join("");
  }

  function renderRecentResults(results) {
    if (!results.length) {
      elements.recentResults.innerHTML = `
        <tr>
          <td colspan="5" class="empty-state">
            Hozircha natijalar yo‘q.
          </td>
        </tr>
      `;
      return;
    }

    elements.recentResults.innerHTML = results.map((result) => {
      const score = getScore(result);

      const name =
        result.student_name ||
        result.name ||
        "Noma’lum o‘quvchi";

      const type =
        result.result_type ||
        result.type ||
        "Test";

      const title = result.title || type;

      return `
        <tr>
          <td>${escapeHTML(name)}</td>
          <td>${escapeHTML(title)}</td>
          <td>${escapeHTML(type)}</td>
          <td>
            ${score === null ? "—" : `${Math.round(score)}%`}
          </td>
          <td>${escapeHTML(formatDate(result.created_at))}</td>
        </tr>
      `;
    }).join("");
  }

  async function refreshStatistics() {
    if (loading) return;

    loading = true;

    elements.refreshButton.disabled = true;
    elements.refreshButton.textContent = "Yuklanmoqda...";

    showMessage(elements.levelStats, "Ma’lumotlar yuklanmoqda...");
    showMessage(elements.resultStats, "Ma’lumotlar yuklanmoqda...");

    elements.recentResults.innerHTML = `
      <tr>
        <td colspan="5">Natijalar yuklanmoqda...</td>
      </tr>
    `;

    try {
      if (!window.AdminAPI) {
        throw new Error("Admin API tizimi yuklanmagan.");
      }

      const [statisticsData, resultsData, students] =
        await Promise.all([
          window.AdminAPI.get("/statistics/"),
          window.AdminAPI.get("/results/admin/all?limit=10&offset=0"),
          loadAllStudents()
        ]);

      if (!statisticsData.success || !statisticsData.statistics) {
        throw new Error("Statistika API noto‘g‘ri javob qaytardi.");
      }

      const statistics = statisticsData.statistics;

      renderSummary(statistics);
      renderLevels(students);
      renderResultStats(statistics);

      const results = Array.isArray(resultsData.results)
        ? resultsData.results
        : [];

      renderRecentResults(results);

    } catch (error) {
      console.error("Statistics loading error:", error);

      showMessage(
        elements.levelStats,
        "Darajalar statistikasini yuklab bo‘lmadi."
      );

      showMessage(
        elements.resultStats,
        "Natijalar statistikasini yuklab bo‘lmadi."
      );

      elements.recentResults.innerHTML = `
        <tr>
          <td colspan="5" class="empty-state">
            Serverdan ma’lumot olishda xatolik yuz berdi.
          </td>
        </tr>
      `;

      if (typeof window.showToast === "function") {
        window.showToast(error.message);
      } else {
        console.error(error.message);
      }
    } finally {
      loading = false;

      elements.refreshButton.disabled = false;
      elements.refreshButton.textContent = "Yangilash";
    }
  }

  elements.refreshButton?.addEventListener(
    "click",
    refreshStatistics
  );

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      refreshStatistics
    );
  } else {
    refreshStatistics();
  }
})();
