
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
  let processing = false;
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

  function notify(message) {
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

  function formatSize(value) {
    const bytes = Number(value);

    if (!Number.isFinite(bytes) || bytes < 0) {
      return "—";
    }

    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(2)} KB`;
    }

    if (bytes < 1024 * 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function renderSummary() {
    if (elements.backupCount) {
      elements.backupCount.textContent = String(backups.length);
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
        "Backup API bilan aloqa mavjud.";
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

    elements.history.innerHTML = backups.map((backup) => `
      <tr>
        <td>${escapeHTML(backup.id)}</td>

        <td>${escapeHTML(backup.file_name)}</td>

        <td>${escapeHTML(formatDate(backup.created_at))}</td>

        <td>${escapeHTML(formatSize(backup.file_size))}</td>

        <td>${escapeHTML(backup.status || "unknown")}</td>

        <td>
          <button
            type="button"
            class="delete-backup"
            data-backup-id="${escapeHTML(backup.id)}"
            ${processing ? "disabled" : ""}
          >
            O‘chirish
          </button>
        </td>
      </tr>
    `).join("");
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
          "Backup serveriga ulanishda xatolik.";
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

      notify(error.message || "Backup ma’lumotlarini olishda xatolik.");

    } finally {
      loading = false;

      if (elements.refreshButton) {
        elements.refreshButton.disabled = false;
        elements.refreshButton.textContent = "Yangilash";
      }
    }
  }

  async function createBackup() {
    if (processing || loading) return;

    const confirmed = confirm(
      "Yangi PostgreSQL backup nusxasini yaratmoqchimisiz?"
    );

    if (!confirmed) return;

    processing = true;

    if (elements.createButton) {
      elements.createButton.disabled = true;
      elements.createButton.textContent = "Yaratilmoqda...";
    }

    if (elements.refreshButton) {
      elements.refreshButton.disabled = true;
    }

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

      notify("Backup muvaffaqiyatli yaratildi.");

    } catch (error) {
      console.error("Backup creation error:", error);

      notify(
        error.message || "Backup yaratishda xatolik yuz berdi."
      );

    } finally {
      processing = false;

      if (elements.createButton) {
        elements.createButton.disabled = false;
        elements.createButton.textContent = "Backup yaratish";
      }

      if (elements.refreshButton) {
        elements.refreshButton.disabled = false;
      }

      await loadBackups();
    }
  }

  async function deleteBackup(backupId) {
    if (processing || loading) return;

    const backup = backups.find(
      (item) => String(item.id) === String(backupId)
    );

    if (!backup) {
      notify("Backup topilmadi.");
      return;
    }

    const confirmed = confirm(
      `"${backup.file_name}" backup nusxasini o‘chirmoqchimisiz? Bu amalni qaytarib bo‘lmaydi.`
    );

    if (!confirmed) return;

    processing = true;

    if (elements.createButton) {
      elements.createButton.disabled = true;
    }

    if (elements.refreshButton) {
      elements.refreshButton.disabled = true;
    }

    try {
      const response = await window.AdminAPI.delete(
        `/backup/${encodeURIComponent(backupId)}`
      );

      if (!response || response.success !== true) {
        throw new Error(
          response?.message || "Backup o‘chirilmadi."
        );
      }

      notify("Backup muvaffaqiyatli o‘chirildi.");

    } catch (error) {
      console.error("Backup deletion error:", error);

      notify(
        error.message || "Backupni o‘chirishda xatolik yuz berdi."
      );

    } finally {
      processing = false;

      if (elements.createButton) {
        elements.createButton.disabled = false;
      }

      if (elements.refreshButton) {
        elements.refreshButton.disabled = false;
      }

      await loadBackups();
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

  // Backendda restore endpoint mavjud emas.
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
