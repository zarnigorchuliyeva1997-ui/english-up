
"use strict";

(() => {
    const TOKEN_KEY = "englishUpToken";
    const ADMIN_KEY = "englishUpAdmin";
    const API_URL = "/api/admin/students";

    const SERVER_PAGE_SIZE = 100;
    const DISPLAY_PAGE_SIZE = 50;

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
    let filteredStudents = [];
    let currentPage = 1;
    let totalPages = 1;
    let searchTimer = null;
    let requestNumber = 0;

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

        if (Number.isNaN(date.getTime())) {
            return "—";
        }

        return new Intl.DateTimeFormat("uz-UZ", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).format(date);
    }

    function getStatus(student) {
        const subscription = student.subscription;

        if (
            !subscription ||
            !subscription.endDate
        ) {
            return "none";
        }

        const endDate = new Date(subscription.endDate);

        if (Number.isNaN(endDate.getTime())) {
            return "none";
        }

        return (
            endDate >= new Date() &&
            subscription.status === "active"
        )
            ? "active"
            : "expired";
    }

    function showTableMessage(message) {
        if (!elements.table) return;

        elements.table.innerHTML = `
            <tr>
                <td colspan="6" class="students-empty">
                    ${escapeHTML(message)}
                </td>
            </tr>
        `;
    }

    function ensurePagination() {
        let pagination = document.getElementById(
            "studentsPagination"
        );

        if (!pagination) {
            pagination = document.createElement("div");

            pagination.id = "studentsPagination";
            pagination.className = "students-pagination";

            const tableWrap = elements.table?.closest(
                ".students-table-wrap"
            );

            if (tableWrap) {
                tableWrap.insertAdjacentElement(
                    "afterend",
                    pagination
                );
            }
        }

        return pagination;
    }

    function updateStatistics() {
        if (elements.total) {
            elements.total.textContent = String(
                students.length
            );
        }

        const activeCount = students.filter(
            student => getStatus(student) === "active"
        ).length;

        const expiredCount = students.filter(
            student => getStatus(student) === "expired"
        ).length;

        if (elements.active) {
            elements.active.textContent = String(
                activeCount
            );
        }

        if (elements.expired) {
            elements.expired.textContent = String(
                expiredCount
            );
        }
    }

    function applyFilter() {
        const filter = elements.filter?.value || "all";

        filteredStudents = students.filter(student => {
            if (filter === "all") {
                return true;
            }

            return getStatus(student) === filter;
        });

        totalPages = Math.max(
            1,
            Math.ceil(
                filteredStudents.length / DISPLAY_PAGE_SIZE
            )
        );

        currentPage = Math.min(
            currentPage,
            totalPages
        );

        renderStudents();
        renderPagination();
    }

    function renderStudents() {
        if (!elements.table) return;

        if (!filteredStudents.length) {
            showTableMessage(
                "Tanlangan shart bo‘yicha o‘quvchi topilmadi."
            );
            return;
        }

        const startIndex =
            (currentPage - 1) * DISPLAY_PAGE_SIZE;

        const pageStudents = filteredStudents.slice(
            startIndex,
            startIndex + DISPLAY_PAGE_SIZE
        );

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

        elements.table.innerHTML = pageStudents.map(
            student => {
                const status = getStatus(student);

                return `
                    <tr>
                        <td>
                            ${escapeHTML(
                                student.name || "Ism kiritilmagan"
                            )}
                        </td>

                        <td>
                            ${escapeHTML(student.email || "—")}
                        </td>

                        <td>
                            ${escapeHTML(
                                formatDate(student.createdAt)
                            )}
                        </td>

                        <td>
                            <span class="student-status ${classes[status]}">
                                ${labels[status]}
                            </span>
                        </td>

                        <td>
                            ${escapeHTML(
                                formatDate(
                                    student.subscription?.endDate
                                )
                            )}
                        </td>

                        <td>—</td>
                    </tr>
                `;
            }
        ).join("");
    }

    function renderPagination() {
        const container = ensurePagination();

        if (!container) return;

        if (filteredStudents.length <= DISPLAY_PAGE_SIZE) {
            container.innerHTML = "";
            return;
        }

        container.innerHTML = `
            <button
                type="button"
                id="studentsPrev"
                ${currentPage <= 1 ? "disabled" : ""}
            >
                Oldingi
            </button>

            <span>
                ${currentPage} / ${totalPages}
            </span>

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
                    renderStudents();
                    renderPagination();
                }
            });

        container.querySelector("#studentsNext")
            ?.addEventListener("click", () => {
                if (currentPage < totalPages) {
                    currentPage++;
                    renderStudents();
                    renderPagination();
                }
            });
    }

    async function fetchStudentsPage(page, search, token) {
        const params = new URLSearchParams({
            page: String(page),
            limit: String(SERVER_PAGE_SIZE)
        });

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
                credentials: "same-origin",
                cache: "no-store"
            }
        );

        const data = await response.json().catch(() => null);

        if (
            response.status === 401 ||
            response.status === 403
        ) {
            redirectToLogin();
            throw new Error("Admin sessiyasi tugagan.");
        }

        if (!response.ok || !data || data.success !== true) {
            throw new Error(
                data?.message ||
                `Server xatosi: ${response.status}`
            );
        }

        if (!Array.isArray(data.students)) {
            throw new Error(
                "Server o‘quvchilar ro‘yxatini noto‘g‘ri yubordi."
            );
        }

        return data;
    }

    async function loadAllStudents(search, token, thisRequest) {
        const firstResponse = await fetchStudentsPage(
            1,
            search,
            token
        );

        if (thisRequest !== requestNumber) {
            return null;
        }

        const pagination = firstResponse.pagination || {};

        const totalPagesFromServer = Math.max(
            1,
            Number(pagination.totalPages) || 1
        );

        const allStudents = [
            ...firstResponse.students
        ];

        for (
            let page = 2;
            page <= totalPagesFromServer;
            page++
        ) {
            if (thisRequest !== requestNumber) {
                return null;
            }

            const response = await fetchStudentsPage(
                page,
                search,
                token
            );

            if (thisRequest !== requestNumber) {
                return null;
            }

            allStudents.push(...response.students);
        }

        return allStudents;
    }

    async function loadStudents() {
        if (!elements.table) return;

        const thisRequest = ++requestNumber;
        const token = localStorage.getItem(TOKEN_KEY);

        if (!token) {
            redirectToLogin();
            return;
        }

        const search = elements.search?.value?.trim() || "";

        if (elements.refresh) {
            elements.refresh.disabled = true;
            elements.refresh.textContent = "Yuklanmoqda...";
        }

        showTableMessage(
            "O‘quvchilar ma’lumotlari yuklanmoqda..."
        );

        try {
            const result = await loadAllStudents(
                search,
                token,
                thisRequest
            );

            if (
                thisRequest !== requestNumber ||
                result === null
            ) {
                return;
            }

            students = result;

            currentPage = 1;

            updateStatistics();
            applyFilter();

        } catch (error) {
            if (thisRequest !== requestNumber) {
                return;
            }

            console.error(
                "Students API error:",
                error
            );

            showTableMessage(
                `O‘quvchilarni yuklab bo‘lmadi: ${error.message}`
            );

        } finally {
            if (thisRequest === requestNumber) {
                if (elements.refresh) {
                    elements.refresh.disabled = false;
                    elements.refresh.textContent = "↻ Yangilash";
                }
            }
        }
    }

    elements.search?.addEventListener("input", () => {
        window.clearTimeout(searchTimer);

        searchTimer = window.setTimeout(() => {
            currentPage = 1;
            loadStudents();
        }, 350);
    });

    elements.filter?.addEventListener(
        "change",
        () => {
            currentPage = 1;
            applyFilter();
        }
    );

    elements.refresh?.addEventListener(
        "click",
        () => loadStudents()
    );

    loadStudents();
})();
