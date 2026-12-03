"use strict";

/* =========================================
   ENGLISH UP — SPEAKING MANAGEMENT
   PostgreSQL API version
========================================= */

const API_BASE = "/api/speaking";
const TOKEN_KEY = "englishUpToken";

let speakingTasks = [];
let editingSpeakingId = null;
let activeSpeakingId = null;
let editingSpeakingQuestionId = null;
let activeQuestions = [];

const $ = (id) => document.getElementById(id);

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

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
  let toast = $("speakingToast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "speakingToast";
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
  }, 3000);
}

async function apiRequest(path, options = {}) {
  const token = getToken();

  if (!token) {
    throw new Error("Admin sessiyasi topilmadi. Qayta tizimga kiring.");
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...options.headers
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      data.message || "Admin ruxsati yo‘q. Qayta tizimga kiring."
    );
  }

  if (!response.ok || data.success === false) {
    throw new Error(
      data.message || "Server bilan ishlashda xatolik yuz berdi."
    );
  }

  return data;
}

function setButtonLoading(button, loading, loadingText = "Saving...") {
  if (!button) return;

  if (loading) {
    button.dataset.originalText = button.textContent;
    button.disabled = true;
    button.textContent = loadingText;
  } else {
    button.disabled = false;

    if (button.dataset.originalText) {
      button.textContent = button.dataset.originalText;
      delete button.dataset.originalText;
    }
  }
}

/* =========================================
   LABELS
========================================= */

function levelName(level) {
  const names = {
    beginner: "Beginner",
    elementary: "Elementary",
    preintermediate: "Pre-Intermediate",
    intermediate: "Intermediate",
    upperintermediate: "Upper-Intermediate",
    ielts: "IELTS"
  };

  return names[level] || level;
}

function typeName(type) {
  const names = {
    personal: "Personal Questions",
    dialogue: "Dialogue",
    monologue: "Monologue",
    picture: "Picture Description",
    discussion: "Discussion",
    "ielts-part-1": "IELTS Part 1",
    "ielts-part-2": "IELTS Part 2",
    "ielts-part-3": "IELTS Part 3"
  };

  return names[type] || type;
}

function statusName(status) {
  const names = {
    active: "Active",
    draft: "Draft",
    archived: "Archived"
  };

  return names[status] || status;
}

/* =========================================
   NORMALIZATION
========================================= */

function normalizeTask(task) {
  return {
    ...task,
    id: Number(task.id),
    title: task.title || "",
    level: task.level || "beginner",
    type: task.type || "personal",
    category: task.category || "",
    preparation: Number(task.preparation ?? 30),
    duration: Number(task.duration ?? task.timeLimit ?? 60),
    attempts: Number(task.attempts ?? 3),
    description: task.description || "",
    instructions: task.instructions || "",
    sample: task.sample || "",
    access: task.access || "free",
    status: task.status || (task.isActive ? "active" : "draft"),
    questions: Array.isArray(task.questions) ? task.questions : []
  };
}

function normalizeQuestion(question) {
  return {
    ...question,
    id: Number(question.id),
    taskId: Number(question.taskId ?? question.speaking_task_id),
    text: question.text || question.question || "",
    hint: question.hint || "",
    sample: question.sample || "",
    preparation: Number(question.preparation ?? 0),
    time: Number(question.time ?? question.speaking_seconds ?? 60),
    order: Number(question.order ?? question.question_order ?? 1)
  };
}

/* =========================================
   STATISTICS
========================================= */

function updateSpeakingStats() {
  $("totalSpeakingTasks").textContent = speakingTasks.length;

  $("activeSpeakingTasks").textContent =
    speakingTasks.filter(task => task.status === "active").length;

  $("draftSpeakingTasks").textContent =
    speakingTasks.filter(task => task.status === "draft").length;

  $("totalSpeakingQuestions").textContent =
    speakingTasks.reduce(
      (total, task) => total + Number(task.questionCount || 0),
      0
    );
}

