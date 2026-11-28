
"use strict";

(() => {
    const TOKEN_KEY = "englishUpToken";
    const ADMIN_KEY = "englishUpAdmin";
    const API_URL = "/api/admin/students";
    const PAGE_SIZE = 50;

    const elements = {
        search: document.getElementById("studentSearch"),
        filter: document.getElementById("studentFilter"),
        table: document.getElementById("studentsTableBody"),
        total: document.getElementById("studentsTotal"),
        active: document.getElementById("studentsActive"),
        expired: document.getElementById("studentsExpired"),
        refresh: document.getElementById("refreshStudents")
    };

    let students = [];
    let currentPage = 1;
    let totalPages = 1;
    let searchTimer = null;

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function redirectToLogin() {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(ADMIN_KEY);
        window.location.replace("/admin/login/index.html");
    }

    function formatDate(value) {
        if (!value) return "—";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "—";

        return new Intl.DateTimeFormat("uz-UZ", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).format(date);
    }

    function getStatus(student) {
        const subscription = student.subscription;

        if (!subscription || !subscription.endDate) {
            return "none";
        }

        const endDate = new Date(subscription.endDate);

        if (Number.isNaN(endDate.getTime())) {
            return "none";
        }

        return endDate >= new Date() &&
            subscription.status === "active"
            ? "active"
            : "expired";
    }

    function ensurePagination() {
        let pagination = document.getElementById(
            "studentsPagination"
        );

        if (!pagination) {
            pagination = document.createElement("div");
            pagination.id = "studentsPagination";
            pagination.className = "students-pagination";

            elements.table
                ?.closest(".students-table-wrap")
                ?.insertAdjacentElement("afterend", pagination);
        }

        return pagination;
    }

    function updateStatistics() {
        if (elements.active) {
            elements.active.textContent = String(
                students.filter(
                    student => getStatus(student) === "active"
                ).length
            );
        }

        if (elements.expired) {
            elements.expired.textContent = String(
                students.filter(
                    student => getStatus(student) === "expired"
                ).length
            );
        }
    }

    function renderStudents(list) {
        if (!elements.table) return;

        if (!list.length) {
            elements.table.innerHTML = `
                <tr>
                    <td colspan="6" class="students-empty">
                        Qidiruv bo‘yicha o‘quvchi topilmadi.
                    </td>
                </tr>
            `;
            return;
        }

        const labels = {
            active: "Faol",
            expired: "Muddati tugagan",
            none: "Obuna yo‘q"
        };

        const classes = {
            active: "status-active",
            expired: "status-expired",
            none: "status-none"
        };

        elements.table.innerHTML = list.map(student => {
            const status = getStatus(student);

            return `
                <tr>
                    <td>${escapeHTML(
                        student.name || "Ism kiritilmagan"
                    )}</td>

                    <td>${escapeHTML(
                        student.email || "—"
                    )}</td>

                    <td>${escapeHTML(
                        formatDate(student.createdAt)
                    )}</td>

                    <td>
                        <span class="student-status ${classes[status]}">
                            ${labels[status]}
                        </span>
                    </td>

                    <td>${escapeHTML(
                        formatDate(student.subscription?.endDate)
                    )}</td>

                    <td>—</td>
                </tr>
            `;
        }).join("");
    }

    function renderPagination() {
        const container = ensurePagination();

        if (!container) return;

        container.innerHTML = `
            <button
                type="button"
                id="studentsPrev"
                ${currentPage <= 1 ? "disabled" : ""}
            >
                Oldingi
            </button>

            <span>${currentPage} / ${totalPages}</span>

            <button
                type="button"
                id="studentsNext"
                ${currentPage >= totalPages ? "disabled" : ""}
            >
                Keyingi
            </button>
        `;

        container.querySelector("#studentsPrev")
            ?.addEventListener("click", () => {
                if (currentPage > 1) {
                    currentPage--;
                    loadStudents();
                }
            });

        container.querySelector("#studentsNext")
            ?.addEventListener("click", () => {
                if (currentPage < totalPages) {
                    currentPage++;
                    loadStudents();
                }
            });
    }

    function applyFilter() {
        const filter = elements.filter?.value || "all";

        const filtered = students.filter(student =>
            filter === "all" ||
            getStatus(student) === filter
        );

        renderStudents(filtered);
    }

    async function loadStudents() {
        if (!elements.table) return;

        const token = localStorage.getItem(TOKEN_KEY);

        if (!token) {
            redirectToLogin();
            return;
        }

        if (elements.refresh) {
            elements.refresh.disabled = true;
            elements.refresh.textContent = "Yuklanmoqda...";
        }

        elements.table.innerHTML = `
            <tr>
                <td colspan="6" class="students-empty">
                    Ma’lumotlar yuklanmoqda...
                </td>
            </tr>
        `;

        try {
            const params = new URLSearchParams({
                page: String(currentPage),
                limit: String(PAGE_SIZE)
            });

            const search = elements.search?.value?.trim();

            if (search) {
                params.set("search", search);
            }

            const response = await fetch(
                `${API_URL}?${params.toString()}`,
                {
                    method: "GET",
                    headers: {
                        "Accept": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    cache: "no-store"
                }
            );

            const data = await response.json().catch(() => null);

            if (
                response.status === 401 ||
                response.status === 403
            ) {
                redirectToLogin();
                return;
            }

            if (
                !response.ok ||
                !data ||
                data.success !== true
            ) {
                throw new Error(
                    data?.message ||
                    `Server xatosi: ${response.status}`
                );
            }

            students = Array.isArray(data.students)
                ? data.students
                : [];

            const pagination = data.pagination || {};

            totalPages = Math.max(
                1,
                Number(pagination.totalPages) || 1
            );

            currentPage = Math.min(
                currentPage,
                totalPages
            );

            if (elements.total) {
                const total = Number(pagination.total) || 0;

                elements.total.dataset.total = String(total);
                elements.total.textContent = String(total);
            }

            updateStatistics();
            applyFilter();
            renderPagination();

        } catch (error) {
            console.error("Students API error:", error);

            elements.table.innerHTML = `
                <tr>
                    <td colspan="6" class="students-empty">
                        O‘quvchilarni yuklab bo‘lmadi:
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

        } finally {
            if (elements.refresh) {
                elements.refresh.disabled = false;
                elements.refresh.textContent = "↻ Yangilash";
            }
        }
    }

    elements.search?.addEventListener("input", () => {
        window.clearTimeout(searchTimer);

        searchTimer = window.setTimeout(() => {
            currentPage = 1;
            loadStudents();
        }, 300);
    });

    elements.filter?.addEventListener(
        "change",
        applyFilter
    );

    elements.refresh?.addEventListener(
        "click",
        () => loadStudents()
    );

    loadStudents();
})();
