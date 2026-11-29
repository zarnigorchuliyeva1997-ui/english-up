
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

function showConnectionError() {
    document.documentElement.style.visibility = "hidden";

    let overlay = document.getElementById("adminAuthError");

    if (overlay) return;

    overlay = document.createElement("div");
    overlay.id = "adminAuthError";

    overlay.style.cssText = [
        "position:fixed",
        "inset:0",
        "z-index:999999",
        "display:flex",
        "align-items:center",
        "justify-content:center",
        "padding:20px",
        "background:#f5f3ff",
        "visibility:visible",
        "font-family:Arial,sans-serif"
    ].join(";");

    const panel = document.createElement("div");

    panel.style.cssText = [
        "width:100%",
        "max-width:420px",
        "padding:28px",
        "border-radius:16px",
        "background:#fff",
        "box-shadow:0 10px 40px rgba(0,0,0,.1)",
        "text-align:center"
    ].join(";");

    const heading = document.createElement("h2");
    heading.textContent = "Server bilan aloqa yo‘q";

    const message = document.createElement("p");
    message.textContent =
        "Administrator huquqini tekshirib bo‘lmadi. Xavfsizlik uchun admin panel ochilmadi.";

    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Qayta tekshirish";

    retry.style.cssText = [
        "padding:12px 22px",
        "border:0",
        "border-radius:9px",
        "background:#7047eb",
        "color:#fff",
        "font-size:15px",
        "font-weight:bold",
        "cursor:pointer"
    ].join(";");

    retry.addEventListener("click", () => {
        overlay.remove();
        checking = false;
        checkAdminAccess();
    });

    panel.append(heading, message, retry);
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

        if (
            response.status === 401 ||
            response.status === 403
        ) {
            redirectToLogin();
            return;
        }

        if (!response.ok) {
            throw new Error(
                `Admin tekshiruvi bajarilmadi: ${response.status}`
            );
        }

        const data = await response.json();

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
        console.error(
            "Admin authentication error:",
            error
        );

        showConnectionError();
    } finally {
        checking = false;
    }
}

checkAdminAccess();
