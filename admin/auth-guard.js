"use strict";

import {
    getAdminSession,
    clearAdminSession
} from "./login/firebase.js";

const LOGIN_URL = "/admin/login/index.html";
const ADMIN_API = "/api/admin/me";

document.documentElement.style.visibility = "hidden";

let checking = false;

function redirectToLogin() {
    clearAdminSession();
    window.location.replace(LOGIN_URL);
}

function showError(message) {
    document.documentElement.style.visibility = "visible";

    const overlay = document.createElement("div");

    overlay.style.cssText = [
        "position:fixed",
        "inset:0",
        "z-index:999999",
        "display:flex",
        "align-items:center",
        "justify-content:center",
        "padding:24px",
        "background:#f5f3ff",
        "font-family:Arial,sans-serif"
    ].join(";");

    const panel = document.createElement("div");

    panel.style.cssText = [
        "max-width:420px",
        "width:100%",
        "padding:28px",
        "border-radius:16px",
        "background:white",
        "text-align:center",
        "box-shadow:0 8px 30px rgba(0,0,0,.08)"
    ].join(";");

    const title = document.createElement("h2");
    title.textContent = "Admin tekshiruvi";

    const description = document.createElement("p");
    description.textContent = message;

    const button = document.createElement("button");
    button.textContent = "Qayta urinish";

    button.style.cssText = [
        "padding:12px 22px",
        "border:0",
        "border-radius:8px",
        "background:#7047eb",
        "color:white",
        "font-weight:bold",
        "cursor:pointer"
    ].join(";");

    button.addEventListener("click", () => {
        window.location.reload();
    });

    panel.append(title, description, button);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
}

async function checkAdminAccess() {
    if (checking) return;

    checking = true;

    const session = getAdminSession();

    if (!session || !session.token) {
        redirectToLogin();
        return;
    }

    try {
        const response = await fetch(ADMIN_API, {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${session.token}`,
                "Accept": "application/json"
            },
            credentials: "same-origin",
            cache: "no-store"
        });

        const data = await response.json().catch(() => null);

        if (response.status === 401 || response.status === 403) {
            redirectToLogin();
            return;
        }

        if (!response.ok) {
            throw new Error("Server admin huquqini tekshira olmadi.");
        }

        if (
            !data ||
            data.success !== true ||
            !data.user ||
            data.user.role !== "admin" ||
            data.user.is_active !== true
        ) {
            redirectToLogin();
            return;
        }

        localStorage.setItem(
            "englishUpAdmin",
            JSON.stringify(data.user)
        );

        document.documentElement.style.visibility = "visible";

    } catch (error) {
        console.error("Admin authentication error:", error);

        showError(
            "Server bilan aloqa yo‘q. Admin sahifasi tekshiruv tugamaguncha yopiq qoladi."
        );
    }
}

checkAdminAccess();
