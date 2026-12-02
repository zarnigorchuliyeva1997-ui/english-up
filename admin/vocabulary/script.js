
"use strict";

(() => {
    const $ = id => document.getElementById(id);

    const API_URL = "/api/vocabulary";
    const TOKEN_KEY = "englishUpToken";

    const levelNames = {
        beginner: "Beginner",
        elementary: "Elementary",
        "pre-intermediate": "Pre-Intermediate",
        intermediate: "Intermediate",
        "upper-intermediate": "Upper-Intermediate",
        ielts: "IELTS"
    };

    let words = [];
    let editingWordId = null;
    let loading = false;
    let saving = false;

    // =====================================
    // AUTHENTICATION
    // =====================================

    function getToken() {
        return localStorage.getItem(TOKEN_KEY);
    }

    function redirectToLogin() {
        localStorage.removeItem("englishUpToken");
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

    function showToast(message, type = "success") {
        const toast = $("toastMessage");

        if (!toast) {
            console.log(message);
            return;
        }

        toast.textContent = message;
        toast.classList.add("show");

        toast.dataset.type = type;

        clearTimeout(showToast.timer);

        showToast.timer = setTimeout(() => {
            toast.classList.remove("show");
        }, 3000);
    }

    function normalizeWord(item) {
        return {
            id: String(item.id),
            english: item.word || "",
            uzbek: item.translation || "",
            pronunciation: item.pronunciation || "",
            level: item.level || "",
            day: Number(item.day_number),
            example: item.example || "",
            createdAt: item.created_at || null
        };
    }

    function getLevelName(level) {
        return levelNames[level] || level || "—";
    }

    async function apiRequest(path = "", options = {}) {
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
                data?.message || "Vocabulary server request failed."
            );
        }

        return data;
    }

    // =====================================
    // STATISTICS
    // =====================================

    function updateStatistics() {
        const total = words.length;

        const beginner = words.filter(
            word => word.level === "beginner"
        ).length;

        const other = total - beginner;

        const levels = new Set(
            words.map(word => word.level).filter(Boolean)
        ).size;

        $("totalWords").textContent = total;
        $("beginnerWords").textContent = beginner;
        $("otherWords").textContent = other;
        $("wordCategories").textContent = levels;
    }

    // =====================================
    // FILTERS
    // =====================================

    function getFilteredWords() {
        const search = $("wordSearch").value
            .trim()
            .toLowerCase();

        const level = $("wordLevelFilter").value;

        return words.filter(word => {
            const searchable = [
                word.english,
                word.uzbek,
                word.pronunciation,
                word.example
            ].join(" ").toLowerCase();

            const matchesSearch =
                !search || searchable.includes(search);

            const matchesLevel =
                level === "all" || word.level === level;

            return matchesSearch && matchesLevel;
        });
    }

    // =====================================
    // RENDER TABLE
    // =====================================

    function renderWords() {
        const tbody = $("wordsTableBody");

        const filtered = getFilteredWords();

        $("wordCount").textContent =
            `${filtered.length} ta so'z`;

        if (!filtered.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="6" class="empty-state">
                        Hozircha so'zlar mavjud emas.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = filtered.map(word => `
            <tr>
                <td>
                    <strong class="word-english">
                        ${escapeHTML(word.english)}
                    </strong>
                </td>

                <td>
                    <span class="word-translation">
                        ${escapeHTML(word.uzbek)}
                    </span>
                </td>

                <td>
                    ${escapeHTML(word.pronunciation || "—")}
                </td>

                <td>
                    <span class="word-badge">
                        ${escapeHTML(getLevelName(word.level))}
                    </span>
                </td>

                <td>${escapeHTML(word.day || "—")}</td>

                <td>
                    <div class="word-actions">
                        <button
                            class="word-action"
                            data-action="edit"
                            data-id="${escapeHTML(word.id)}"
                            type="button"
                        >Tahrirlash</button>

                        <button
                            class="word-action delete"
                            data-action="delete"
                            data-id="${escapeHTML(word.id)}"
                            type="button"
                        >O'chirish</button>
                    </div>
                </td>
            </tr>
        `).join("");
    }

    function updatePage() {
        updateStatistics();
        renderWords();
    }

    // =====================================
    // LOAD WORDS
    // =====================================

    async function loadWords() {
        if (loading) return;

        loading = true;

        $("refreshWords").disabled = true;

        $("wordsTableBody").innerHTML = `
            <tr>
                <td colspan="6" class="empty-state">
                    Lug'at yuklanmoqda...
                </td>
            </tr>
        `;

        try {
            const data = await apiRequest("/admin/all");

            if (!Array.isArray(data.words)) {
                throw new Error("Server returned invalid vocabulary data.");
            }

            words = data.words.map(normalizeWord);

            updatePage();

        } catch (error) {
            console.error("Vocabulary loading error:", error);

            $("wordsTableBody").innerHTML = `
                <tr>
                    <td colspan="6" class="empty-state">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            showToast(error.message, "error");

        } finally {
            loading = false;
            $("refreshWords").disabled = false;
        }
    }

    // =====================================
    // FORM
    // =====================================

    function openWordForm(word = null) {
        const form = $("wordForm");
        const panel = $("wordFormPanel");

        form.reset();

        editingWordId = word ? word.id : null;

        $("wordId").value = word?.id || "";

        $("wordFormTitle").textContent = word
            ? "So'zni tahrirlash"
            : "Yangi so'z qo'shish";

        if (word) {
            $("wordEnglish").value = word.english;
            $("wordUzbek").value = word.uzbek;
            $("wordPronunciation").value = word.pronunciation;
            $("wordLevel").value = word.level;
            $("wordDay").value = word.day;
            $("wordExample").value = word.example;
        } else {
            $("wordLevel").value = "beginner";
            $("wordDay").value = 1;
        }

        panel.hidden = false;
        panel.classList.add("active");

        panel.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    function closeWordForm() {
        $("wordFormPanel").hidden = true;
        $("wordFormPanel").classList.remove("active");

        $("wordForm").reset();

        editingWordId = null;
        $("wordId").value = "";
    }

    // =====================================
    // SAVE WORD
    // =====================================

    async function handleWordSubmit(event) {
        event.preventDefault();

        if (saving) return;

        const english = $("wordEnglish").value.trim();
        const uzbek = $("wordUzbek").value.trim();
        const pronunciation = $("wordPronunciation").value.trim();
        const level = $("wordLevel").value;
        const day = Number($("wordDay").value);
        const example = $("wordExample").value.trim();

        if (!english || !uzbek || !level) {
            showToast("Majburiy maydonlarni to'ldiring.", "error");
            return;
        }

        if (
            english.length > 100 ||
            uzbek.length > 150 ||
            pronunciation.length > 100 ||
            example.length > 500
        ) {
            showToast("Maydonlardan biri ruxsat etilgan uzunlikdan oshdi.", "error");
            return;
        }

        if (
            !Object.prototype.hasOwnProperty.call(levelNames, level) ||
            !Number.isInteger(day) ||
            day < 1 ||
            day > 365
        ) {
            showToast("Level yoki Study Day qiymati noto'g'ri.", "error");
            return;
        }

        const wordData = {
            word: english,
            translation: uzbek,
            pronunciation,
            level,
            dayNumber: day,
            example
        };

        saving = true;

        const submitButton = $("wordForm").querySelector(
            'button[type="submit"]'
        );

        submitButton.disabled = true;

        try {
            if (editingWordId) {
                const id = Number(editingWordId);

                if (!Number.isSafeInteger(id) || id <= 0) {
                    throw new Error("Invalid vocabulary ID.");
                }

                await apiRequest(`/${id}`, {
                    method: "PUT",
                    body: JSON.stringify(wordData)
                });

                showToast("So'z muvaffaqiyatli yangilandi.");

            } else {
                await apiRequest("", {
                    method: "POST",
                    body: JSON.stringify(wordData)
                });

                showToast("Yangi so'z muvaffaqiyatli qo'shildi.");
            }

            closeWordForm();

            await loadWords();

        } catch (error) {
            console.error("Vocabulary saving error:", error);
            showToast(error.message, "error");

        } finally {
            saving = false;
            submitButton.disabled = false;
        }
    }

    // =====================================
    // EDIT / DELETE
    // =====================================

    function editWord(id) {
        const word = words.find(
            item => item.id === String(id)
        );

        if (!word) {
            showToast("So'z topilmadi.", "error");
            return;
        }

        openWordForm(word);
    }

    async function deleteWord(id) {
        const word = words.find(
            item => item.id === String(id)
        );

        if (!word) return;

        const confirmed = window.confirm(
            `"${word.english}" so'zini o'chirmoqchimisiz?`
        );

        if (!confirmed) return;

        try {
            await apiRequest(`/${Number(id)}`, {
                method: "DELETE"
            });

            await loadWords();

            showToast("So'z muvaffaqiyatli o'chirildi.");

        } catch (error) {
            console.error("Vocabulary deletion error:", error);
            showToast(error.message, "error");
        }
    }

    function handleTableClick(event) {
        const button = event.target.closest(
            "button[data-action]"
        );

        if (!button) return;

        const { action, id } = button.dataset;

        if (action === "edit") {
            editWord(id);
        }

        if (action === "delete") {
            deleteWord(id);
        }
    }

    // =====================================
    // INITIALIZATION
    // =====================================

    function initialize() {
        const requiredElements = [
            "totalWords",
            "beginnerWords",
            "otherWords",
            "wordCategories",
            "wordsTableBody",
            "wordCount",
            "wordSearch",
            "wordLevelFilter",
            "refreshWords",
            "addWordBtn",
            "wordForm",
            "wordFormPanel",
            "wordFormTitle",
            "wordId",
            "wordEnglish",
            "wordUzbek",
            "wordPronunciation",
            "wordLevel",
            "wordDay",
            "wordExample",
            "closeWordForm",
            "cancelWordForm",
            "toastMessage"
        ];

        const missing = requiredElements.filter(
            id => !$(id)
        );

        if (missing.length) {
            console.error(
                "Vocabulary HTML elements missing:",
                missing
            );
            return;
        }

        $("addWordBtn").addEventListener(
            "click",
            () => openWordForm()
        );

        $("refreshWords").addEventListener(
            "click",
            loadWords
        );

        $("wordSearch").addEventListener(
            "input",
            renderWords
        );

        $("wordLevelFilter").addEventListener(
            "change",
            renderWords
        );

        $("wordForm").addEventListener(
            "submit",
            handleWordSubmit
        );

        $("closeWordForm").addEventListener(
            "click",
            closeWordForm
        );

        $("cancelWordForm").addEventListener(
            "click",
            closeWordForm
        );

        $("wordsTableBody").addEventListener(
            "click",
            handleTableClick
        );

        // Category is not a column in the current
        // PostgreSQL vocabulary schema.
        $("wordCategoryFilter").value = "all";
        $("wordCategoryFilter").disabled = true;

        loadWords();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initialize
        );
    } else {
        initialize();
    }
})();
