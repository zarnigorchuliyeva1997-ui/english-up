"use strict";

const readline = require("node:readline");
const { stdin, stdout } = require("node:process");
const bcrypt = require("bcryptjs");
const { pool } = require("../config/database");

function ask(question) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({
            input: stdin,
            output: stdout
        });

        rl.question(question, (answer) => {
            rl.close();
            resolve(answer.trim());
        });
    });
}

function askHidden(question) {
    return new Promise((resolve, reject) => {
        if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
            reject(
                new Error("Parolni xavfsiz kiritish uchun terminal kerak.")
            );
            return;
        }

        stdout.write(question);

        let password = "";

        function cleanup() {
            stdin.removeListener("data", onData);
            stdin.setRawMode(false);
            stdin.pause();
            stdout.write("\n");
        }

        function onData(data) {
            const character = data.toString();

            if (character === "\u0003") {
                cleanup();
                reject(new Error("Jarayon bekor qilindi."));
                return;
            }

            if (character === "\r" || character === "\n") {
                cleanup();
                resolve(password);
                return;
            }

            if (character === "\u007f" || character === "\b") {
                password = password.slice(0, -1);
                return;
            }

            if (character >= " " && character <= "~") {
                password += character;
            }
        }

        stdin.setRawMode(true);
        stdin.resume();
        stdin.on("data", onData);
    });
}

async function createAdmin() {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        // Admin yaratish jarayonlarini ketma-ket bajaradi.
        await client.query(
            "SELECT pg_advisory_xact_lock($1)",
            [784512369]
        );

        // Bazada admin mavjud bo‘lsa, ikkinchisini yaratmaydi.
        const existingAdmin = await client.query(
            `SELECT id
             FROM users
             WHERE role = 'admin'
             LIMIT 1`
        );

        if (existingAdmin.rows.length > 0) {
            throw new Error(
                "English Up tizimida admin allaqachon mavjud. " +
                "Ikkinchi admin yaratish taqiqlangan."
            );
        }

        console.log("\n=== ENGLISH UP — BOSH ADMIN YARATISH ===\n");

        const name = await ask("Admin ismi: ");
        const email = (await ask("Admin email: ")).toLowerCase();

        if (name.length < 2 || name.length > 100) {
            throw new Error(
                "Ism 2–100 belgi oralig‘ida bo‘lishi kerak."
            );
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw new Error("Email manzili noto‘g‘ri.");
        }

        const existingUser = await client.query(
            "SELECT id FROM users WHERE email = $1 LIMIT 1",
            [email]
        );

        if (existingUser.rows.length > 0) {
            throw new Error(
                "Bu email bazada mavjud. Boshqa email kiriting."
            );
        }

        const password = await askHidden("Admin paroli: ");
        const confirmation = await askHidden(
            "Parolni qayta kiriting: "
        );

        if (password !== confirmation) {
            throw new Error("Parollar bir xil emas.");
        }

        if (password.length < 8 || password.length > 128) {
            throw new Error(
                "Parol 8–128 belgi oralig‘ida bo‘lishi kerak."
            );
        }

        if (Buffer.byteLength(password, "utf8") > 72) {
            throw new Error(
                "Parol 72 UTF-8 baytdan oshmasligi kerak."
            );
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const result = await client.query(
            `INSERT INTO users (
                name,
                email,
                password_hash,
                role,
                is_active
            )
            VALUES ($1, $2, $3, 'admin', TRUE)
            RETURNING id, name, email, role, is_active, created_at`,
            [name, email, passwordHash]
        );

        await client.query("COMMIT");

        console.log("\nAdmin muvaffaqiyatli yaratildi.");
        console.log("ID:", result.rows[0].id);
        console.log("Email:", result.rows[0].email);
        console.log("Role:", result.rows[0].role);
        console.log("Faol:", result.rows[0].is_active);

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;

    } finally {
        client.release();
    }
}

async function main() {
    try {
        await createAdmin();
    } catch (error) {
        console.error("\nXATO:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

main();
