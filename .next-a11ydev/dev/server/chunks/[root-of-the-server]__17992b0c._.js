module.exports = [
"[externals]/next/dist/server/app-render/work-async-storage.external.js [external] (next/dist/server/app-render/work-async-storage.external.js, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("next/dist/server/app-render/work-async-storage.external.js", () => require("next/dist/server/app-render/work-async-storage.external.js"));

module.exports = mod;
}),
"[externals]/next/dist/compiled/@opentelemetry/api [external] (next/dist/compiled/@opentelemetry/api, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("next/dist/compiled/@opentelemetry/api", () => require("next/dist/compiled/@opentelemetry/api"));

module.exports = mod;
}),
"[externals]/next/dist/server/app-render/work-unit-async-storage.external.js [external] (next/dist/server/app-render/work-unit-async-storage.external.js, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("next/dist/server/app-render/work-unit-async-storage.external.js", () => require("next/dist/server/app-render/work-unit-async-storage.external.js"));

module.exports = mod;
}),
"[externals]/next/dist/server/lib/incremental-cache/tags-manifest.external.js [external] (next/dist/server/lib/incremental-cache/tags-manifest.external.js, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("next/dist/server/lib/incremental-cache/tags-manifest.external.js", () => require("next/dist/server/lib/incremental-cache/tags-manifest.external.js"));

module.exports = mod;
}),
"[externals]/next/dist/server/app-render/after-task-async-storage.external.js [external] (next/dist/server/app-render/after-task-async-storage.external.js, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("next/dist/server/app-render/after-task-async-storage.external.js", () => require("next/dist/server/app-render/after-task-async-storage.external.js"));

module.exports = mod;
}),
"[externals]/node:async_hooks [external] (node:async_hooks, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("node:async_hooks", () => require("node:async_hooks"));

module.exports = mod;
}),
"[externals]/next/dist/compiled/next-server/app-page-turbo.runtime.dev.js [external] (next/dist/compiled/next-server/app-page-turbo.runtime.dev.js, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("next/dist/compiled/next-server/app-page-turbo.runtime.dev.js", () => require("next/dist/compiled/next-server/app-page-turbo.runtime.dev.js"));

