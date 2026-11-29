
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

        if (
            response.status === 401 ||
            response.status === 403
        ) {
            redirectToLogin();
            return;
        }

        if (!response.ok) {
            throw new Error("Admin server tekshiruvi muvaffaqiyatsiz.");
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

        document.documentElement.style.visibility = "visible";

        const message = document.createElement("div");

        message.style.cssText = [
            "position:fixed",
            "top:0",
            "left:0",
            "right:0",
            "z-index:999999",
            "padding:16px",
            "background:#fff3cd",
            "color:#664d03",
            "text-align:center",
            "font-family:Arial,sans-serif"
        ].join(";");

        message.textContent =
            "Server bilan aloqa vaqtincha mavjud emas. Sahifani qayta yuklang.";

        document.body.prepend(message);
    }
}

checkAdminAccess();
