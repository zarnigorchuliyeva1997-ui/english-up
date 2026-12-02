
"use strict";

/* =========================================
   ENGLISH UP — READING LIBRARY ADMIN
   Backend API integration
========================================= */

(() => {
  const API_URL = "/api/reading-library";
  const TOKEN_KEY = "englishUpToken";

  const $ = (id) => document.getElementById(id);

  let books = [];
  let editingBookId = null;
  let editingQuestionId = null;
  let activeBookId = null;
  let activeBook = null;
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
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function notify(message) {
    let toast = $("readingToast");

    if (!toast) {
      toast = document.createElement("div");
      toast.id = "readingToast";
      toast.style.cssText = `
        position:fixed;
        right:18px;
        bottom:18px;
        z-index:99999;
        background:#25213a;
        color:white;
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

  function formatType(type) {
    const names = {
      pdf: "PDF",
      ebook: "E-Book",
      audio: "Audio Book",
      complete: "Complete Book"
    };

    return names[type] || type || "—";
  }

  function formatStatus(status) {
    const names = {
      active: "Faol",
      draft: "Qoralama",
      archived: "Arxiv"
    };

    return names[status] || status || "—";
  }

  function formatLevel(level) {
    const names = {
      beginner: "Beginner",
      elementary: "Elementary",
      "pre-intermediate": "Pre-Intermediate",
      intermediate: "Intermediate",
      "upper-intermediate": "Upper-Intermediate",
      ielts: "IELTS"
    };

    return names[String(level || "").toLowerCase()] || level || "—";
  }

  function getErrorMessage(data, fallback) {
    return data && typeof data.message === "string"
      ? data.message
      : fallback;
  }

  // =========================================
  // API REQUEST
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

    if (
      options.body &&
      !(options.body instanceof FormData)
    ) {
      headers["Content-Type"] = "application/json";
    }

    let response;

    try {
      response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers
      });
    } catch (error) {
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
        getErrorMessage(data, "So‘rovni bajarishda xatolik yuz berdi.")
      );
    }

    return data;
  }

  // =========================================
  // STATISTICS
  // =========================================

  function updateStats() {
    $("totalBooks").textContent = books.length;

    $("activeBooks").textContent = books.filter(
      book => book.status === "active"
    ).length;

    $("pdfBooks").textContent = books.filter(
      book => book.type === "pdf"
    ).length;

    $("audioBooks").textContent = books.filter(
      book => book.type === "audio"
    ).length;
  }

  // =========================================
  // FILTERS
  // =========================================

  function getFilteredBooks() {
    const search = ($("bookSearch")?.value || "")
      .trim()
      .toLowerCase();

    const level = $("bookLevelFilter")?.value || "";
    const type = $("bookTypeFilter")?.value || "";
    const status = $("bookStatusFilter")?.value || "";

    return books.filter(book => {
      const title = String(book.title || "").toLowerCase();
      const author = String(book.author || "").toLowerCase();

      const matchesSearch =
        !search ||
        title.includes(search) ||
        author.includes(search);

      const matchesLevel =
        !level || book.level === level;

      const matchesType =
        !type || book.type === type;

      const matchesStatus =
        !status || book.status === status;

      return (
        matchesSearch &&
        matchesLevel &&
        matchesType &&
        matchesStatus
      );
    });
  }

  // =========================================
  // RENDER BOOKS
  // =========================================

  function renderBooks() {
    const tbody = $("booksTableBody");

    if (!tbody) return;

    const filtered = getFilteredBooks();

    if (!filtered.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="reading-empty">
            Hozircha kitob topilmadi.
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = filtered.map(book => `
        <tr>
          <td>
            <strong>${escapeHTML(book.title)}</strong>
            <small>
              ${escapeHTML(book.author || "Muallif ko‘rsatilmagan")}
            </small>
          </td>

          <td>${escapeHTML(formatLevel(book.level))}</td>

          <td>${escapeHTML(formatType(book.type))}</td>

          <td>
            <span class="book-access ${escapeHTML(book.access)}">
              ${book.access === "free" ? "Free" : "Subscription"}
            </span>
          </td>

          <td>
            <span class="book-status ${escapeHTML(book.status)}">
              ${escapeHTML(formatStatus(book.status))}
            </span>
          </td>

          <td>
            <button
              type="button"
              class="book-action"
              data-action="edit"
              data-id="${escapeHTML(book.id)}">
              Edit
            </button>

            <button
              type="button"
              class="book-action"
              data-action="tests"
              data-id="${escapeHTML(book.id)}">
              Tests
            </button>

            <button
              type="button"
              class="book-action delete-book"
              data-action="delete"
              data-id="${escapeHTML(book.id)}">
              Delete
            </button>
          </td>
        </tr>
      `).join("");
    }

    $("bookCount").textContent = filtered.length;
    updateStats();
  }

  // =========================================
  // LOAD BOOKS
  // =========================================

  async function loadBooks() {
    if (isLoading) return;

    isLoading = true;

    const refreshButton = $("refreshBooks");

    if (refreshButton) {
      refreshButton.disabled = true;
    }

    try {
      const data = await apiRequest("/admin/all");

      books = Array.isArray(data.books)
        ? data.books
        : [];

      renderBooks();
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
  // BOOK FORM
  // =========================================

  function openBookForm(book = null) {
    const form = $("bookForm");

    if (!form) return;

    form.reset();

    editingBookId = book ? String(book.id) : null;

    $("bookFormTitle").textContent = book
      ? "Kitobni tahrirlash"
      : "Yangi kitob qo‘shish";

    $("bookId").value = book?.id || "";
    $("bookTitle").value = book?.title || "";
    $("bookAuthor").value = book?.author || "";
    $("bookLevel").value = book?.level || "Beginner";
    $("bookCategory").value = book?.category || "Stories";
    $("bookType").value = book?.type || "pdf";
    $("bookPages").value = book?.pages ?? "";
    $("bookDescription").value = book?.description || "";
    $("bookContent").value = book?.content || "";
    $("bookAudioUrl").value = book?.audioUrl || "";
    $("bookAccess").value = book?.access || "free";
    $("bookStatus").value = book?.status || "draft";

    $("bookFormPanel").style.display = "block";

    $("bookFormPanel").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  function closeBookForm() {
    $("bookFormPanel").style.display = "none";
    $("bookForm")?.reset();

    editingBookId = null;

    if ($("bookId")) {
      $("bookId").value = "";
    }
  }

  function hasSelectedFiles() {
    return [
      "bookCover",
      "bookPdf",
      "bookAudio"
    ].some(id => {
      const input = $(id);
      return input?.files?.length > 0;
    });
  }

  async function handleBookSubmit(event) {
    event.preventDefault();

    const title = $("bookTitle").value.trim();

    if (!title) {
      notify("Kitob nomini kiriting.");
      return;
    }

    if (hasSelectedFiles()) {
      notify(
        "Fayl yuklash hali backend bilan ulanmagan. Hozircha fayl maydonlarini bo‘sh qoldiring."
      );
      return;
    }

    const bookData = {
      title,
      author: $("bookAuthor").value.trim(),
      level: $("bookLevel").value,
      category: $("bookCategory").value,
      type: $("bookType").value,
      pages: $("bookPages").value
        ? Number($("bookPages").value)
        : null,
      description: $("bookDescription").value.trim(),
      content: $("bookContent").value,
      audioUrl: $("bookAudioUrl").value.trim(),
      access: $("bookAccess").value,
      status: $("bookStatus").value
    };

    const submitButton = $("bookForm").querySelector(
      'button[type="submit"]'
    );

    if (submitButton) {
      submitButton.disabled = true;
    }

    try {
      if (editingBookId) {
        await apiRequest(`/${encodeURIComponent(editingBookId)}`, {
          method: "PATCH",
          body: JSON.stringify(bookData)
        });

        notify("Kitob muvaffaqiyatli yangilandi.");
      } else {
        await apiRequest("", {
          method: "POST",
          body: JSON.stringify(bookData)
        });

        notify("Yangi kitob muvaffaqiyatli qo‘shildi.");
      }

      closeBookForm();
      await loadBooks();
    } catch (error) {
      notify(error.message);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
      }
    }
  }

  // =========================================
  // DELETE BOOK
  // =========================================

  async function deleteBook(id) {
    const book = books.find(
      item => String(item.id) === String(id)
    );

    if (!book) return;

    if (!confirm(
      `"${book.title}" kitobini o‘chirmoqchimisiz?`
    )) {
      return;
    }

    try {
      await apiRequest(`/${encodeURIComponent(id)}`, {
        method: "DELETE"
      });

      if (String(activeBookId) === String(id)) {
        closeBookTests();
      }

      notify("Kitob o‘chirildi.");
      await loadBooks();
    } catch (error) {
      notify(error.message);
    }
  }

  // =========================================
  // BOOK QUESTIONS
  // =========================================

  async function openBookTests(book) {
    if (!book) return;

    activeBookId = String(book.id);
    activeBook = book;
    editingQuestionId = null;

    $("bookTestsTitle").textContent =
      `${book.title} — Tests`;

    $("bookTestsPanel").style.display = "block";

    $("bookTestForm")?.reset();
    $("bookQuestionId").value = "";

    try {
      const data = await apiRequest(
        `/${encodeURIComponent(activeBookId)}`
      );

      activeBook = data.book;

      renderBookQuestions();

      $("bookTestsPanel").scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    } catch (error) {
      notify(error.message);
    }
  }

  function closeBookTests() {
    $("bookTestsPanel").style.display = "none";

    $("bookTestForm")?.reset();

    activeBookId = null;
    activeBook = null;
    editingQuestionId = null;

    if ($("bookQuestionId")) {
      $("bookQuestionId").value = "";
    }
  }

  function renderBookQuestions() {
    const list = $("bookTestsList");

    if (!list || !activeBook) return;

    const questions = Array.isArray(activeBook.questions)
      ? activeBook.questions
      : [];

    $("bookTestCount").textContent = questions.length;

    if (!questions.length) {
      list.innerHTML = `
        <p class="reading-empty">
          Hozircha test savollari mavjud emas.
        </p>
      `;
      return;
    }

    list.innerHTML = questions.map((question, index) => `
      <div class="reading-question-item">
        <strong>
          ${index + 1}. ${escapeHTML(question.text)}
        </strong>

        <p>A) ${escapeHTML(question.options?.A || "")}</p>
        <p>B) ${escapeHTML(question.options?.B || "")}</p>
        <p>C) ${escapeHTML(question.options?.C || "")}</p>
        <p>D) ${escapeHTML(question.options?.D || "")}</p>

        <p class="correct-answer">
          To‘g‘ri javob:
          ${escapeHTML(question.correct)}
        </p>

        <p>
          Ball: ${escapeHTML(question.points ?? 1)}
        </p>

        ${
          question.explanation
            ? `<small>${escapeHTML(question.explanation)}</small>`
            : ""
        }

        <div>
          <button
            type="button"
            class="book-action"
            data-question-action="edit"
            data-id="${escapeHTML(question.id)}">
            Edit
          </button>

          <button
            type="button"
            class="book-action delete-book"
            data-question-action="delete"
            data-id="${escapeHTML(question.id)}">
            Delete
          </button>
        </div>
      </div>
    `).join("");
  }

  // =========================================
  // QUESTION FORM
  // =========================================

  function resetQuestionForm() {
    $("bookTestForm")?.reset();

    $("bookQuestionId").value = "";

    editingQuestionId = null;

    $("bookQuestionPoints").value = "1";
    $("bookCorrectAnswer").value = "A";
  }

  async function handleQuestionSubmit(event) {
    event.preventDefault();

    if (!activeBookId || !activeBook) {
      notify("Avval kitobni tanlang.");
      return;
    }

    const text = $("bookQuestionText").value.trim();

    const options = {
      A: $("bookOptionA").value.trim(),
      B: $("bookOptionB").value.trim(),
      C: $("bookOptionC").value.trim(),
      D: $("bookOptionD").value.trim()
    };

    const correct = $("bookCorrectAnswer").value;
    const points = Number($("bookQuestionPoints").value);
    const explanation = $("bookQuestionExplanation").value.trim();

    if (
      !text ||
      !options.A ||
      !options.B ||
      !options.C ||
      !options.D
    ) {
      notify("Savol va barcha 4 ta javob variantini kiriting.");
      return;
    }

    if (!Number.isFinite(points) || points <= 0) {
      notify("Savol uchun ball 0 dan katta bo‘lishi kerak.");
      return;
    }

    const questionData = {
      text,
      options,
      correct,
      points,
      explanation
    };

    const submitButton = $("bookTestForm").querySelector(
      'button[type="submit"]'
    );

    if (submitButton) {
      submitButton.disabled = true;
    }

    try {
      if (editingQuestionId) {
        await apiRequest(
          `/${encodeURIComponent(activeBookId)}/questions/${encodeURIComponent(editingQuestionId)}`,
          {
            method: "PUT",
            body: JSON.stringify(questionData)
          }
        );

        notify("Test savoli yangilandi.");
      } else {
        await apiRequest(
          `/${encodeURIComponent(activeBookId)}/questions`,
          {
            method: "POST",
            body: JSON.stringify(questionData)
          }
        );

        notify("Yangi test savoli qo‘shildi.");
      }

      resetQuestionForm();

      const data = await apiRequest(
        `/${encodeURIComponent(activeBookId)}`
      );

      activeBook = data.book;
      renderBookQuestions();
    } catch (error) {
      notify(error.message);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
      }
    }
  }

  function editBookQuestion(id) {
    const question = activeBook?.questions?.find(
      item => String(item.id) === String(id)
    );

    if (!question) return;

    editingQuestionId = String(question.id);

    $("bookQuestionId").value = question.id;
    $("bookQuestionText").value = question.text || "";

    $("bookOptionA").value = question.options?.A || "";
    $("bookOptionB").value = question.options?.B || "";
    $("bookOptionC").value = question.options?.C || "";
    $("bookOptionD").value = question.options?.D || "";

    $("bookCorrectAnswer").value = question.correct || "A";
    $("bookQuestionPoints").value = question.points ?? 1;
    $("bookQuestionExplanation").value =
      question.explanation || "";

    $("bookTestForm").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  async function deleteBookQuestion(id) {
    if (!activeBookId || !activeBook) return;

    if (!confirm("Ushbu test savolini o‘chirmoqchimisiz?")) {
      return;
    }

    try {
      await apiRequest(
        `/${encodeURIComponent(activeBookId)}/questions/${encodeURIComponent(id)}`,
        {
          method: "DELETE"
        }
      );

      const data = await apiRequest(
        `/${encodeURIComponent(activeBookId)}`
      );

      activeBook = data.book;

      renderBookQuestions();

      notify("Test savoli o‘chirildi.");
    } catch (error) {
      notify(error.message);
    }
  }

  // =========================================
  // EVENT LISTENERS
  // =========================================

  function bindEvents() {
    $("bookForm")?.addEventListener(
      "submit",
      handleBookSubmit
    );

    $("bookTestForm")?.addEventListener(
      "submit",
      handleQuestionSubmit
    );

    $("addBookBtn")?.addEventListener("click", () => {
      openBookForm();
    });

    $("closeBookForm")?.addEventListener(
      "click",
      closeBookForm
    );

    $("cancelBookForm")?.addEventListener(
      "click",
      closeBookForm
    );

    $("closeBookTests")?.addEventListener(
      "click",
      closeBookTests
    );

    $("cancelBookQuestion")?.addEventListener(
      "click",
      resetQuestionForm
    );

    $("bookSearch")?.addEventListener(
      "input",
      renderBooks
    );

    $("bookLevelFilter")?.addEventListener(
      "change",
      renderBooks
    );

    $("bookTypeFilter")?.addEventListener(
      "change",
      renderBooks
    );

    $("bookStatusFilter")?.addEventListener(
      "change",
      renderBooks
    );

    $("refreshBooks")?.addEventListener(
      "click",
      loadBooks
    );

    $("booksTableBody")?.addEventListener(
      "click",
      event => {
        const button = event.target.closest(
          "button[data-action]"
        );

        if (!button) return;

        const id = button.dataset.id;
        const action = button.dataset.action;

        const book = books.find(
          item => String(item.id) === String(id)
        );

        if (action === "edit" && book) {
          openBookForm(book);
        }

        if (action === "tests" && book) {
          openBookTests(book);
        }

        if (action === "delete") {
          deleteBook(id);
        }
      }
    );

    $("bookTestsList")?.addEventListener(
      "click",
      event => {
        const button = event.target.closest(
          "button[data-question-action]"
        );

        if (!button) return;

        const id = button.dataset.id;
        const action = button.dataset.questionAction;

        if (action === "edit") {
          editBookQuestion(id);
        }

        if (action === "delete") {
          deleteBookQuestion(id);
        }
      }
    );
  }

  // =========================================
  // INITIALIZE
  // =========================================

  document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    loadBooks();
  });
})();
