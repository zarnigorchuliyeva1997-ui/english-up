
"use strict";

/* =========================================
   ENGLISH UP — WRITING MANAGEMENT
   PostgreSQL API version
========================================= */

(() => {
  const API_URL = "/api/writing";
  const TOKEN_KEY = "englishUpToken";

  const $ = (id) => document.getElementById(id);

  let writingTasks = [];
  let editingTaskId = null;
  let isLoading = false;

  // =========================================
  // AUTHENTICATION
  // =========================================

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function redirectToLogin() {
    localStorage.removeItem("englishUpToken");
    localStorage.removeItem("englishUpAdmin");

    window.location.href = "/admin/login/index.html";
  }

  // =========================================
  // HELPERS
  // =========================================

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function notify(message) {
    let toast = $("writingToast");

    if (!toast) {
      toast = document.createElement("div");
      toast.id = "writingToast";

      toast.style.cssText = `
        position:fixed;
        right:18px;
        bottom:18px;
        z-index:99999;
        background:#25213a;
        color:#fff;
        padding:13px 18px;
        border-radius:10px;
        max-width:320px;
        font-size:14px;
        box-shadow:0 5px 20px #0002;
      `;

      document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.style.display = "block";

    clearTimeout(toast._timer);

    toast._timer = setTimeout(() => {
      toast.style.display = "none";
    }, 3500);
  }

  function levelName(level) {
    const names = {
      beginner: "Beginner",
      elementary: "Elementary",
      preintermediate: "Pre-Intermediate",
      intermediate: "Intermediate",
      upperintermediate: "Upper-Intermediate",
      ielts: "IELTS"
    };

    return names[level] || level || "—";
  }

  function typeName(type) {
    const names = {
      sentence: "Sentence Writing",
      paragraph: "Paragraph",
      essay: "Essay",
      email: "Email / Letter",
      "ielts-task-1": "IELTS Task 1",
      "ielts-task-2": "IELTS Task 2",
      translation: "Translation",
      other: "Other"
    };

    return names[type] || type || "—";
  }

  function statusName(status) {
    const names = {
      active: "Active",
      draft: "Draft",
      archived: "Archived"
    };

    return names[status] || status || "—";
  }

  function normalizeTask(task) {
    return {
      id: task.id,
      title: task.title || "",
      level: task.level || "beginner",
      type: task.type || task.task_type || "essay",
      category: task.category || "",
      time: Number(task.time) || 30,
      minWords: Number(task.minWords) || 0,
      maxWords: Number(task.maxWords) ||
        Number(task.wordLimit) ||
        Number(task.word_limit) ||
        0,
      prompt: task.prompt || task.description || "",
      instructions: task.instructions || "",
      usefulWords: task.usefulWords || "",
      example: task.example || "",
      access: task.access || "free",
      status: task.status ||
        (task.isActive ? "active" : "draft"),
      submissions: Number(task.submissions) || 0,
      createdAt: task.createdAt || task.created_at || null,
      updatedAt: task.updatedAt || task.updated_at || null
    };
  }

  // =========================================
  // API
  // =========================================

  async function apiRequest(path = "", options = {}) {
    const token = getToken();

    if (!token) {
      redirectToLogin();
      throw new Error("Admin sessiyasi topilmadi.");
    }

    const headers = {
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    };

    if (options.body) {
      headers["Content-Type"] = "application/json";
    }

    let response;

    try {
      response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers
      });
    } catch {
      throw new Error(
        "Server bilan bog‘lanib bo‘lmadi. Internet aloqasini tekshiring."
      );
    }

    if (response.status === 401 || response.status === 403) {
      redirectToLogin();
      throw new Error("Admin sessiyasi yoki ruxsati yaroqsiz.");
    }

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error("Serverdan noto‘g‘ri javob olindi.");
    }

    if (!response.ok || data.success === false) {
      throw new Error(
        typeof data.message === "string"
          ? data.message
          : "So‘rovni bajarishda xatolik yuz berdi."
      );
    }

    return data;
  }

  // =========================================
  // STATISTICS
  // =========================================

  function updateStats() {
    if ($("totalTasks")) {
      $("totalTasks").textContent = writingTasks.length;
    }

    if ($("activeTasks")) {
      $("activeTasks").textContent =
        writingTasks.filter(task => task.status === "active").length;
    }

    if ($("draftTasks")) {
      $("draftTasks").textContent =
        writingTasks.filter(task => task.status === "draft").length;
    }

    if ($("totalSubmissions")) {
      $("totalSubmissions").textContent =
        writingTasks.reduce(
          (total, task) =>
            total + (Number(task.submissions) || 0),
          0
        );
    }
  }

  // =========================================
  // FILTERS
  // =========================================

  function getFilteredTasks() {
    const search = ($("taskSearch")?.value || "")
      .trim()
      .toLowerCase();

    const level = $("taskLevelFilter")?.value || "";
    const type = $("taskTypeFilter")?.value || "";
    const status = $("taskStatusFilter")?.value || "";

    return writingTasks.filter(task => {
      const title = String(task.title || "").toLowerCase();
      const category = String(task.category || "").toLowerCase();
      const prompt = String(task.prompt || "").toLowerCase();

      const matchesSearch =
        !search ||
        title.includes(search) ||
        category.includes(search) ||
        prompt.includes(search);

      return (
        matchesSearch &&
        (!level || task.level === level) &&
        (!type || task.type === type) &&
        (!status || task.status === status)
      );
    });
  }

  // =========================================
  // RENDER TABLE
  // =========================================

  function renderTasks() {
    const tbody = $("tasksTableBody");

    if (!tbody) return;

    const filtered = getFilteredTasks();

    if (!filtered.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="writing-empty">
            Hozircha writing topshiriqlari topilmadi.
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = filtered.map(task => `
        <tr>
          <td>
            <strong>${escapeHTML(task.title)}</strong>
            <small>
              ${escapeHTML(task.category || "No category")}
            </small>
          </td>

          <td>${escapeHTML(levelName(task.level))}</td>

          <td>${escapeHTML(typeName(task.type))}</td>

          <td>
            <span class="writing-access ${escapeHTML(task.access)}">
              ${task.access === "free" ? "Free" : "Subscription"}
            </span>
          </td>

          <td>
            <span class="writing-status ${escapeHTML(task.status)}">
              ${escapeHTML(statusName(task.status))}
            </span>
          </td>

          <td>
            <button
              type="button"
              class="writing-action"
              data-action="edit"
              data-id="${escapeHTML(task.id)}">
              Edit
            </button>

            <button
              type="button"
              class="writing-action delete-task"
              data-action="delete"
              data-id="${escapeHTML(task.id)}">
              Delete
            </button>
          </td>
        </tr>
      `).join("");
    }

    if ($("taskCount")) {
      $("taskCount").textContent =
        `${filtered.length} ta topshiriq`;
    }

    updateStats();
  }

  // =========================================
  // LOAD TASKS
  // =========================================

  async function loadTasks() {
    if (isLoading) return;

    isLoading = true;

    const refreshButton = $("refreshTasks");

    if (refreshButton) {
      refreshButton.disabled = true;
    }

    try {
      const data = await apiRequest("/admin/all");

      writingTasks = Array.isArray(data.tasks)
        ? data.tasks.map(normalizeTask)
        : [];

      renderTasks();
    } catch (error) {
      notify(error.message);
    } finally {
      isLoading = false;

      if (refreshButton) {
        refreshButton.disabled = false;
      }
    }
  }

  // =========================================
  // OPEN FORM
  // =========================================

  function openTaskForm(task = null) {
    const form = $("taskForm");

    if (!form) return;

    form.reset();

    editingTaskId = task ? task.id : null;

    $("taskFormTitle").textContent = task
      ? "Edit Writing Task"
      : "Add Writing Task";

    $("taskId").value = task?.id || "";
    $("taskTitle").value = task?.title || "";
    $("taskLevel").value = task?.level || "beginner";
    $("taskType").value = task?.type || "sentence";
    $("taskCategory").value = task?.category || "";
    $("taskTime").value = task?.time ?? 30;
    $("taskWords").value = task?.minWords ?? 0;
    $("taskMaxWords").value = task?.maxWords ?? 0;
    $("taskPrompt").value = task?.prompt || "";
    $("taskInstructions").value = task?.instructions || "";
    $("taskUsefulWords").value = task?.usefulWords || "";
    $("taskExample").value = task?.example || "";
    $("taskAccess").value = task?.access || "free";
    $("taskStatus").value = task?.status || "draft";

    $("taskFormPanel").style.display = "block";

    $("taskFormPanel").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  // =========================================
  // CLOSE FORM
  // =========================================

  function closeTaskForm() {
    if ($("taskFormPanel")) {
      $("taskFormPanel").style.display = "none";
    }

    $("taskForm")?.reset();

    editingTaskId = null;

    if ($("taskId")) {
      $("taskId").value = "";
    }
  }

  // =========================================
  // VALIDATE FORM
  // =========================================

  function collectTaskData() {
    const title = $("taskTitle").value.trim();
    const prompt = $("taskPrompt").value.trim();

    const minWords = Number($("taskWords").value) || 0;
    const maxWords = Number($("taskMaxWords").value) || 0;
    const time = Number($("taskTime").value) || 30;

    if (!title || !prompt) {
      throw new Error(
        "Topshiriq nomi va topshiriq matnini kiriting."
      );
    }

    if (title.length > 180) {
      throw new Error(
        "Topshiriq nomi 180 belgidan oshmasligi kerak."
      );
    }

    if (
      !Number.isInteger(time) ||
      time < 1 ||
      time > 600
    ) {
      throw new Error(
        "Vaqt 1 dan 600 daqiqagacha bo‘lishi kerak."
      );
    }

    if (
      !Number.isInteger(minWords) ||
      minWords < 0 ||
      minWords > 10000
    ) {
      throw new Error("Minimal so‘zlar soni noto‘g‘ri.");
    }

    if (
      !Number.isInteger(maxWords) ||
      maxWords < 0 ||
      maxWords > 10000
    ) {
      throw new Error("Maksimal so‘zlar soni noto‘g‘ri.");
    }

    if (maxWords > 0 && minWords > maxWords) {
      throw new Error(
        "Maksimal so‘zlar soni minimal sondan kam bo‘lmasligi kerak."
      );
    }

    return {
      title,
      level: $("taskLevel").value,
      type: $("taskType").value,
      category: $("taskCategory").value.trim(),
      time,
      minWords,
      maxWords,
      prompt,
      instructions: $("taskInstructions").value.trim(),
      usefulWords: $("taskUsefulWords").value.trim(),
      example: $("taskExample").value.trim(),
      access: $("taskAccess").value,
      status: $("taskStatus").value
    };
  }

  // =========================================
  // CREATE / UPDATE TASK
  // =========================================

  async function handleTaskSubmit(event) {
    event.preventDefault();

    let taskData;

    try {
      taskData = collectTaskData();
    } catch (error) {
      notify(error.message);
      return;
    }

    const submitButton = $("saveTaskBtn");

    if (submitButton) {
      submitButton.disabled = true;
    }

    try {
      if (editingTaskId !== null) {
        await apiRequest(
          `/${encodeURIComponent(editingTaskId)}`,
          {
            method: "PATCH",
            body: JSON.stringify(taskData)
          }
        );

        notify("Writing topshirig‘i yangilandi.");
      } else {
        await apiRequest("", {
          method: "POST",
          body: JSON.stringify(taskData)
        });

        notify("Yangi writing topshirig‘i qo‘shildi.");
      }

      closeTaskForm();
      await loadTasks();
    } catch (error) {
      notify(error.message);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
      }
    }
  }

  // =========================================
  // EDIT TASK
  // =========================================

  function editTask(id) {
    const task = writingTasks.find(
      item => String(item.id) === String(id)
    );

    if (!task) {
      notify("Topshiriq topilmadi.");
      return;
    }

    openTaskForm(task);
  }

  // =========================================
  // DELETE TASK
  // =========================================

  async function deleteTask(id) {
    const task = writingTasks.find(
      item => String(item.id) === String(id)
    );

    if (!task) return;

    if (!confirm(
      `"${task.title}" topshirig‘ini o‘chirmoqchimisiz?`
    )) {
      return;
    }

    try {
      await apiRequest(
        `/${encodeURIComponent(id)}`,
        {
          method: "DELETE"
        }
      );

      notify("Writing topshirig‘i o‘chirildi.");

      await loadTasks();
    } catch (error) {
      notify(error.message);
    }
  }

  // =========================================
  // EVENT LISTENERS
  // =========================================

  function bindEvents() {
    $("taskForm")?.addEventListener(
      "submit",
      handleTaskSubmit
    );

    $("addTaskBtn")?.addEventListener(
      "click",
      () => openTaskForm()
    );

    $("closeTaskForm")?.addEventListener(
      "click",
      closeTaskForm
    );

    $("cancelTaskForm")?.addEventListener(
      "click",
      closeTaskForm
    );

    $("taskSearch")?.addEventListener(
      "input",
      renderTasks
    );

    $("taskLevelFilter")?.addEventListener(
      "change",
      renderTasks
    );

    $("taskTypeFilter")?.addEventListener(
      "change",
      renderTasks
    );

    $("taskStatusFilter")?.addEventListener(
      "change",
      renderTasks
    );

    $("refreshTasks")?.addEventListener(
      "click",
      loadTasks
    );

    $("tasksTableBody")?.addEventListener(
      "click",
      event => {
        const button = event.target.closest(
          "button[data-action]"
        );

        if (!button) return;

        const id = button.dataset.id;

        if (button.dataset.action === "edit") {
          editTask(id);
        }

        if (button.dataset.action === "delete") {
          deleteTask(id);
        }
      }
    );
  }

  // =========================================
  // INITIALIZE
  // =========================================

  document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    loadTasks();
  });
})();
