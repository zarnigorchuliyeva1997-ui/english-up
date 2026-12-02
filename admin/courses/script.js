
"use strict";

(() => {
  const $ = id => document.getElementById(id);

  const TOKEN_KEY = "englishUpToken";
  const API_URL = "/api/courses";

  const elements = {
    totalCourses: $("totalCourses"),
    publishedCourses: $("publishedCourses"),
    draftCourses: $("draftCourses"),
    totalLessons: $("totalLessons"),
    tableBody: $("coursesTableBody"),
    courseCount: $("courseCount"),
    search: $("courseSearch"),
    statusFilter: $("courseStatusFilter"),
    levelFilter: $("courseLevelFilter"),
    addButton: $("addCourseBtn"),
    refreshButton: $("refreshCourses"),
    formPanel: $("courseFormPanel"),
    form: $("courseForm"),
    formTitle: $("courseFormTitle"),
    closeForm: $("closeCourseForm"),
    cancelForm: $("cancelCourseForm"),
    toast: $("toastMessage")
  };

  let courses = [];
  let toastTimer = null;
  let loading = false;
  let saving = false;

  // =====================================
  // AUTHENTICATION
  // =====================================

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function redirectToLogin() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem("englishUpAdmin");

    window.location.replace("/admin/login/index.html");
  }

  // =====================================
  // HELPERS
  // =====================================

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function showToast(message) {
    if (!elements.toast) return;

    elements.toast.textContent = message;
    elements.toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      elements.toast.classList.remove("show");
    }, 3000);
  }

  function getCourseId(value) {
    const id = Number(value);

    return Number.isSafeInteger(id) && id > 0
      ? id
      : null;
  }

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "—";
    }

    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  function normalizeCourse(course) {
    return {
      id: String(course.id),
      name: course.title || "",
      level: course.level || "",
      subtitle: "",
      description: course.description || "",
      lessonCount: Number(course.lesson_count || 0),
      status: course.is_active ? "published" : "draft",
      createdAt: formatDate(course.created_at)
    };
  }

  async function apiRequest(path, options = {}) {
    const token = getToken();

    if (!token) {
      redirectToLogin();
      throw new Error("Admin session expired.");
    }

    const headers = {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers
    };

    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      credentials: "same-origin",
      cache: "no-store"
    });

    const data = await response.json().catch(() => null);

    if (response.status === 401 || response.status === 403) {
      redirectToLogin();
      throw new Error("Admin authorization failed.");
    }

    if (!response.ok || !data || data.success !== true) {
      throw new Error(
        data?.message || "Server request failed."
      );
    }

    return data;
  }

  // =====================================
  // STATISTICS
  // =====================================

  function updateStats() {
    const published = courses.filter(
      course => course.status === "published"
    ).length;

    const drafts = courses.filter(
      course => course.status === "draft"
    ).length;

    const lessons = courses.reduce(
      (sum, course) => sum + course.lessonCount,
      0
    );

    elements.totalCourses.textContent = courses.length;
    elements.publishedCourses.textContent = published;
    elements.draftCourses.textContent = drafts;
    elements.totalLessons.textContent = lessons;
  }

  // =====================================
  // FILTERS
  // =====================================

  function getFilteredCourses() {
    const search = elements.search.value
      .trim()
      .toLowerCase();

    const status = elements.statusFilter.value;
    const level = elements.levelFilter.value;

    return courses.filter(course => {
      const matchesSearch = [
        course.name,
        course.level,
        course.description
      ].some(value =>
        String(value).toLowerCase().includes(search)
      );

      const matchesStatus =
        status === "all" || course.status === status;

      const matchesLevel =
        level === "all" || course.level === level;

      return matchesSearch && matchesStatus && matchesLevel;
    });
  }

  // =====================================
  // RENDER
  // =====================================

  function renderCourses() {
    const filtered = getFilteredCourses();

    elements.courseCount.textContent =
      `${filtered.length} courses`;

    if (!filtered.length) {
      elements.tableBody.innerHTML = `
        <tr>
          <td colspan="6" class="empty-state">
            No courses available.
          </td>
        </tr>
      `;

      return;
    }

    elements.tableBody.innerHTML = filtered.map(course => `
      <tr>
        <td>
          <strong>${escapeHTML(course.name)}</strong>
          <br>
          <small>${escapeHTML(
            course.description || "No description"
          )}</small>
        </td>

        <td>${escapeHTML(course.level)}</td>

        <td>${course.lessonCount}</td>

        <td>
          <span class="course-status ${course.status}">
            ${course.status === "published"
              ? "Published"
              : "Draft"}
          </span>
        </td>

        <td>${escapeHTML(course.createdAt)}</td>

        <td>
          <button
            type="button"
            class="course-action edit-course"
            data-id="${escapeHTML(course.id)}"
          >Edit</button>

          <button
            type="button"
            class="course-action toggle-course"
            data-id="${escapeHTML(course.id)}"
          >${course.status === "published"
            ? "Unpublish"
            : "Publish"}</button>

          <button
            type="button"
            class="course-action delete-course"
            data-id="${escapeHTML(course.id)}"
          >Delete</button>
        </td>
      </tr>
    `).join("");
  }

  function updatePage() {
    updateStats();
    renderCourses();
  }

  // =====================================
  // LOAD COURSES
  // =====================================

  async function loadCourses() {
    if (loading) return;

    loading = true;

    elements.refreshButton.disabled = true;

    elements.tableBody.innerHTML = `
      <tr>
        <td colspan="6" class="empty-state">
          Loading courses...
        </td>
      </tr>
    `;

    try {
      const data = await apiRequest("/admin/all");

      if (!Array.isArray(data.courses)) {
        throw new Error("Invalid courses response.");
      }

      courses = data.courses.map(normalizeCourse);

      updatePage();

    } catch (error) {
      console.error("Courses loading error:", error);

      elements.tableBody.innerHTML = `
        <tr>
          <td colspan="6" class="empty-state">
            ${escapeHTML(error.message)}
          </td>
        </tr>
      `;

      showToast(error.message);

    } finally {
      loading = false;
      elements.refreshButton.disabled = false;
    }
  }

  // =====================================
  // FORM
  // =====================================

  function openForm(course = null) {
    elements.form.reset();

    $("courseId").value = "";

    const lessonInput = $("courseLessonCount");
    const subtitleInput = $("courseSubtitle");

    // Darslar soni lessons jadvalidan hisoblanadi.
    lessonInput.readOnly = true;
    lessonInput.title = "Automatically calculated from database";

    // Database schema does not contain a subtitle column.
    subtitleInput.disabled = true;
    subtitleInput.placeholder = "Subtitle is not stored separately";

    if (course) {
      elements.formTitle.textContent = "Edit Course";

      $("courseId").value = course.id;
      $("courseName").value = course.name;
      $("courseLevel").value = course.level;
      $("courseDescription").value = course.description;
      $("courseLessonCount").value = course.lessonCount;
      $("courseStatus").value = course.status;
    } else {
      elements.formTitle.textContent = "Add New Course";

      $("courseLessonCount").value = 0;
      $("courseStatus").value = "draft";
    }

    elements.formPanel.hidden = false;

    elements.formPanel.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  function closeForm() {
    elements.formPanel.hidden = true;
    elements.form.reset();
    $("courseId").value = "";
  }

  // =====================================
  // SAVE COURSE
  // =====================================

  async function saveCourse(event) {
    event.preventDefault();

    if (saving) return;

    const id = $("courseId").value;

    const title = $("courseName").value.trim();
    const level = $("courseLevel").value;
    const description = $("courseDescription").value.trim();
    const status = $("courseStatus").value;

    if (!title || !level) {
      showToast("Course name and level are required.");
      return;
    }

    if (title.length > 200 || description.length > 10000) {
      showToast("Course information exceeds allowed limits.");
      return;
    }

    if (!["published", "draft"].includes(status)) {
      showToast("Invalid course status.");
      return;
    }

    saving = true;

    const submitButton = elements.form.querySelector(
      'button[type="submit"]'
    );

    if (submitButton) {
      submitButton.disabled = true;
    }

    try {
      let course;

      if (id) {
        const courseId = getCourseId(id);

        if (!courseId) {
          throw new Error("Invalid course ID.");
        }

        const data = await apiRequest(`/${courseId}`, {
          method: "PATCH",
          body: JSON.stringify({
            title,
            level,
            description
          })
        });

        course = data.course;

      } else {
        const data = await apiRequest("", {
          method: "POST",
          body: JSON.stringify({
            title,
            level,
            description
          })
        });

        course = data.course;
      }

      if (!course || !course.id) {
        throw new Error("Server did not return the saved course.");
      }

      const savedId = getCourseId(course.id);

      if (!savedId) {
        throw new Error("Server returned an invalid course ID.");
      }

      const shouldPublish = status === "published";

      const currentlyPublished = Boolean(course.is_active);

      if (shouldPublish !== currentlyPublished) {
        await apiRequest(`/${savedId}/status`, {
          method: "PATCH",
          body: JSON.stringify({
            isActive: shouldPublish
          })
        });
      }

      closeForm();

      await loadCourses();

      showToast(
        id
          ? "Course updated successfully."
          : "Course created successfully."
      );

    } catch (error) {
      console.error("Course save error:", error);
      showToast(error.message);

    } finally {
      saving = false;

      if (submitButton) {
        submitButton.disabled = false;
      }
    }
  }

  // =====================================
  // EDIT / DELETE / PUBLISH
  // =====================================

  async function handleTableAction(event) {
    const button = event.target.closest("button[data-id]");

    if (!button) return;

    const courseId = getCourseId(button.dataset.id);

    if (!courseId) return;

    const course = courses.find(
      item => Number(item.id) === courseId
    );

    if (!course) return;

    if (button.classList.contains("edit-course")) {
      openForm(course);
      return;
    }

    if (button.classList.contains("toggle-course")) {
      const nextStatus =
        course.status !== "published";

      const confirmed = window.confirm(
        nextStatus
          ? `Publish "${course.name}"?`
          : `Unpublish "${course.name}"?`
      );

      if (!confirmed) return;

      button.disabled = true;

      try {
        await apiRequest(`/${courseId}/status`, {
          method: "PATCH",
          body: JSON.stringify({
            isActive: nextStatus
          })
        });

        await loadCourses();

        showToast(
          nextStatus
            ? "Course published successfully."
            : "Course unpublished successfully."
        );

      } catch (error) {
        showToast(error.message);

      } finally {
        button.disabled = false;
      }

      return;
    }

    if (button.classList.contains("delete-course")) {
      const confirmed = window.confirm(
        `Permanently delete "${course.name}"? Its lessons may also be deleted.`
      );

      if (!confirmed) return;

      button.disabled = true;

      try {
        await apiRequest(`/${courseId}`, {
          method: "DELETE"
        });

        await loadCourses();

        showToast("Course deleted successfully.");

      } catch (error) {
        showToast(error.message);

      } finally {
        button.disabled = false;
      }
    }
  }

  // =====================================
  // INITIALIZATION
  // =====================================

  function initialize() {
    const requiredElements = [
      elements.totalCourses,
      elements.publishedCourses,
      elements.draftCourses,
      elements.totalLessons,
      elements.tableBody,
      elements.courseCount,
      elements.search,
      elements.statusFilter,
      elements.levelFilter,
      elements.addButton,
      elements.refreshButton,
      elements.formPanel,
      elements.form,
      elements.formTitle,
      elements.closeForm,
      elements.cancelForm,
      elements.toast
    ];

    if (requiredElements.some(element => !element)) {
      console.error("Courses page HTML elements are missing.");
      return;
    }

    elements.addButton.addEventListener(
      "click",
      () => openForm()
    );

    elements.closeForm.addEventListener(
      "click",
      closeForm
    );

    elements.cancelForm.addEventListener(
      "click",
      closeForm
    );

    elements.form.addEventListener(
      "submit",
      saveCourse
    );

    elements.search.addEventListener(
      "input",
      renderCourses
    );

    elements.statusFilter.addEventListener(
      "change",
      renderCourses
    );

    elements.levelFilter.addEventListener(
      "change",
      renderCourses
    );

    elements.tableBody.addEventListener(
      "click",
      handleTableAction
    );

    elements.refreshButton.addEventListener(
      "click",
      loadCourses
    );

    loadCourses();
  }

  initialize();
})();
