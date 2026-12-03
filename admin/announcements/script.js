
/* =========================================
   ENGLISH UP — ANNOUNCEMENTS ADMIN
   Timeweb API + PostgreSQL
========================================= */

(() => {
  "use strict";

  const API_BASE = "/api/announcements";
  const TOKEN_KEY = "englishUpToken";

  const $ = (id) => document.getElementById(id);

  const elements = {
    formPanel: $("announcementFormPanel"),
    form: $("announcementForm"),
    formTitle: $("announcementFormTitle"),
    id: $("announcementId"),
    title: $("announcementTitle"),
    category: $("announcementCategory"),
    audience: $("announcementAudience"),
    content: $("announcementContent"),
    priority: $("announcementPriority"),
    status: $("announcementStatus"),
    start: $("announcementStart"),
    end: $("announcementEnd"),
    table: $("announcementsTableBody"),
    count: $("announcementCount"),
    search: $("announcementSearch"),
    statusFilter: $("announcementStatusFilter"),
    categoryFilter: $("announcementCategoryFilter"),
    total: $("totalAnnouncements"),
    active: $("activeAnnouncements"),
    drafts: $("draftAnnouncements"),
    archived: $("archivedAnnouncements"),
    save: $("saveAnnouncement")
  };

  const categoryLabels = {
    general: "Umumiy",
    course: "Kurslar",
    lesson: "Darslar",
    exam: "Imtihonlar",
    maintenance: "Texnik ishlar",
    important: "Muhim xabar"
  };

  const audienceLabels = {
    all: "Barcha o‘quvchilar",
    beginner: "Beginner",
    elementary: "Elementary",
    "pre-intermediate": "Pre-Intermediate",
    intermediate: "Intermediate",
    "upper-intermediate": "Upper-Intermediate",
    ielts: "IELTS",
    subscribers: "Obunachilar"
  };

  const statusLabels = {
    active: "Faol",
    draft: "Qoralama",
    archived: "Arxiv"
  };

  const priorityLabels = {
    normal: "Oddiy",
    important: "Muhim",
    urgent: "Juda muhim"
  };

  let announcements = [];
  let loading = false;
  let saving = false;

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function notify(message, type = "info") {
    if (typeof window.showToast === "function") {
      window.showToast(message, type);
    } else {
      alert(message);
    }
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  async function apiRequest(path, options = {}) {
    const token = getToken();

    if (!token) {
      window.location.href = "../login/index.html";
      throw new Error("Admin tizimiga qayta kiring.");
    }

    const headers = {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {})
    };

    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers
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
      throw new Error("Admin ruxsati yo‘q. Qayta tizimga kiring.");
    }

    if (!response.ok || data.success === false) {
      throw new Error(
        data.message || "Server bilan bog‘lanishda xatolik."
      );
    }

    return data;
  }

  function normalizeAnnouncement(item) {
    const status = item.status ||
      (item.is_active ? "active" : "draft");

    return {
      id: item.id,
      title: item.title || "",
      content: item.content ?? item.message ?? "",
      category: item.category || "general",
      audience: item.audience || "all",
      priority: item.priority || "normal",
      status,
      start: item.start || item.publish_at || "",
      end: item.end || "",
      createdAt: item.created_at || item.createdAt || null,
      updatedAt: item.updated_at || item.updatedAt || null
    };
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

  function toDateTimeInput(value) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return String(value).slice(0, 16);
    }

    const offset = date.getTimezoneOffset() * 60000;

    return new Date(date.getTime() - offset)
      .toISOString()
      .slice(0, 16);
  }

  function toISOString(value) {
    if (!value) return null;

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return null;
    }

    return date.toISOString();
  }

  function updateStats() {
    elements.total.textContent = announcements.length;

    elements.active.textContent = announcements.filter(
      (item) => item.status === "active"
    ).length;

    elements.drafts.textContent = announcements.filter(
      (item) => item.status === "draft"
    ).length;

    elements.archived.textContent = announcements.filter(
      (item) => item.status === "archived"
    ).length;
  }

  function getFilteredAnnouncements() {
    const query = elements.search.value.trim().toLowerCase();
    const status = elements.statusFilter.value;
    const category = elements.categoryFilter.value;

    return announcements
      .filter((item) => {
        const matchesSearch =
          item.title.toLowerCase().includes(query) ||
          item.content.toLowerCase().includes(query);

        const matchesStatus =
          status === "all" || item.status === status;

        const matchesCategory =
          category === "all" || item.category === category;

        return matchesSearch && matchesStatus && matchesCategory;
      })
      .sort((a, b) =>
        new Date(b.createdAt || 0) -
        new Date(a.createdAt || 0)
      );
  }

  function renderAnnouncements() {
    const filtered = getFilteredAnnouncements();

    if (!filtered.length) {
      elements.table.innerHTML = `
        <tr>
          <td colspan="7" class="announcement-empty">
            Hozircha e’lon topilmadi.
          </td>
        </tr>
      `;
    } else {
      elements.table.innerHTML = filtered.map((item) => {
        const preview = item.content.slice(0, 100);

        return `
          <tr>
            <td>
              <div class="announcement-title">
                ${escapeHTML(item.title)}
              </div>
              <div class="announcement-preview">
                ${escapeHTML(preview)}${item.content.length > 100 ? "..." : ""}
              </div>
            </td>

            <td>
              <span class="announcement-category">
                ${escapeHTML(categoryLabels[item.category] || item.category)}
              </span>
            </td>

            <td>
              ${escapeHTML(audienceLabels[item.audience] || item.audience)}
            </td>

            <td>
              <span class="announcement-priority ${escapeHTML(item.priority)}">
                ${escapeHTML(priorityLabels[item.priority] || item.priority)}
              </span>
            </td>

            <td>
              <span class="announcement-status ${escapeHTML(item.status)}">
                ${escapeHTML(statusLabels[item.status] || item.status)}
              </span>
            </td>

            <td>${escapeHTML(formatDate(item.createdAt))}</td>

            <td>
              <div class="announcement-actions">
                <button
                  type="button"
                  class="edit-announcement"
                  data-action="edit"
                  data-id="${escapeHTML(item.id)}">
                  Tahrirlash
                </button>

                <button
                  type="button"
                  class="delete-announcement"
                  data-action="delete"
                  data-id="${escapeHTML(item.id)}">
                  O‘chirish
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join("");
    }

    elements.count.textContent =
      `Jami: ${filtered.length} ta e’lon`;

    updateStats();
  }

  async function loadAnnouncements() {
    if (loading) return;

    loading = true;

    elements.table.innerHTML = `
      <tr>
        <td colspan="7">E’lonlar yuklanmoqda...</td>
      </tr>
    `;

    try {
      const data = await apiRequest("/admin/all");

      announcements = Array.isArray(data.announcements)
        ? data.announcements.map(normalizeAnnouncement)
        : [];

      renderAnnouncements();
    } catch (error) {
      elements.table.innerHTML = `
        <tr>
          <td colspan="7">
            E’lonlarni yuklab bo‘lmadi.
          </td>
        </tr>
      `;

      notify(error.message, "error");
    } finally {
      loading = false;
    }
  }

  function openForm(item = null) {
    elements.form.reset();

    if (item) {
      elements.formTitle.textContent = "E’lonni tahrirlash";
      elements.id.value = item.id;
      elements.title.value = item.title;
      elements.category.value = item.category;
      elements.audience.value = item.audience;
      elements.content.value = item.content;
      elements.priority.value = item.priority;
      elements.status.value = item.status;
      elements.start.value = toDateTimeInput(item.start);
      elements.end.value = toDateTimeInput(item.end);
    } else {
      elements.formTitle.textContent = "Yangi e’lon";
      elements.id.value = "";
      elements.priority.value = "normal";
      elements.status.value = "draft";
      elements.category.value = "general";
      elements.audience.value = "all";
    }

    elements.formPanel.hidden = false;

    elements.formPanel.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  function closeForm() {
    elements.form.reset();
    elements.id.value = "";
    elements.formPanel.hidden = true;
  }

  function validateForm() {
    const title = elements.title.value.trim();
    const content = elements.content.value.trim();
    const start = elements.start.value;
    const end = elements.end.value;

    if (!title || !content) {
      notify("Sarlavha va e’lon matnini kiriting.", "error");
      return false;
    }

    if (title.length > 200) {
      notify("Sarlavha 200 belgidan oshmasligi kerak.", "error");
      return false;
    }

    if (content.length > 10000) {
      notify("E’lon matni 10000 belgidan oshmasligi kerak.", "error");
      return false;
    }

    if (start && end && new Date(end) <= new Date(start)) {
      notify(
        "Tugash sanasi boshlanish sanasidan keyin bo‘lishi kerak.",
        "error"
      );
      return false;
    }

    return true;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving || !validateForm()) return;

    const id = elements.id.value;

    const payload = {
      title: elements.title.value.trim(),
      content: elements.content.value.trim(),
      category: elements.category.value,
      audience: elements.audience.value,
      priority: elements.priority.value,
      status: elements.status.value,
      start: toISOString(elements.start.value),
      end: toISOString(elements.end.value)
    };

    saving = true;
    elements.save.disabled = true;
    elements.save.textContent = "Saqlanmoqda...";

    try {
      if (id) {
        await apiRequest(`/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });

        notify("E’lon yangilandi.", "success");
      } else {
        await apiRequest("/", {
          method: "POST",
          body: JSON.stringify(payload)
        });

        notify("Yangi e’lon yaratildi.", "success");
      }

      closeForm();
      await loadAnnouncements();
    } catch (error) {
      notify(error.message, "error");
    } finally {
      saving = false;
      elements.save.disabled = false;
      elements.save.textContent = "Saqlash";
    }
  }

  async function handleTableClick(event) {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    const item = announcements.find(
      (entry) => String(entry.id) === String(id)
    );

    if (!item) return;

    if (action === "edit") {
      openForm(item);
      return;
    }

    if (action === "delete") {
      const confirmed = confirm(
        `"${item.title}" e’lonini o‘chirmoqchimisiz?`
      );

      if (!confirmed) return;

      button.disabled = true;

      try {
        await apiRequest(`/${encodeURIComponent(id)}`, {
          method: "DELETE"
        });

        notify("E’lon o‘chirildi.", "success");
        await loadAnnouncements();
      } catch (error) {
        button.disabled = false;
        notify(error.message, "error");
      }
    }
  }

  function bindEvents() {
    $("addAnnouncementBtn").addEventListener("click", () => {
      openForm();
    });

    $("closeAnnouncementForm").addEventListener("click", closeForm);
    $("cancelAnnouncement").addEventListener("click", closeForm);

    elements.form.addEventListener("submit", handleSubmit);
    elements.table.addEventListener("click", handleTableClick);

    elements.search.addEventListener("input", renderAnnouncements);
    elements.statusFilter.addEventListener("change", renderAnnouncements);
    elements.categoryFilter.addEventListener("change", renderAnnouncements);

    $("refreshAnnouncements").addEventListener(
      "click",
      loadAnnouncements
    );
  }

  function init() {
    bindEvents();
    closeForm();
    loadAnnouncements();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