module.exports = mod;
}),
"[project]/lib/session.ts [middleware] (ecmascript)", ((__turbopack_context__) => {
"use strict";

// Signed session tokens (HMAC-SHA256) berbasis Web Crypto sehingga bisa
// diverifikasi di Node (server action) maupun di edge/proxy.
__turbopack_context__.s([
    "SESSION_COOKIE",
    ()=>SESSION_COOKIE,
    "signSession",
    ()=>signSession,
    "verifySession",
    ()=>verifySession
]);
const SESSION_COOKIE = {
    account: "session_token",
    admin: "admin_session_token",
    staff: "staff_session_token"
};
const encoder = new TextEncoder();
function base64UrlEncode(bytes) {
    let binary = "";
    for (const b of bytes)binary += String.fromCharCode(b);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function base64UrlDecode(value) {
    try {
        const padded = value.replace(/-/g, "+").replace(/_/g, "/");
        const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
        const bytes = new Uint8Array(binary.length);
        for(let i = 0; i < binary.length; i++)bytes[i] = binary.charCodeAt(i);
        return bytes;
    } catch  {
        return null;
    }
}
function getSecret() {
    const secret = process.env.SESSION_SECRET;
    if (secret && secret.length >= 16) return secret;
    // Di produksi, token tanpa secret kuat bisa dipalsukan siapa pun.
    if ("TURBOPACK compile-time falsy", 0) //TURBOPACK unreachable
    ;
    console.warn("[session] SESSION_SECRET belum diset; memakai secret pengembangan. Jangan dipakai di produksi.");
    return "leryn-pos-dev-secret-ganti-di-produksi";
}
let cachedKey = null;
function getKey() {
    if (!cachedKey) {
        cachedKey = crypto.subtle.importKey("raw", encoder.encode(getSecret()), {
            name: "HMAC",
            hash: "SHA-256"
        }, false, [
            "sign",
            "verify"
        ]);
    }
    return cachedKey;
}
async function signSession(payload, ttlSeconds) {
    const now = Math.floor(Date.now() / 1000);
    const full = {
        ...payload,
        iat: now,
        exp: now + ttlSeconds
    };
    const body = base64UrlEncode(encoder.encode(JSON.stringify(full)));
    const key = await getKey();
    const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
    return `${body}.${base64UrlEncode(new Uint8Array(signature))}`;
}
async function verifySession(token) {
    if (!token || !token.includes(".")) return null;
    const [body, signature] = token.split(".");
    if (!body || !signature) return null;
    const sigBytes = base64UrlDecode(signature);
    if (!sigBytes) return null;
    try {
        const key = await getKey();
        const valid = await crypto.subtle.verify("HMAC", key, sigBytes, encoder.encode(body));
        if (!valid) return null;
        const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(body) || new Uint8Array()));
        if (!payload || typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) return null;
        if (payload.kind !== "account" && payload.kind !== "admin" && payload.kind !== "staff") return null;
        return payload;
    } catch  {
        return null;
    }
}
}),
"[project]/proxy.ts [middleware] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "config",
    ()=>config,
    "default",
    ()=>proxy
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/server.js [middleware] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$middleware$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/session.ts [middleware] (ecmascript)");
;
;
// Modul staff → segmen URL yang boleh diakses
const STAFF_MODULE_ROUTES = {
    cashier: [
        "cashier",
        "orders",
        "shift",
        "tables",
        "print",
        "kds-monitor"
    ],
    waitress: [
        "orders",
        "tables",
        "shift",
        "print",
        "kds-monitor"
    ],
    kitchen: [
        "kds",
        "kds-monitor",
        "print"
    ]
};
async function proxy(request) {
    const { pathname } = request.nextUrl;
    const cookieValue = (name)=>request.cookies.get(name)?.value;
    const account = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$middleware$5d$__$28$ecmascript$29$__["verifySession"])(cookieValue(__TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$middleware$5d$__$28$ecmascript$29$__["SESSION_COOKIE"].account));
    const admin = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$middleware$5d$__$28$ecmascript$29$__["verifySession"])(cookieValue(__TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$middleware$5d$__$28$ecmascript$29$__["SESSION_COOKIE"].admin));
    const staff = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$middleware$5d$__$28$ecmascript$29$__["verifySession"])(cookieValue(__TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$middleware$5d$__$28$ecmascript$29$__["SESSION_COOKIE"].staff));
    const redirectTo = (path)=>{
        const url = request.nextUrl.clone();
        url.pathname = path;
        url.search = "";
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].redirect(url);
    };
    if (pathname === "/" || pathname === "/home" || pathname === "/login") {
        if (!account && pathname !== "/login") return redirectTo("/login");
        if (account && pathname === "/login") return redirectTo("/home");
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].next();
    }
    if (pathname.startsWith("/admin-login")) {
        if (!account) return redirectTo("/login");
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].next();
    }
    if (pathname.startsWith("/admin-dashboard")) {
        if (!account) return redirectTo("/login");
        if (!admin || admin.accountId !== account.accountId) return redirectTo("/admin-login");
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].next();
    }
    if (pathname.startsWith("/staff-login")) {
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].next();
    }
    if (pathname.startsWith("/staff-dashboard")) {
        if (!staff) return redirectTo("/staff-login");
        const segment = pathname.split("/")[2] || "";
        if (segment) {
            const allowed = STAFF_MODULE_ROUTES[staff.module || ""];
            if (!allowed || !allowed.includes(segment)) return redirectTo("/staff-dashboard");
        }
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].next();
    }
    return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$server$2e$js__$5b$middleware$5d$__$28$ecmascript$29$__["NextResponse"].next();
}
const config = {
    matcher: [
        "/",
        "/home",
        "/login",
        "/admin-login",
        "/admin-dashboard/:path*",
        "/staff-login",
        "/staff-dashboard/:path*"
    ]
};
}),
];

//# sourceMappingURL=%5Broot-of-the-server%5D__17992b0c._.js.map