/* =========================================
   FILTERS AND TABLE
========================================= */

function getFilteredSpeakingTasks() {
  const search = ($("speakingSearch")?.value || "")
    .trim()
    .toLowerCase();

  const level = $("speakingLevelFilter")?.value || "";
  const type = $("speakingTypeFilter")?.value || "";
  const status = $("speakingStatusFilter")?.value || "";

  return speakingTasks.filter(task => {
    const matchesSearch =
      task.title.toLowerCase().includes(search) ||
      task.category.toLowerCase().includes(search) ||
      task.description.toLowerCase().includes(search);

    return matchesSearch &&
      (!level || task.level === level) &&
      (!type || task.type === type) &&
      (!status || task.status === status);
  });
}

function renderSpeakingTasks() {
  const tbody = $("speakingTableBody");
  if (!tbody) return;

  const filtered = getFilteredSpeakingTasks();

  if (!filtered.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="speaking-empty">
          Hozircha speaking topshiriqlari topilmadi.
        </td>
      </tr>
    `;
  } else {
    tbody.innerHTML = filtered.map(task => `
      <tr>
        <td>
          <strong>${escapeHTML(task.title)}</strong>
          <small>${escapeHTML(task.category || "No category")}</small>
        </td>

        <td>${escapeHTML(levelName(task.level))}</td>

        <td>${escapeHTML(typeName(task.type))}</td>

        <td>${Number(task.questionCount || 0)}</td>

        <td>
          <span class="speaking-access ${escapeHTML(task.access)}">
            ${task.access === "free" ? "Free" : "Subscription"}
          </span>
        </td>

        <td>
          <span class="speaking-status ${escapeHTML(task.status)}">
            ${escapeHTML(statusName(task.status))}
          </span>
        </td>

        <td>
          <button
            class="speaking-action"
            data-action="edit"
            data-id="${task.id}">
            Edit
          </button>

          <button
            class="speaking-action"
            data-action="questions"
            data-id="${task.id}">
            Questions
          </button>

          <button
            class="speaking-action delete-speaking"
            data-action="delete"
            data-id="${task.id}">
            Delete
          </button>
        </td>
      </tr>
    `).join("");
  }

  $("speakingTaskCount").textContent =
    `${filtered.length} ta topshiriq`;

  updateSpeakingStats();
}

/* =========================================
   LOAD TASKS
========================================= */

async function loadSpeakingTasks() {
  const refreshButton = $("refreshSpeaking");

  setButtonLoading(refreshButton, true, "Loading...");

  try {
    const data = await apiRequest("/admin/all");

    speakingTasks = Array.isArray(data.tasks)
      ? data.tasks.map(normalizeTask)
      : [];

    renderSpeakingTasks();
  } catch (error) {
    notify(error.message);
  } finally {
    setButtonLoading(refreshButton, false);
  }
}

/* =========================================
   SPEAKING TASK FORM
========================================= */

function openSpeakingForm(task = null) {
  $("speakingForm").reset();

  editingSpeakingId = task ? Number(task.id) : null;

  $("speakingFormTitle").textContent =
    task ? "Edit Speaking Task" : "Add Speaking Task";

  if (task) {
    $("speakingId").value = task.id;
    $("speakingTitle").value = task.title;
    $("speakingLevel").value = task.level;
    $("speakingType").value = task.type;
    $("speakingCategory").value = task.category;
    $("speakingPreparation").value = task.preparation;
    $("speakingDuration").value = task.duration;
    $("speakingAttempts").value = String(task.attempts);
    $("speakingDescription").value = task.description;
    $("speakingInstructions").value = task.instructions;
    $("speakingSample").value = task.sample;
    $("speakingAccess").value = task.access;
    $("speakingStatus").value = task.status;
  } else {
    $("speakingId").value = "";
    $("speakingLevel").value = "beginner";
    $("speakingType").value = "personal";
    $("speakingPreparation").value = 30;
    $("speakingDuration").value = 60;
    $("speakingAttempts").value = "3";
    $("speakingAccess").value = "free";
    $("speakingStatus").value = "draft";
  }

  $("speakingFormPanel").style.display = "block";

  $("speakingFormPanel").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function closeSpeakingForm() {
  $("speakingFormPanel").style.display = "none";
  $("speakingForm").reset();
  editingSpeakingId = null;
}

function collectSpeakingForm() {
  return {
    title: $("speakingTitle").value.trim(),
    level: $("speakingLevel").value,
    type: $("speakingType").value,
    category: $("speakingCategory").value.trim(),
    preparation: Number($("speakingPreparation").value),
    duration: Number($("speakingDuration").value),
    attempts: Number($("speakingAttempts").value),
    description: $("speakingDescription").value.trim(),
    instructions: $("speakingInstructions").value.trim(),
    sample: $("speakingSample").value.trim(),
    access: $("speakingAccess").value,
    status: $("speakingStatus").value
  };
}

function validateSpeakingForm(task) {
  if (!task.title) {
    return "Speaking topshirig‘i nomini kiriting.";
  }

  if (task.title.length > 180) {
    return "Sarlavha 180 belgidan oshmasligi kerak.";
  }

  if (
    !Number.isInteger(task.preparation) ||
    task.preparation < 0 ||
    task.preparation > 3600
  ) {
    return "Tayyorlanish vaqtini tekshiring.";
  }

  if (
    !Number.isInteger(task.duration) ||
    task.duration < 10 ||
    task.duration > 3600
  ) {
    return "Speaking vaqtini 10–3600 soniya oralig‘ida kiriting.";
  }

  if (![0, 1, 2, 3, 5].includes(task.attempts)) {
    return "Urinishlar sonini tekshiring.";
  }

  return null;
}

async function handleSpeakingSubmit(event) {
  event.preventDefault();

  const task = collectSpeakingForm();
  const validationError = validateSpeakingForm(task);

  if (validationError) {
    notify(validationError);
    return;
  }

  const submitButton = $("speakingForm").querySelector(
    'button[type="submit"]'
  );

  setButtonLoading(submitButton, true);

  try {
    if (editingSpeakingId) {
      await apiRequest(`/${editingSpeakingId}`, {
        method: "PATCH",
        body: JSON.stringify(task)
      });

      notify("Speaking topshirig‘i yangilandi.");
    } else {
      await apiRequest("", {
        method: "POST",
        body: JSON.stringify(task)
      });

      notify("Yangi speaking topshirig‘i qo‘shildi.");
    }

    closeSpeakingForm();
    await loadSpeakingTasks();
  } catch (error) {
    notify(error.message);
  } finally {
    setButtonLoading(submitButton, false);
  }
}

/* =========================================
   QUESTIONS
========================================= */

function getActiveSpeakingTask() {
  return speakingTasks.find(
    task => Number(task.id) === Number(activeSpeakingId)
  );
}

async function openSpeakingQuestions(task) {
  activeSpeakingId = Number(task.id);
  editingSpeakingQuestionId = null;

  $("speakingQuestionsTitle").textContent =
    task.title + " — Questions";

  $("speakingQuestionForm").reset();
  $("speakingQuestionId").value = "";

  $("speakingQuestionsPanel").style.display = "block";

  $("speakingQuestionsPanel").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  await loadSpeakingQuestions();
}

function closeSpeakingQuestions() {
  $("speakingQuestionsPanel").style.display = "none";
  $("speakingQuestionForm").reset();
  $("speakingQuestionId").value = "";

  activeSpeakingId = null;
  editingSpeakingQuestionId = null;
  activeQuestions = [];
}

async function loadSpeakingQuestions() {
  if (!activeSpeakingId) return;

  try {
    const data = await apiRequest(`/admin/${activeSpeakingId}`);

    activeQuestions = Array.isArray(data.questions)
      ? data.questions.map(normalizeQuestion)
      : [];

    renderSpeakingQuestions();
  } catch (error) {
    notify(error.message);
  }
}

function renderSpeakingQuestions() {
  const list = $("speakingQuestionsList");
  if (!list) return;

  $("speakingQuestionCount").textContent = activeQuestions.length;

  if (!activeQuestions.length) {
    list.innerHTML = `
      <p class="speaking-empty">
        Hozircha savollar qo‘shilmagan.
      </p>
    `;
    return;
  }

  list.innerHTML = activeQuestions.map((question, index) => `
    <div class="speaking-question-item">
      <div class="speaking-question-content">
        <strong>${index + 1}. ${escapeHTML(question.text)}</strong>

        ${
          question.hint
            ? `<p>${escapeHTML(question.hint)}</p>`
            : ""
        }

        ${
          question.sample
            ? `<small>Sample: ${escapeHTML(question.sample)}</small>`
            : ""
        }

        <small>
          Answer time: ${Number(question.time)} seconds
        </small>
      </div>

      <div class="speaking-question-actions">
        <button
          type="button"
          class="speaking-action"
          data-question-action="edit"
          data-id="${question.id}">
          Edit
        </button>

        <button
          type="button"
          class="speaking-action delete-speaking"
          data-question-action="delete"
          data-id="${question.id}">
          Delete
        </button>
      </div>
    </div>
  `).join("");
}

function collectQuestionForm() {
  return {
    text: $("speakingQuestionText").value.trim(),
    hint: $("speakingQuestionHint").value.trim(),
    sample: $("speakingQuestionSample").value.trim(),
    time: Number($("speakingQuestionTime").value)
  };
}

async function handleSpeakingQuestionSubmit(event) {
  event.preventDefault();

  if (!activeSpeakingId) {
    notify("Avval speaking topshirig‘ini tanlang.");
    return;
  }

  const question = collectQuestionForm();

  if (!question.text) {
    notify("Speaking savolini kiriting.");
    return;
  }

  if (
    !Number.isInteger(question.time) ||
    question.time < 10 ||
    question.time > 3600
  ) {
    notify("Javob vaqtini 10–3600 soniya oralig‘ida kiriting.");
    return;
  }

  const submitButton = $("speakingQuestionForm").querySelector(
    'button[type="submit"]'
  );

  setButtonLoading(submitButton, true);

  try {
    if (editingSpeakingQuestionId) {
      await apiRequest(
        `/${activeSpeakingId}/questions/${editingSpeakingQuestionId}`,
        {
          method: "PATCH",
          body: JSON.stringify(question)
        }
      );

      notify("Speaking savoli yangilandi.");
    } else {
      await apiRequest(`/${activeSpeakingId}/questions`, {
        method: "POST",
        body: JSON.stringify(question)
      });

      notify("Speaking savoli qo‘shildi.");
    }

    $("speakingQuestionForm").reset();
    $("speakingQuestionId").value = "";
    $("speakingQuestionTime").value = 60;
    editingSpeakingQuestionId = null;

    await loadSpeakingQuestions();
    await loadSpeakingTasks();
  } catch (error) {
    notify(error.message);
  } finally {
    setButtonLoading(submitButton, false);
  }
}

function editSpeakingQuestion(id) {
  const question = activeQuestions.find(
    item => Number(item.id) === Number(id)
  );

  if (!question) return;

  editingSpeakingQuestionId = Number(question.id);

  $("speakingQuestionId").value = question.id;
  $("speakingQuestionText").value = question.text;
  $("speakingQuestionHint").value = question.hint;
  $("speakingQuestionSample").value = question.sample;
  $("speakingQuestionTime").value = question.time;

  $("speakingQuestionForm").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

async function deleteSpeakingQuestion(id) {
  const question = activeQuestions.find(
    item => Number(item.id) === Number(id)
  );

  if (!question || !activeSpeakingId) return;

  if (!confirm("Ushbu speaking savolini o‘chirmoqchimisiz?")) {
    return;
  }

  try {
    await apiRequest(
      `/${activeSpeakingId}/questions/${Number(id)}`,
      { method: "DELETE" }
    );

    if (Number(editingSpeakingQuestionId) === Number(id)) {
      $("speakingQuestionForm").reset();
      $("speakingQuestionId").value = "";
      editingSpeakingQuestionId = null;
    }

    notify("Speaking savoli o‘chirildi.");

    await loadSpeakingQuestions();
    await loadSpeakingTasks();
  } catch (error) {
    notify(error.message);
  }
}

/* =========================================
   DELETE TASK
========================================= */

async function deleteSpeakingTask(id) {
  const task = speakingTasks.find(
    item => Number(item.id) === Number(id)
  );

  if (!task) return;

  if (!confirm(`"${task.title}" topshirig‘ini o‘chirmoqchimisiz?`)) {
    return;
  }

  try {
    await apiRequest(`/${Number(id)}`, {
      method: "DELETE"
    });

    if (Number(activeSpeakingId) === Number(id)) {
      closeSpeakingQuestions();
    }

    notify("Speaking topshirig‘i o‘chirildi.");

    await loadSpeakingTasks();
  } catch (error) {
    notify(error.message);
  }
}

/* =========================================
   EVENTS
========================================= */

function bindSpeakingEvents() {
  $("speakingForm")?.addEventListener(
    "submit",
    handleSpeakingSubmit
  );

  $("speakingQuestionForm")?.addEventListener(
    "submit",
    handleSpeakingQuestionSubmit
  );

  $("addSpeakingBtn")?.addEventListener("click", () => {
    openSpeakingForm();
  });

  $("closeSpeakingForm")?.addEventListener(
    "click",
    closeSpeakingForm
  );

  $("cancelSpeakingForm")?.addEventListener(
    "click",
    closeSpeakingForm
  );

  $("closeSpeakingQuestions")?.addEventListener(
    "click",
    closeSpeakingQuestions
  );

  $("cancelSpeakingQuestion")?.addEventListener("click", () => {
    $("speakingQuestionForm").reset();
    $("speakingQuestionId").value = "";
    $("speakingQuestionTime").value = 60;
    editingSpeakingQuestionId = null;
  });

  $("speakingSearch")?.addEventListener(
    "input",
    renderSpeakingTasks
  );

  $("speakingLevelFilter")?.addEventListener(
    "change",
    renderSpeakingTasks
  );

  $("speakingTypeFilter")?.addEventListener(
    "change",
    renderSpeakingTasks
  );

  $("speakingStatusFilter")?.addEventListener(
    "change",
    renderSpeakingTasks
  );

  $("refreshSpeaking")?.addEventListener(
    "click",
    loadSpeakingTasks
  );

  $("speakingTableBody")?.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const id = Number(button.dataset.id);
    const action = button.dataset.action;

    const task = speakingTasks.find(
      item => Number(item.id) === id
    );

    if (!task) return;

    if (action === "edit") {
      openSpeakingForm(task);
    }

    if (action === "questions") {
      openSpeakingQuestions(task);
    }

    if (action === "delete") {
      deleteSpeakingTask(id);
    }
  });

  $("speakingQuestionsList")?.addEventListener("click", event => {
    const button = event.target.closest(
      "button[data-question-action]"
    );

    if (!button) return;

    const id = Number(button.dataset.id);
    const action = button.dataset.questionAction;

    if (action === "edit") {
      editSpeakingQuestion(id);
    }

    if (action === "delete") {
      deleteSpeakingQuestion(id);
    }
  });
}

/* =========================================
   INITIALIZE
========================================= */

document.addEventListener("DOMContentLoaded", () => {
  bindSpeakingEvents();
  loadSpeakingTasks();
});
