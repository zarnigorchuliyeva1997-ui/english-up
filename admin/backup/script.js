
/* ==========================================
   ENGLISH UP — ADMIN BACKUP
   Timeweb + PostgreSQL + S3
   ========================================== */

"use strict";

(() => {
  const $ = (id) => document.getElementById(id);

  const elements = {
    lastBackup: $("lastBackup"),
    backupCount: $("backupCount"),
    backupStatus: $("backupStatus"),
    connectionStatus: $("backupConnectionStatus"),
    history: $("backupHistory"),
    createButton: $("createBackup"),
    restoreButton: $("restoreBackup"),
    refreshButton: $("refreshBackups")
  };

  let loading = false;
  let backups = [];

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function showMessage(message) {
    if (typeof window.showToast === "function") {
      window.showToast(message);
    } else {
      alert(message);
    }
  }

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "—";
    }

    return date.toLocaleString("uz-UZ");
  }

  function formatSize(bytes) {
    const size = Number(bytes);

    if (!Number.isFinite(size) || size < 0) {
      return "—";
    }

    if (size < 1024) {
      return `${size} B`;
    }

    if (size < 1024 * 1024) {
      return `${(size / 1024).toFixed(2)} KB`;
    }

    if (size < 1024 * 1024 * 1024) {
      return `${(size / (1024 * 1024)).toFixed(2)} MB`;
    }

    return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function renderSummary() {
    if (elements.backupCount) {
      elements.backupCount.textContent = backups.length;
    }

    if (elements.lastBackup) {
      elements.lastBackup.textContent = backups.length
        ? formatDate(backups[0].created_at)
        : "Hozircha yo‘q";
    }

    if (elements.backupStatus) {
      elements.backupStatus.textContent = "Ulangan";
    }

    if (elements.connectionStatus) {
      elements.connectionStatus.textContent =
        "Timeweb backup API bilan aloqa mavjud.";
    }
  }

  function renderHistory() {
    if (!elements.history) return;

    if (!backups.length) {
      elements.history.innerHTML = `
        <tr>
          <td colspan="6" class="empty-state">
            Hozircha backup nusxalari mavjud emas.
          </td>
        </tr>
      `;
      return;
    }

    elements.history.innerHTML = backups.map((backup) => {
      const status = String(backup.status || "unknown");

      return `
        <tr>
          <td>${escapeHTML(backup.id)}</td>

          <td>${escapeHTML(backup.file_name)}</td>

          <td>${escapeHTML(formatDate(backup.created_at))}</td>

          <td>${escapeHTML(formatSize(backup.file_size))}</td>

          <td>${escapeHTML(status)}</td>

          <td>
            <button
              type="button"
              class="delete-backup"
              data-backup-id="${escapeHTML(backup.id)}"
            >
              O‘chirish
            </button>
          </td>
        </tr>
      `;
    }).join("");
  }

  async function loadBackups() {
    if (loading) return;

    loading = true;

    if (elements.refreshButton) {
      elements.refreshButton.disabled = true;
      elements.refreshButton.textContent = "Yuklanmoqda...";
    }

    if (elements.history) {
      elements.history.innerHTML = `
        <tr>
          <td colspan="6">Backup ro‘yxati yuklanmoqda...</td>
        </tr>
      `;
    }

    try {
      if (!window.AdminAPI) {
        throw new Error("Admin API tizimi topilmadi.");
      }

      const response = await window.AdminAPI.get("/backup");

      if (
        !response ||
        response.success !== true ||
        !Array.isArray(response.backups)
      ) {
        throw new Error("Backup API noto‘g‘ri javob qaytardi.");
      }

      backups = response.backups;

      renderSummary();
      renderHistory();

      if (elements.createButton) {
        elements.createButton.disabled = false;
      }

    } catch (error) {
      console.error("Backup loading error:", error);

      if (elements.backupStatus) {
        elements.backupStatus.textContent = "Xatolik";
      }

      if (elements.connectionStatus) {
        elements.connectionStatus.textContent =
          "Backup serveriga ulanishda xatolik yuz berdi.";
      }

      if (elements.history) {
        elements.history.innerHTML = `
          <tr>
            <td colspan="6" class="empty-state">
              Backup ro‘yxatini yuklab bo‘lmadi.
            </td>
          </tr>
        `;
      }

      if (elements.createButton) {
        elements.createButton.disabled = true;
      }

      showMessage(error.message);

    } finally {
      loading = false;

      if (elements.refreshButton) {
        elements.refreshButton.disabled = false;
        elements.refreshButton.textContent = "Yangilash";
      }
    }
  }

  async function createBackup() {
    if (loading) return;

    const confirmed = confirm(
      "Yangi PostgreSQL backup nusxasini yaratmoqchimisiz?"
    );

    if (!confirmed) return;

    loading = true;

    elements.createButton.disabled = true;
    elements.createButton.textContent = "Yaratilmoqda...";

    try {
      const response = await window.AdminAPI.post(
        "/backup/create",
        {}
      );

      if (!response || response.success !== true) {
        throw new Error(
          response?.message || "Backup yaratilmadi."
        );
      }

      showMessage("Backup muvaffaqiyatli yaratildi.");

      await loadBackups();

    } catch (error) {
      console.error("Backup creation error:", error);

      showMessage(
        error.message || "Backup yaratishda xatolik yuz berdi."
      );

    } finally {
      loading = false;

      elements.createButton.disabled = false;
      elements.createButton.textContent = "Backup yaratish";
    }
  }

  async function deleteBackup(backupId) {
    if (loading) return;

    const backup = backups.find(
      (item) => String(item.id) === String(backupId)
    );

    if (!backup) {
      showMessage("Backup topilmadi.");
      return;
    }

    const confirmed = confirm(
      `"${backup.file_name}" backup nusxasini o‘chirmoqchimisiz? Bu amalni qaytarib bo‘lmaydi.`
    );

    if (!confirmed) return;

    loading = true;

    try {
      const response = await window.AdminAPI.delete(
        `/backup/${encodeURIComponent(backupId)}`
      );

      if (!response || response.success !== true) {
        throw new Error(
          response?.message || "Backup o‘chirilmadi."
        );
      }

      showMessage("Backup muvaffaqiyatli o‘chirildi.");

      await loadBackups();

    } catch (error) {
      console.error("Backup deletion error:", error);

      showMessage(
        error.message || "Backupni o‘chirishda xatolik yuz berdi."
      );

    } finally {
      loading = false;
    }
  }

  elements.createButton?.addEventListener(
    "click",
    createBackup
  );

  elements.refreshButton?.addEventListener(
    "click",
    loadBackups
  );

  elements.history?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-backup-id]");

    if (!button) return;

    deleteBackup(button.dataset.backupId);
  });

  // Restore API backendda mavjud emas.
  if (elements.restoreButton) {
    elements.restoreButton.disabled = true;
    elements.restoreButton.title =
      "Backendda restore API mavjud emas.";
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      loadBackups,
      { once: true }
    );
  } else {
    loadBackups();
  }

  window.refreshAdminBackups = loadBackups;
})();
