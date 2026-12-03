
/* ==========================================
   ENGLISH UP — ADMIN SECURITY
   Timeweb API + PostgreSQL
   ========================================== */

"use strict";

(() => {
  const securityStatus = document.getElementById("securityStatus");

  const cards = document.querySelectorAll(".security-state");
  const tasks = document.querySelectorAll(".task-status");

  const checklist = document.querySelector(".security-checklist");

  let loading = false;

  function setStatus(element, message, state = "pending") {
    if (!element) return;

    element.textContent = message;
    element.classList.remove("pending", "success", "error");
    element.classList.add(state);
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

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleString("uz-UZ");
  }

  function renderOverview(data) {
    const security = data.security || {};
    const users = security.users || {};

    const totalUsers = Number(users.total_users || 0);
    const activeUsers = Number(users.active_users || 0);
    const inactiveUsers = Number(users.inactive_users || 0);
    const totalLogs = Number(security.totalLogs || 0);

    if (securityStatus) {
      securityStatus.textContent =
        `Server bilan aloqa mavjud. Jami foydalanuvchilar: ${totalUsers}.`;
    }

    const cardMessages = [
      "Admin API tekshiruvi muvaffaqiyatli",
      `Faol akkauntlar: ${activeUsers}`,
      "Admin huquqi serverda tekshirildi",
      `Jami xavfsizlik hodisalari: ${totalLogs}`
    ];

    cards.forEach((card, index) => {
      setStatus(card, cardMessages[index] || "Tekshirildi", "success");
    });

    const taskMessages = [
      "Admin autentifikatsiyasi ishlayapti",
      "Admin roli serverda tekshiriladi",
      `Faol va nofaol akkauntlar: ${activeUsers} / ${inactiveUsers}`,
      "Ma’lumotlar PostgreSQL orqali olinmoqda",
      "Admin API himoyasi tekshirildi",
      `Xavfsizlik jurnallari: ${totalLogs}`
    ];

    tasks.forEach((task, index) => {
      setStatus(task, taskMessages[index] || "Tekshirildi", "success");
    });
  }

  function renderLogs(logs) {
    let section = document.getElementById("securityLogsSection");

    if (!section && checklist) {
      section = document.createElement("section");
      section.id = "securityLogsSection";
      section.className = "panel security-logs";

      checklist.closest(".panel")?.after(section);
    }

    if (!section) return;

    if (!Array.isArray(logs) || logs.length === 0) {
      section.innerHTML = `
        <div class="panel-heading">
          <div>
            <h2>Xavfsizlik jurnali</h2>
            <p>Hozircha qayd etilgan hodisalar yo‘q</p>
          </div>
        </div>
        <p class="empty-state">Xavfsizlik hodisalari mavjud emas.</p>
      `;
      return;
    }

    section.innerHTML = `
      <div class="panel-heading">
        <div>
          <h2>Xavfsizlik jurnali</h2>
          <p>Oxirgi ${logs.length} ta hodisa</p>
        </div>
      </div>

      <div class="security-log-list">
        ${logs.map((log) => `
          <article class="security-log-item">
            <div>
              <strong>${escapeHTML(log.event_type)}</strong>
              <p>${escapeHTML(log.description || "Tavsif mavjud emas")}</p>
              <small>
                Foydalanuvchi:
                ${escapeHTML(log.user_name || log.user_id || "Noma’lum")}
              </small>
            </div>

            <time>${escapeHTML(formatDate(log.created_at))}</time>
          </article>
        `).join("")}
      </div>
    `;
  }

  async function loadSecurity() {
    if (loading) return;

    loading = true;

    if (securityStatus) {
      securityStatus.textContent = "Server tekshirilmoqda...";
    }

    cards.forEach((card) => {
      setStatus(card, "Tekshirilmoqda...");
    });

    tasks.forEach((task) => {
      setStatus(task, "Tekshirilmoqda...");
    });

    try {
      if (!window.AdminAPI) {
        throw new Error("Admin API tizimi topilmadi.");
      }

      const [overview, logsData] = await Promise.all([
        window.AdminAPI.get("/security/overview"),
        window.AdminAPI.get("/security/logs?limit=50&offset=0")
      ]);

      if (!overview.success || !overview.security) {
        throw new Error("Xavfsizlik ma’lumotlari noto‘g‘ri.");
      }

      if (!logsData.success) {
        throw new Error("Xavfsizlik jurnali olinmadi.");
      }

      renderOverview(overview);
      renderLogs(logsData.logs);

    } catch (error) {
      console.error("Security API error:", error);

      if (securityStatus) {
        securityStatus.textContent =
          "Xavfsizlik ma’lumotlarini serverdan olishda xatolik.";
      }

      cards.forEach((card) => {
        setStatus(card, "Tekshirib bo‘lmadi", "error");
      });

      tasks.forEach((task) => {
        setStatus(task, "Tekshirib bo‘lmadi", "error");
      });

      let errorBox = document.getElementById("securityError");

      if (!errorBox && checklist) {
        errorBox = document.createElement("p");
        errorBox.id = "securityError";
        errorBox.className = "security-note";
        checklist.closest(".panel")?.append(errorBox);
      }

      if (errorBox) {
        errorBox.textContent = error.message;
      }

    } finally {
      loading = false;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadSecurity);
  } else {
    loadSecurity();
  }

  window.refreshAdminSecurity = loadSecurity;
})();
