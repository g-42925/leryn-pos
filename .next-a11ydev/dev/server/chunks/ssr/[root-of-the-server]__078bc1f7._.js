module.exports = [
"[externals]/mongoose [external] (mongoose, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("mongoose", () => require("mongoose"));

module.exports = mod;
}),
"[project]/lib/mongodb.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "connectToDatabase",
    ()=>connectToDatabase
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const MONGODB_URI = ("TURBOPACK compile-time falsy", 0) ? "TURBOPACK unreachable" : process.env.MONGODB_LOCAL;
if (!MONGODB_URI) {
    throw new Error(`Missing MongoDB URI for ${("TURBOPACK compile-time value", "development") || 'unknown'} environment`);
}
let cached = /*TURBOPACK member replacement*/ __turbopack_context__.g.mongoose;
if (!cached) {
    cached = /*TURBOPACK member replacement*/ __turbopack_context__.g.mongoose = {
        conn: null,
        promise: null
    };
}
async function connectToDatabase() {
    if (cached.conn) return cached.conn;
    if (!cached.promise) {
        cached.promise = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["default"].connect(MONGODB_URI, {
            serverSelectionTimeoutMS: 5000
        });
    }
    try {
        const { connection } = await cached.promise;
        console.log('MongoDB Connected:', {
            host: connection.host,
            database: connection.name,
            readyState: connection.readyState
        });
        cached.conn = connection;
        return connection;
    } catch (err) {
        cached.promise = null;
        console.error('MongoDB Error:', err.message);
        throw err;
    }
}
}),
"[project]/lib/session.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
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
"[project]/lib/auth.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "getAccountSession",
    ()=>getAccountSession,
    "getAdminSession",
    ()=>getAdminSession,
    "getStaffSession",
    ()=>getStaffSession,
    "hasPermission",
    ()=>hasPermission,
    "isSuperadmin",
    ()=>isSuperadmin,
    "resolveAccountScope",
    ()=>resolveAccountScope,
    "resolveAdminScope",
    ()=>resolveAdminScope,
    "resolveBranchAccess",
    ()=>resolveBranchAccess
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$headers$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/headers.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/session.ts [app-rsc] (ecmascript)");
;
;
async function getAccountSession() {
    const store = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$headers$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["cookies"])();
    const payload = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["verifySession"])(store.get(__TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["SESSION_COOKIE"].account)?.value);
    return payload?.kind === "account" ? payload : null;
}
async function getAdminSession() {
    const store = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$headers$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["cookies"])();
    const payload = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["verifySession"])(store.get(__TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["SESSION_COOKIE"].admin)?.value);
    return payload?.kind === "admin" ? payload : null;
}
async function getStaffSession() {
    const store = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$headers$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["cookies"])();
    const payload = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["verifySession"])(store.get(__TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$session$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["SESSION_COOKIE"].staff)?.value);
    return payload?.kind === "staff" ? payload : null;
}
async function resolveAccountScope(accountId) {
    const accountSession = await getAccountSession();
    if (accountSession && (!accountId || accountSession.accountId === accountId)) {
        return accountSession.accountId;
    }
    const staffSession = await getStaffSession();
    if (staffSession && (!accountId || staffSession.accountId === accountId)) {
        return staffSession.accountId;
    }
    return null;
}
async function resolveAdminScope(accountId) {
    const accountSession = await getAccountSession();
    const adminSession = await getAdminSession();
    if (!accountSession || !adminSession) return null;
    if (accountSession.accountId !== adminSession.accountId) return null;
    if (accountId && accountId !== adminSession.accountId) return null;
    return adminSession;
}
function isSuperadmin(session) {
    return session.role === "superadmin";
}
function hasPermission(session, permissionName) {
    return isSuperadmin(session) || (session.permissions || []).includes(permissionName);
}
async function resolveBranchAccess(accountId, branchId) {
    const staff = await getStaffSession();
    if (staff && staff.branchId) {
        if (accountId && accountId !== staff.accountId) return null;
        if (branchId && branchId !== staff.branchId) return null;
        return {
            accountId: staff.accountId,
            branchId: staff.branchId
        };
    }
    const admin = await resolveAdminScope(accountId);
    if (admin) {
        const effectiveBranch = branchId || admin.branchId;
        if (!effectiveBranch) return null;
        return {
            accountId: admin.accountId,
            branchId: effectiveBranch
        };
    }
    const account = await resolveAccountScope(accountId);
    if (account && branchId) return {
        accountId: account,
        branchId
    };
    return null;
}
}),
"[project]/lib/split-bill.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "allocateSeatPayments",
    ()=>allocateSeatPayments
]);
function allocateSeatPayments(seats, grandTotal) {
    if (seats.length === 0) return [];
    const paidSeats = seats.filter((seat)=>seat.paid);
    const unpaidSeats = seats.filter((seat)=>!seat.paid);
    const paidTotal = paidSeats.reduce((sum, seat)=>sum + (seat.paidSubtotal || 0), 0);
    const remaining = Math.max(0, grandTotal - paidTotal);
    const unpaidRawTotal = unpaidSeats.reduce((sum, seat)=>sum + seat.rawSubtotal, 0);
    let allocated = 0;
    return seats.map((seat)=>{
        if (seat.paid) {
            const subtotal = seat.paidSubtotal || 0;
            return {
                seatNo: seat.seatNo,
                subtotal,
                status: "paid",
                paidAmount: subtotal,
                paidAt: null
            };
        }
        const indexAmongUnpaid = unpaidSeats.findIndex((s)=>s.seatNo === seat.seatNo);
        const isLastUnpaid = indexAmongUnpaid === unpaidSeats.length - 1;
        let subtotal;
        if (unpaidRawTotal > 0) {
            subtotal = isLastUnpaid ? remaining - allocated : Math.round(remaining * (seat.rawSubtotal / unpaidRawTotal));
            allocated += subtotal;
        } else {
            subtotal = isLastUnpaid ? remaining - allocated : 0;
            allocated += subtotal;
        }
        return {
            seatNo: seat.seatNo,
            subtotal: Math.max(0, subtotal),
            status: "unpaid",
            paidAmount: 0,
            paidAt: null
        };
    });
}
}),
"[project]/model/order.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>__TURBOPACK__default__export__
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const OrderItemSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    menuId: {
        type: String,
        required: true
    },
    menuName: {
        type: String,
        required: true
    },
    seat: {
        type: Number,
        default: 1
    },
    quantity: {
        type: Number,
        required: true,
        min: 1
    },
    paidQuantity: {
        type: Number,
        default: 0,
        min: 0
    },
    price: {
        type: Number,
        required: true,
        min: 0
    },
    notes: {
        type: String,
        default: ""
    },
    discountAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    additionals: [
        {
            name: {
                type: String,
                required: true
            },
            price: {
                type: Number,
                required: true,
                min: 0
            },
            unitPrice: {
                type: Number,
                default: 0
            },
            quantity: {
                type: Number,
                default: 1,
                min: 1
            },
            usageUnit: {
                type: String,
                default: ""
            },
            stockUnit: {
                type: String,
                default: ""
            },
            conversionValue: {
                type: Number,
                default: 1
            }
        }
    ],
    status: {
        type: String,
        enum: [
            "pending",
            "preparing",
            "ready",
            "served"
        ],
        default: "pending"
    },
    kitchenStation: {
        type: String,
        default: ""
    },
    preparedAt: {
        type: Date,
        default: null
    },
    servedAt: {
        type: Date,
        default: null
    },
    taxIncluded: {
        type: Boolean,
        default: false
    },
    // Snapshot pajak menu saat item dipesan; tanpa ini pajak spesifik menu
    // terbuang saat order disimpan dan dihitung ulang memakai pajak global.
    taxes: {
        type: [
            {
                name: {
                    type: String,
                    required: true
                },
                percentage: {
                    type: Number,
                    required: true
                }
            }
        ],
        default: undefined
    },
    // Field untuk melacak asal item saat proses merge tabel
    // Kosong = item asli dari order ini. Terisi = item yang dipindahkan dari order lain.
    mergedFromOrderId: {
        type: String,
        default: ""
    },
    mergedFromTableName: {
        type: String,
        default: ""
    }
}, {
    _id: true
});
const PaymentTransactionSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    method: {
        type: String,
        enum: [
            "cash",
            "credit_card",
            "debit_card",
            "qris",
            "e_wallet",
            "other"
        ],
        required: true
    },
    amount: {
        type: Number,
        required: true,
        min: 0
    },
    referenceId: {
        type: String,
        default: ""
    },
    seatNos: {
        type: [
            Number
        ],
        default: []
    },
    itemsPaid: {
        type: [
            {
                menuId: {
                    type: String,
                    required: true
                },
                seat: {
                    type: Number,
                    default: 1
                },
                quantity: {
                    type: Number,
                    required: true,
                    min: 1
                }
            }
        ],
        default: []
    },
    cashTendered: {
        type: Number,
        default: 0
    },
    cashChange: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
});
const VoidedItemSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    menuId: {
        type: String,
        required: true
    },
    menuName: {
        type: String,
        required: true
    },
    quantity: {
        type: Number,
        required: true,
        min: 1
    },
    price: {
        type: Number,
        required: true,
        min: 0
    },
    voidReason: {
        type: String,
        required: true
    },
    voidedBy: {
        type: String,
        required: true
    },
    voidedAt: {
        type: Date,
        default: Date.now
    },
    inventoryAction: {
        type: String,
        enum: [
            "return",
            "waste",
            "none"
        ],
        default: "none"
    }
}, {
    _id: true
});
const RefundTransactionSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    amount: {
        type: Number,
        required: true,
        min: 0
    },
    reason: {
        type: String,
        required: true
    },
    refundedBy: {
        type: String,
        required: true
    },
    refundMethod: {
        type: String,
        default: "cash"
    },
    refundedAt: {
        type: Date,
        default: Date.now
    }
}, {
    _id: true
});
const AppliedPromotionSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    promotionId: {
        type: String,
        required: true
    },
    name: {
        type: String,
        required: true
    },
    type: {
        type: String,
        enum: [
            "percentage",
            "fixed_amount"
        ],
        required: true
    },
    value: {
        type: Number,
        required: true
    },
    amountDeducted: {
        type: Number,
        required: true,
        min: 0
    }
}, {
    _id: true
});
const SeatPaymentSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    seatNo: {
        type: Number,
        required: true
    },
    subtotal: {
        type: Number,
        default: 0
    },
    status: {
        type: String,
        enum: [
            "unpaid",
            "paid"
        ],
        default: "unpaid"
    },
    paidAmount: {
        type: Number,
        default: 0
    },
    midtransTransactionId: {
        type: String,
        default: ""
    },
    midtransOrderId: {
        type: String,
        default: ""
    },
    midtransStatus: {
        type: String,
        enum: [
            "",
            "pending",
            "settled",
            "failed"
        ],
        default: ""
    },
    failedReason: {
        type: String,
        default: ""
    },
    paidAt: {
        type: Date,
        default: null
    }
}, {
    _id: false
});
const OrderSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    branchId: {
        type: String,
        required: true,
        trim: true
    },
    staffId: {
        type: String,
        required: true,
        trim: true
    },
    shiftId: {
        type: String,
        default: ""
    },
    clientOrderId: {
        type: String,
        default: "",
        trim: true
    },
    orderNumber: {
        type: String,
        default: ""
    },
    pax: {
        type: Number,
        default: 1
    },
    tableId: {
        type: String,
        default: ""
    },
    tableAreaId: {
        type: String,
        default: ""
    },
    tableName: {
        type: String,
        default: ""
    },
    orderType: {
        type: String,
        enum: [
            "dine-in",
            "take-away"
        ],
        default: "dine-in"
    },
    status: {
        type: String,
        enum: [
            "draft",
            "active",
            "partially_paid",
            "completed",
            "voided",
            "refunded"
        ],
        default: "draft",
        required: true
    },
    paymentStatus: {
        type: String,
        enum: [
            "unpaid",
            "partial",
            "paid",
            "refunded"
        ],
        default: "unpaid"
    },
    seatPayments: {
        type: [
            SeatPaymentSchema
        ],
        default: []
    },
    payments: {
        type: [
            PaymentTransactionSchema
        ],
        default: []
    },
    appliedPromotions: {
        type: [
            AppliedPromotionSchema
        ],
        default: []
    },
    voidedItems: {
        type: [
            VoidedItemSchema
        ],
        default: []
    },
    refunds: {
        type: [
            RefundTransactionSchema
        ],
        default: []
    },
    items: {
        type: [
            OrderItemSchema
        ],
        default: []
    },
    subtotal: {
        type: Number,
        default: 0
    },
    totalDiscountAmount: {
        type: Number,
        default: 0
    },
    taxes: {
        type: [
            {
                name: {
                    type: String,
                    required: true
                },
                percentage: {
                    type: Number,
                    required: true
                },
                amount: {
                    type: Number,
                    required: true
                }
            }
        ],
        default: []
    },
    serviceCharges: {
        type: [
            {
                name: {
                    type: String,
                    required: true
                },
                percentage: {
                    type: Number,
                    required: true
                },
                amount: {
                    type: Number,
                    required: true
                }
            }
        ],
        default: []
    },
    totalAmount: {
        type: Number,
        default: 0
    },
    pendingNonCash: {
        referenceId: {
            type: String,
            default: ""
        },
        staffId: {
            type: String,
            default: ""
        },
        shiftId: {
            type: String,
            default: ""
        },
        amount: {
            type: Number,
            default: 0
        },
        createdAt: {
            type: Date,
            default: null
        }
    },
    notes: {
        type: String,
        default: ""
    },
    // Sumber pesanan: staff, self-order pelanggan (QR), atau reservasi
    source: {
        type: String,
        enum: [
            "staff",
            "self_order",
            "reservation"
        ],
        default: "staff"
    },
    customerName: {
        type: String,
        default: ""
    },
    customerPhone: {
        type: String,
        default: ""
    }
}, {
    timestamps: true
});
OrderSchema.index({
    accountId: 1,
    branchId: 1,
    status: 1
});
OrderSchema.index({
    clientOrderId: 1
}, {
    sparse: true,
    unique: false
});
OrderSchema.index({
    accountId: 1,
    branchId: 1,
    tableId: 1,
    status: 1
});
const __TURBOPACK__default__export__ = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].Order || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("Order", OrderSchema);
}),
"[project]/model/menu.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>__TURBOPACK__default__export__
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const MenuSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    branchId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'Branch',
        required: true
    },
    recipeId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'Recipe',
        required: true
    },
    categoryId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'MenuCategory',
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    price: {
        type: Number,
        required: true,
        min: 0
    },
    taxIncluded: {
        type: Boolean,
        default: false
    },
    taxIds: {
        type: [
            __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId
        ],
        ref: 'Tax',
        default: undefined
    },
    isAvailable: {
        type: Boolean,
        default: true
    },
    allowedOrderTypes: {
        type: [
            String
        ],
        enum: [
            "dine-in",
            "take-away"
        ],
        default: [
            "dine-in",
            "take-away"
        ]
    }
}, {
    timestamps: true
});
MenuSchema.index({
    accountId: 1,
    branchId: 1,
    name: 1
}, {
    unique: true
});
const __TURBOPACK__default__export__ = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].Menu || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("Menu", MenuSchema);
}),
"[project]/model/recipe.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>__TURBOPACK__default__export__
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const RecipeIngredientSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    inventoryItemId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'InventoryItem',
        required: true
    },
    quantity: {
        type: Number,
        required: true,
        min: 0
    }
}, {
    _id: false
});
const RecipeSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    branchId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'Branch',
        default: null
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    ingredients: [
        RecipeIngredientSchema
    ]
}, {
    timestamps: true
});
RecipeSchema.index({
    accountId: 1,
    name: 1
}, {
    unique: true
});
const __TURBOPACK__default__export__ = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].Recipe || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("Recipe", RecipeSchema);
}),
"[project]/model/inventory-item.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "inventoryItem",
    ()=>inventoryItem
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const InventoryItemSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    branchId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'Branch',
        required: true
    },
    // Item pusat dari module Purchase; item cabang selalu terdaftar dari sini.
    purchaseItemId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'PurchaseItem',
        default: null
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    stockUnit: {
        type: String,
        required: true,
        trim: true
    },
    usageUnit: {
        type: String,
        required: true,
        trim: true
    },
    conversionValue: {
        type: Number,
        required: true,
        min: 1
    },
    stockQty: {
        type: Number,
        default: 0
    },
    usageQty: {
        type: Number,
        default: 0
    },
    hasExpiry: {
        type: Boolean,
        default: true
    },
    isContinuousWeight: {
        type: Boolean,
        default: false
    },
    // Harga pokok per satuan pakai (usageUnit). Dipakai untuk laporan HPP.
    costPerUsageUnit: {
        type: Number,
        default: 0,
        min: 0
    },
    // Batas minimum (dalam usageUnit). Selama usageQty <= reorderPoint,
    // bahan muncul di peringatan stok menipis. 0 berarti belum diatur.
    reorderPoint: {
        type: Number,
        default: 0,
        min: 0
    },
    // Bahan ini bisa dipilih sebagai tambahan (additional menu) saat memesan.
    availableAsAdditional: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});
InventoryItemSchema.index({
    accountId: 1,
    branchId: 1,
    name: 1
}, {
    unique: true
});
InventoryItemSchema.index({
    purchaseItemId: 1,
    branchId: 1
}, {
    unique: true,
    sparse: true
});
const inventoryItem = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].InventoryItem || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("InventoryItem", InventoryItemSchema);
;
}),
"[project]/model/prepared-stock.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>__TURBOPACK__default__export__
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const PreparedStockSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true,
        index: true
    },
    branchId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: "Branch",
        required: true,
        index: true
    },
    preparedIngredientId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: "PreparedIngredient",
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    stockUnit: {
        type: String,
        required: true,
        trim: true,
        uppercase: true
    },
    usageUnit: {
        type: String,
        required: true,
        trim: true,
        uppercase: true
    },
    conversionValue: {
        type: Number,
        required: true,
        min: 0.000001
    },
    usageQty: {
        type: Number,
        default: 0,
        min: 0
    },
    stockQty: {
        type: Number,
        default: 0,
        min: 0
    },
    costPerUsageUnit: {
        type: Number,
        default: 0,
        min: 0
    },
    availableAsAdditional: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});
PreparedStockSchema.index({
    accountId: 1,
    branchId: 1,
    preparedIngredientId: 1
}, {
    unique: true
});
const __TURBOPACK__default__export__ = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].PreparedStock || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("PreparedStock", PreparedStockSchema);
}),
"[project]/model/table.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>__TURBOPACK__default__export__
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const TableSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    branchId: {
        type: String,
        required: true,
        trim: true
    },
    tableAreaId: {
        type: String,
        required: true,
        trim: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    capacity: {
        type: Number,
        required: true,
        default: 2
    },
    status: {
        type: String,
        enum: [
            "available",
            "occupied"
        ],
        default: "available",
        required: true
    },
    // Token publik untuk QR self-order pelanggan
    qrToken: {
        type: String,
        default: ""
    },
    x: {
        type: Number,
        required: true,
        default: 0
    },
    y: {
        type: Number,
        required: true,
        default: 0
    }
}, {
    timestamps: true
});
TableSchema.index({
    accountId: 1,
    branchId: 1,
    tableAreaId: 1
});
TableSchema.index({
    qrToken: 1
}, {
    sparse: true
});
const __TURBOPACK__default__export__ = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].Table || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("Table", TableSchema);
}),
"[project]/model/inventory-batch.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "inventoryBatch",
    ()=>inventoryBatch
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const InventoryBatchSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    inventoryItemId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'InventoryItem',
        required: true
    },
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    branchId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'Branch',
        required: true
    },
    batchNumber: {
        type: String,
        required: true,
        trim: true
    },
    expirationDate: {
        type: Date,
        default: null
    },
    initialUsageQty: {
        type: Number,
        required: true,
        min: 0
    },
    currentUsageQty: {
        type: Number,
        required: true,
        min: 0
    },
    status: {
        type: String,
        enum: [
            'active',
            'depleted'
        ],
        default: 'active'
    }
}, {
    timestamps: true
});
InventoryBatchSchema.index({
    inventoryItemId: 1,
    accountId: 1,
    status: 1,
    expirationDate: 1
});
const inventoryBatch = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].InventoryBatch || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("InventoryBatch", InventoryBatchSchema);
;
}),
"[project]/model/inventory-transaction.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "inventoryTransaction",
    ()=>inventoryTransaction
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const InventoryTransactionSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    inventoryItemId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'InventoryItem',
        required: true
    },
    inventoryBatchId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'InventoryBatch',
        default: null
    },
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    branchId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: 'Branch',
        required: true
    },
    type: {
        type: String,
        enum: [
            'in',
            'out'
        ],
        required: true
    },
    amount: {
        type: Number,
        required: true,
        min: 0
    },
    source: {
        type: String,
        trim: true,
        default: null
    },
    date: {
        type: Date,
        default: Date.now
    },
    isEditable: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});
InventoryTransactionSchema.index({
    inventoryItemId: 1,
    accountId: 1,
    type: 1,
    date: -1
});
InventoryTransactionSchema.index({
    accountId: 1,
    type: 1,
    date: -1
});
const inventoryTransaction = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].InventoryTransaction || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("InventoryTransaction", InventoryTransactionSchema);
;
}),
"[project]/lib/inventory.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "applyStockMovement",
    ()=>applyStockMovement,
    "deductStockAtomic",
    ()=>deductStockAtomic,
    "refreshMenuAvailability",
    ()=>refreshMenuAvailability,
    "restoreStockAtomic",
    ()=>restoreStockAtomic
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/mongodb.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/inventory-item.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$batch$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/inventory-batch.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$transaction$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/inventory-transaction.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$menu$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/menu.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$recipe$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/recipe.js [app-rsc] (ecmascript)");
;
;
;
;
;
;
async function applyStockMovement({ itemId, accountId, type, amount, expirationDateStr, source, isEditable = true }) {
    try {
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        if (amount <= 0) return {
            success: false,
            message: "Jumlah harus lebih dari 0"
        };
        const item = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryItem"].findOne({
            _id: itemId,
            accountId
        });
        if (!item) return {
            success: false,
            message: "Item tidak ditemukan"
        };
        if (type === "out" && item.usageQty < amount) {
            return {
                success: false,
                message: "Stock tidak mencukupi"
            };
        }
        let createdBatch = null;
        if (item.hasExpiry === false) {
            if (type === "in") {
                if (!source) return {
                    success: false,
                    message: "Sumber penerimaan wajib diisi untuk stok masuk"
                };
                item.usageQty += amount * item.conversionValue;
            } else {
                item.usageQty -= amount;
            }
        } else if (type === "in") {
            if (!source) return {
                success: false,
                message: "Sumber penerimaan wajib diisi untuk stok masuk"
            };
            const usageAmount = amount * item.conversionValue;
            item.usageQty += usageAmount;
            const batchNumber = `BATCH-${new Date().getTime().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`;
            const expirationDate = expirationDateStr ? new Date(expirationDateStr) : null;
            createdBatch = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$batch$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryBatch"].create({
                inventoryItemId: item._id,
                accountId,
                branchId: item.branchId,
                batchNumber,
                expirationDate,
                initialUsageQty: usageAmount,
                currentUsageQty: usageAmount,
                status: "active"
            });
        } else {
            let remainingAmount = amount;
            const activeBatches = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$batch$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryBatch"].find({
                inventoryItemId: item._id,
                accountId,
                status: "active"
            }).lean();
            activeBatches.sort((a, b)=>{
                if (!a.expirationDate && !b.expirationDate) return 0;
                if (!a.expirationDate) return 1;
                if (!b.expirationDate) return -1;
                return new Date(a.expirationDate).getTime() - new Date(b.expirationDate).getTime();
            });
            for (const batch of activeBatches){
                if (remainingAmount <= 0) break;
                const deductAmount = Math.min(batch.currentUsageQty, remainingAmount);
                remainingAmount -= deductAmount;
                const newUsageQty = batch.currentUsageQty - deductAmount;
                await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$batch$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryBatch"].updateOne({
                    _id: batch._id
                }, {
                    $set: {
                        currentUsageQty: newUsageQty,
                        status: newUsageQty <= 0 ? "depleted" : "active"
                    }
                });
            }
            item.usageQty -= amount;
        }
        item.stockQty = item.usageQty / item.conversionValue;
        await item.save();
        await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$transaction$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryTransaction"].create({
            inventoryItemId: item._id,
            inventoryBatchId: createdBatch ? createdBatch._id : null,
            accountId,
            branchId: item.branchId,
            type,
            amount,
            source: source || null,
            isEditable
        });
        return {
            success: true
        };
    } catch (error) {
        return {
            success: false,
            message: error instanceof Error ? error.message : "Gagal memproses stok"
        };
    }
}
async function deductStockAtomic({ itemId, accountId, amount, source = "penjualan" }) {
    await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
    if (amount <= 0) return {
        success: false,
        message: "Jumlah harus lebih dari 0"
    };
    const updated = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryItem"].findOneAndUpdate({
        _id: itemId,
        accountId,
        usageQty: {
            $gte: amount
        }
    }, {
        $inc: {
            usageQty: -amount
        }
    }, {
        new: true
    });
    if (!updated) return {
        success: false,
        message: "Stok tidak mencukupi"
    };
    if (updated.hasExpiry !== false) {
        const batches = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$batch$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryBatch"].find({
            inventoryItemId: updated._id,
            accountId,
            status: "active"
        }).sort({
            expirationDate: 1
        }).lean();
        let remaining = amount;
        for (const batch of batches){
            if (remaining <= 0) break;
            const take = Math.min(batch.currentUsageQty, remaining);
            remaining -= take;
            const nextQty = batch.currentUsageQty - take;
            await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$batch$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryBatch"].updateOne({
                _id: batch._id
            }, {
                $set: {
                    currentUsageQty: nextQty,
                    status: nextQty <= 0 ? "depleted" : "active"
                }
            });
        }
    }
    await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryItem"].updateOne({
        _id: updated._id
    }, {
        $set: {
            stockQty: updated.usageQty / (updated.conversionValue || 1)
        }
    });
    await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$transaction$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryTransaction"].create({
        inventoryItemId: updated._id,
        inventoryBatchId: null,
        accountId,
        branchId: updated.branchId,
        type: "out",
        amount,
        source,
        isEditable: false
    });
    return {
        success: true
    };
}
async function restoreStockAtomic({ itemId, accountId, amount, source = "pembatalan" }) {
    await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
    if (amount <= 0) return;
    const updated = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryItem"].findOneAndUpdate({
        _id: itemId,
        accountId
    }, {
        $inc: {
            usageQty: amount
        }
    }, {
        new: true
    });
    if (!updated) return;
    await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryItem"].updateOne({
        _id: updated._id
    }, {
        $set: {
            stockQty: updated.usageQty / (updated.conversionValue || 1)
        }
    });
    await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$transaction$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryTransaction"].create({
        inventoryItemId: updated._id,
        inventoryBatchId: null,
        accountId,
        branchId: updated.branchId,
        type: "in",
        amount,
        source,
        isEditable: false
    });
}
async function refreshMenuAvailability(accountId, branchId, inventoryItemIds) {
    if (!inventoryItemIds.length) return;
    await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
    const depleted = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryItem"].find({
        _id: {
            $in: inventoryItemIds
        },
        accountId,
        usageQty: {
            $lte: 0
        }
    }).lean();
    if (!depleted.length) return;
    const recipes = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$recipe$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].find({
        accountId,
        "ingredients.inventoryItemId": {
            $in: depleted.map((d)=>d._id)
        }
    }).lean();
    if (!recipes.length) return;
    await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$menu$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].updateMany({
        accountId,
        branchId,
        recipeId: {
            $in: recipes.map((r)=>r._id)
        }
    }, {
        $set: {
            isAvailable: false
        }
    });
}
}),
"[project]/lib/menu-order-types.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "ORDER_TYPES",
    ()=>ORDER_TYPES,
    "allowedOrderTypesLabel",
    ()=>allowedOrderTypesLabel,
    "allowedOrderTypesToScope",
    ()=>allowedOrderTypesToScope,
    "isOrderType",
    ()=>isOrderType,
    "menuAllowsOrderType",
    ()=>menuAllowsOrderType,
    "normalizeAllowedOrderTypes",
    ()=>normalizeAllowedOrderTypes,
    "orderTypeScopeToAllowed",
    ()=>orderTypeScopeToAllowed
]);
const ORDER_TYPES = [
    "dine-in",
    "take-away"
];
function isOrderType(value) {
    return value === "dine-in" || value === "take-away";
}
function menuAllowsOrderType(menu, orderType) {
    if (!isOrderType(orderType)) return true;
    const list = menu?.allowedOrderTypes;
    if (!Array.isArray(list) || list.length === 0) return true;
    return list.includes(orderType);
}
function normalizeAllowedOrderTypes(value) {
    if (!Array.isArray(value)) return null;
    const list = Array.from(new Set(value.map(String).filter(isOrderType)));
    return list.length > 0 ? list : null;
}
function orderTypeScopeToAllowed(scope) {
    if (scope === "dine-in") return [
        "dine-in"
    ];
    if (scope === "take-away") return [
        "take-away"
    ];
    return [
        "dine-in",
        "take-away"
    ];
}
function allowedOrderTypesToScope(list) {
    const normalized = normalizeAllowedOrderTypes(list);
    if (!normalized || normalized.length === 2) return "both";
    return normalized[0];
}
function allowedOrderTypesLabel(list) {
    const normalized = normalizeAllowedOrderTypes(list);
    if (!normalized || normalized.length === 2) return "Dine In & Take Away";
    return normalized[0] === "dine-in" ? "Dine In" : "Take Away";
}
}),
"[project]/model/prepared-ingredient.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>__TURBOPACK__default__export__
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const PreparedIngredientSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    // Satuan stok, mis. KG atau PCS
    unit: {
        type: String,
        required: true,
        trim: true,
        uppercase: true
    },
    // Satuan pakai di recipe, mis. G atau ML
    usageUnit: {
        type: String,
        required: true,
        trim: true,
        uppercase: true
    },
    // 1 unit = conversionValue usageUnit (mis. 1 KG = 1000 G)
    conversionValue: {
        type: Number,
        required: true,
        min: 0.000001
    },
    // Harga pasti per satuan pakai (mis. Rp300 per gram)
    price: {
        type: Number,
        required: true,
        min: 0
    },
    // Yield konversi raw -> prepared dalam persen (mis. 1 kg beras -> 2 kg nasi = 200)
    yieldPercent: {
        type: Number,
        default: 100,
        min: 0.000001
    },
    // Bahan mentah acuan (PurchaseItem) untuk referensi HPP saat ini
    sourcePurchaseItemId: {
        type: __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId,
        ref: "PurchaseItem",
        default: null
    }
}, {
    timestamps: true
});
PreparedIngredientSchema.index({
    accountId: 1,
    name: 1
}, {
    unique: true
});
// Model yang di-cache dev server bisa masih memakai skema lama tanpa field baru;
// buang agar field seperti sourcePurchaseItemId tidak ikut terbuang saat disimpan.
if (__TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].PreparedIngredient && (!__TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].PreparedIngredient.schema.path("sourcePurchaseItemId") || !__TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].PreparedIngredient.schema.path("yieldPercent"))) {
    delete __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].PreparedIngredient;
}
const __TURBOPACK__default__export__ = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].PreparedIngredient || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("PreparedIngredient", PreparedIngredientSchema);
}),
"[project]/lib/unit-conversions.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "PREDEFINED_CONVERSIONS",
    ()=>PREDEFINED_CONVERSIONS
]);
const PREDEFINED_CONVERSIONS = {
    'KG': {
        usageUnit: 'G',
        factor: 1000,
        label: 'Kilogram'
    },
    'L': {
        usageUnit: 'ML',
        factor: 1000,
        label: 'Liter'
    },
    'M': {
        usageUnit: 'CM',
        factor: 100,
        label: 'Meter'
    }
};
}),
"[project]/lib/prepared-ingredient.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "computePreparedCostPerUsageUnit",
    ()=>computePreparedCostPerUsageUnit,
    "computePreparedIngredientCost",
    ()=>computePreparedIngredientCost,
    "computePreparedYieldQty",
    ()=>computePreparedYieldQty,
    "getPreparedUnitDefaults",
    ()=>getPreparedUnitDefaults
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$unit$2d$conversions$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/unit-conversions.ts [app-rsc] (ecmascript)");
;
const SAME_UNIT_FACTOR_ONE = [
    "PCS",
    "PACK",
    "BOX",
    "UNIT",
    "PORSI"
];
function getPreparedUnitDefaults(unit) {
    const normalized = String(unit || "").trim().toUpperCase();
    if (__TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$unit$2d$conversions$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["PREDEFINED_CONVERSIONS"][normalized]) {
        return {
            usageUnit: __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$unit$2d$conversions$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["PREDEFINED_CONVERSIONS"][normalized].usageUnit,
            conversionValue: __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$unit$2d$conversions$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["PREDEFINED_CONVERSIONS"][normalized].factor
        };
    }
    if (SAME_UNIT_FACTOR_ONE.includes(normalized)) {
        return {
            usageUnit: normalized,
            conversionValue: 1
        };
    }
    return null;
}
function computePreparedCostPerUsageUnit(price) {
    const p = Number(price);
    if (!Number.isFinite(p) || p < 0) return 0;
    return p;
}
function computePreparedYieldQty(rawUsageQty, yieldPercent) {
    const raw = Number(rawUsageQty);
    if (!Number.isFinite(raw) || raw < 0) return 0;
    const percent = Number(yieldPercent);
    const safePercent = Number.isFinite(percent) && percent > 0 ? percent : 100;
    return raw * safePercent / 100;
}
function computePreparedIngredientCost(price, quantity) {
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty < 0) return 0;
    return computePreparedCostPerUsageUnit(price) * qty;
}
}),
"[project]/lib/quantity-format.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "additionalQuantityLabel",
    ()=>additionalQuantityLabel,
    "formatQuantity",
    ()=>formatQuantity
]);
function formatQuantity(value, ctx = {}) {
    const qty = Number(value);
    const safe = Number.isFinite(qty) && qty > 0 ? qty : 0;
    const usageUnit = String(ctx.usageUnit || "").trim();
    const stockUnit = String(ctx.stockUnit || "").trim();
    const conversion = Number(ctx.conversionValue) || 1;
    let shown = safe;
    let unit = usageUnit || stockUnit;
    if (stockUnit && usageUnit && stockUnit.toUpperCase() !== usageUnit.toUpperCase() && conversion > 1 && safe >= conversion) {
        shown = safe / conversion;
        unit = stockUnit;
    }
    const formatted = shown.toLocaleString("id-ID", {
        maximumFractionDigits: 2
    });
    return unit ? `${formatted} ${unit}` : formatted;
}
function additionalQuantityLabel(add) {
    const qty = Math.max(1, Math.floor(Number(add?.quantity) || 1));
    const hasUnit = Boolean(String(add?.usageUnit || "").trim() || String(add?.stockUnit || "").trim());
    if (!hasUnit) return qty > 1 ? `${qty}x` : "";
    return formatQuantity(qty, add ?? undefined);
}
}),
"[project]/lib/additional-options.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "additionalRequirementsFromItems",
    ()=>additionalRequirementsFromItems,
    "deductAdditionalRequirements",
    ()=>deductAdditionalRequirements,
    "loadAdditionalOptions",
    ()=>loadAdditionalOptions,
    "mergeRequirements",
    ()=>mergeRequirements,
    "restoreAdditionalRequirements",
    ()=>restoreAdditionalRequirements
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/mongodb.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/inventory-item.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/prepared-stock.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$ingredient$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/prepared-ingredient.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$prepared$2d$ingredient$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/prepared-ingredient.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$inventory$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/inventory.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$quantity$2d$format$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/quantity-format.ts [app-rsc] (ecmascript)");
;
;
;
;
;
;
;
async function loadAdditionalOptions(accountId, branchId) {
    await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
    const [rawItems, preparedStocks, preparedIngredients] = await Promise.all([
        __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryItem"].find({
            accountId,
            branchId,
            availableAsAdditional: true
        }).lean(),
        __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].find({
            accountId,
            branchId,
            availableAsAdditional: true
        }).lean(),
        __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$ingredient$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].find({
            accountId
        }).lean()
    ]);
    const ingredientById = new Map(preparedIngredients.map((i)=>[
            String(i._id),
            i
        ]));
    const options = [];
    const seenNames = new Set();
    for (const raw of rawItems){
        const name = String(raw.name || "").trim();
        if (!name || seenNames.has(name)) continue;
        seenNames.add(name);
        options.push({
            source: "raw",
            id: String(raw._id),
            name,
            price: Number(raw.costPerUsageUnit) || 0,
            usageUnit: String(raw.usageUnit || raw.stockUnit || ""),
            stockUnit: String(raw.stockUnit || raw.usageUnit || ""),
            conversionValue: Number(raw.conversionValue) || 1,
            availableQty: Math.max(0, Math.floor(Number(raw.usageQty) || 0))
        });
    }
    for (const stock of preparedStocks){
        const ingredient = ingredientById.get(String(stock.preparedIngredientId));
        const name = String(ingredient?.name || stock.name || "").trim();
        if (!name || seenNames.has(name)) continue;
        seenNames.add(name);
        options.push({
            source: "prepared",
            id: String(stock._id),
            name,
            price: ingredient ? (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$prepared$2d$ingredient$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["computePreparedCostPerUsageUnit"])(ingredient.price) : Number(stock.costPerUsageUnit) || 0,
            usageUnit: String(stock.usageUnit || ""),
            stockUnit: String(stock.stockUnit || stock.usageUnit || ""),
            conversionValue: Number(stock.conversionValue) || 1,
            availableQty: Math.max(0, Math.floor(Number(stock.usageQty) || 0))
        });
    }
    return options;
}
function additionalRequirementsFromItems(items) {
    const requirements = {};
    for (const item of items || []){
        const itemQty = Math.max(1, Math.floor(Number(item.quantity) || 1));
        for (const add of item.additionals || []){
            const name = String(add?.name || "").trim();
            if (!name) continue;
            const qty = Math.max(1, Math.floor(Number(add?.quantity) || 1));
            requirements[name] = (requirements[name] || 0) + qty * itemQty;
        }
    }
    return requirements;
}
function mergeRequirements(target, source) {
    for (const [name, qty] of Object.entries(source)){
        target[name] = (target[name] || 0) + qty;
    }
    return target;
}
async function deductOptionStock(option, accountId, amount, source) {
    if (option.source === "raw") {
        return (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$inventory$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["deductStockAtomic"])({
            itemId: option.id,
            accountId,
            amount,
            source
        });
    }
    const updated = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOneAndUpdate({
        _id: option.id,
        accountId,
        usageQty: {
            $gte: amount
        }
    }, {
        $inc: {
            usageQty: -amount
        }
    }, {
        new: true
    });
    if (!updated) return {
        success: false,
        message: "Stok tidak mencukupi"
    };
    const conversion = Number(updated.conversionValue) || 1;
    await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].updateOne({
        _id: updated._id
    }, {
        $set: {
            stockQty: (Number(updated.usageQty) || 0) / conversion
        }
    });
    return {
        success: true
    };
}
async function restoreOptionStock(option, accountId, amount, source) {
    if (option.source === "raw") {
        return (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$inventory$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["restoreStockAtomic"])({
            itemId: option.id,
            accountId,
            amount,
            source
        });
    }
    const updated = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOneAndUpdate({
        _id: option.id,
        accountId
    }, {
        $inc: {
            usageQty: amount
        }
    }, {
        new: true
    });
    if (updated) {
        const conversion = Number(updated.conversionValue) || 1;
        await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].updateOne({
            _id: updated._id
        }, {
            $set: {
                stockQty: (Number(updated.usageQty) || 0) / conversion
            }
        });
    }
    return {
        success: true
    };
}
async function deductAdditionalRequirements(accountId, branchId, requirements, source = "penjualan") {
    const options = await loadAdditionalOptions(accountId, branchId);
    const byName = new Map(options.map((o)=>[
            o.name,
            o
        ]));
    const deducted = [];
    for (const [name, amount] of Object.entries(requirements)){
        if (amount <= 0) continue;
        const option = byName.get(name);
        if (!option) {
            for (const d of deducted)await restoreOptionStock(d.option, accountId, d.amount, source);
            return {
                success: false,
                message: `Tambahan "${name}" tidak tersedia lagi.`
            };
        }
        const res = await deductOptionStock(option, accountId, amount, source);
        if (!res.success) {
            for (const d of deducted)await restoreOptionStock(d.option, accountId, d.amount, source);
            return {
                success: false,
                message: `Stok tambahan "${name}" tidak mencukupi (tersedia ${(0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$quantity$2d$format$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["formatQuantity"])(option.availableQty, option)}).`
            };
        }
        deducted.push({
            option,
            amount
        });
    }
    return {
        success: true
    };
}
async function restoreAdditionalRequirements(accountId, branchId, requirements, source) {
    const options = await loadAdditionalOptions(accountId, branchId);
    const byName = new Map(options.map((o)=>[
            o.name,
            o
        ]));
    for (const [name, amount] of Object.entries(requirements)){
        if (amount <= 0) continue;
        const option = byName.get(name);
        if (!option) continue;
        await restoreOptionStock(option, accountId, amount, source);
    }
}
}),
"[project]/model/tax.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>__TURBOPACK__default__export__
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const TaxSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    percentage: {
        type: Number,
        required: true,
        min: 0
    }
}, {
    timestamps: true
});
TaxSchema.index({
    accountId: 1,
    name: 1
}, {
    unique: true
});
const __TURBOPACK__default__export__ = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].Tax || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("Tax", TaxSchema);
}),
"[project]/model/order-settings.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>__TURBOPACK__default__export__
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const ServiceChargeSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    name: {
        type: String,
        required: true,
        trim: true
    },
    percentage: {
        type: Number,
        required: true,
        min: 0
    }
}, {
    _id: true
});
const OrderSettingsSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    branchId: {
        type: String,
        required: true,
        trim: true
    },
    takeAway: {
        enabled: {
            type: Boolean,
            default: true
        },
        serviceCharges: {
            type: [
                ServiceChargeSchema
            ],
            default: []
        }
    },
    dineIn: {
        enabled: {
            type: Boolean,
            default: true
        },
        serviceCharges: {
            type: [
                ServiceChargeSchema
            ],
            default: []
        }
    }
}, {
    timestamps: true
});
OrderSettingsSchema.index({
    accountId: 1,
    branchId: 1
}, {
    unique: true
});
const __TURBOPACK__default__export__ = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].OrderSettings || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("OrderSettings", OrderSettingsSchema);
}),
"[project]/model/promotion.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>__TURBOPACK__default__export__
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const PromotionSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    branchId: {
        type: String,
        required: true,
        trim: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ""
    },
    code: {
        type: String,
        default: "",
        trim: true
    },
    discountType: {
        type: String,
        enum: [
            "percentage",
            "fixed_amount"
        ],
        required: true
    },
    discountValue: {
        type: Number,
        required: true,
        min: 0
    },
    applyTo: {
        type: String,
        enum: [
            "entire_bill",
            "specific_items"
        ],
        required: true
    },
    eligibleItems: {
        type: [
            String
        ],
        default: []
    },
    minPurchaseAmount: {
        type: Number,
        default: 0
    },
    maxDiscountAmount: {
        type: Number,
        default: 0
    },
    startDate: {
        type: Date,
        default: null
    },
    endDate: {
        type: Date,
        default: null
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});
PromotionSchema.index({
    accountId: 1,
    branchId: 1,
    isActive: 1
});
PromotionSchema.index({
    accountId: 1,
    branchId: 1,
    code: 1
});
const __TURBOPACK__default__export__ = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].Promotion || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("Promotion", PromotionSchema);
}),
"[project]/lib/pricing.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "computeTotals",
    ()=>computeTotals,
    "outstandingAmount",
    ()=>outstandingAmount
]);
const round = (value)=>Math.round(value);
function computeTotals(input) {
    const { items, taxes, serviceCharges = [], promoDiscount = 0 } = input;
    const groups = new Map();
    let baseSubtotal = 0;
    let itemDiscountTotal = 0;
    for (const item of items){
        const additionalsTotal = (item.additionals || []).reduce((sum, add)=>sum + (add.price || 0), 0);
        const net = (item.price + additionalsTotal) * item.quantity - (item.discountAmount || 0);
        itemDiscountTotal += item.discountAmount || 0;
        baseSubtotal += net;
        const itemTaxes = item.taxes ?? taxes;
        const key = itemTaxes.map((t)=>`${t.name}|${t.percentage}`).join("||") || "__none__";
        let group = groups.get(key);
        if (!group) {
            group = {
                taxes: itemTaxes,
                exclusive: 0,
                inclusive: 0
            };
            groups.set(key, group);
        }
        if (item.taxIncluded) group.inclusive += net;
        else group.exclusive += net;
    }
    const afterPromo = Math.max(0, baseSubtotal - promoDiscount);
    const ratio = baseSubtotal > 0 ? afterPromo / baseSubtotal : 0;
    const serviceLines = serviceCharges.map((charge)=>({
            name: charge.name,
            percentage: charge.percentage,
            amount: round(afterPromo * (charge.percentage / 100))
        }));
    const serviceTotal = serviceLines.reduce((sum, line)=>sum + line.amount, 0);
    // Service charge ditambahkan, jadi masuk ke dasar pajak yang tidak inklusif.
    // Dibagi proporsional ke setiap kelompok pajak sesuai porsinya.
    const taxLines = [];
    const taxIndexByName = new Map();
    let addedTaxTotal = 0;
    for (const group of groups.values()){
        const groupTotal = group.exclusive + group.inclusive;
        const share = baseSubtotal > 0 ? groupTotal * ratio / baseSubtotal : 0;
        const taxableExclusive = group.exclusive * ratio + serviceTotal * share;
        let remainingInclusive = group.inclusive * ratio;
        for (const tax of group.taxes){
            const pct = tax.percentage;
            const added = round(taxableExclusive * (pct / 100));
            // Ekstraksi pajak dari harga yang sudah termasuk pajak (berurutan untuk multi-pajak).
            const extracted = pct > 0 ? Math.max(0, round(remainingInclusive - remainingInclusive * (100 / (100 + pct)))) : 0;
            remainingInclusive -= extracted;
            addedTaxTotal += added;
            const lineKey = `${tax.name}|${pct}`;
            const existingIndex = taxIndexByName.get(lineKey);
            if (existingIndex !== undefined) {
                taxLines[existingIndex].amount += added + extracted;
                taxLines[existingIndex].included = (taxLines[existingIndex].included || 0) + extracted;
            } else {
                taxIndexByName.set(lineKey, taxLines.length);
                taxLines.push({
                    name: tax.name,
                    percentage: pct,
                    amount: added + extracted,
                    included: extracted
                });
            }
        }
    }
    const exclusiveSubtotal = [
        ...groups.values()
    ].reduce((sum, g)=>sum + g.exclusive, 0);
    const inclusiveSubtotal = [
        ...groups.values()
    ].reduce((sum, g)=>sum + g.inclusive, 0);
    const totalDiscount = Math.min(baseSubtotal, itemDiscountTotal + promoDiscount);
    const grandTotal = afterPromo + serviceTotal + addedTaxTotal;
    return {
        baseSubtotal: round(baseSubtotal),
        exclusiveSubtotal: round(exclusiveSubtotal),
        inclusiveSubtotal: round(inclusiveSubtotal),
        serviceCharges: serviceLines,
        taxes: taxLines,
        totalDiscountAmount: round(totalDiscount),
        grandTotal: round(grandTotal)
    };
}
function outstandingAmount(totalAmount, payments) {
    const paid = payments.reduce((sum, p)=>sum + (p.amount || 0), 0);
    return Math.max(0, round(totalAmount - paid));
}
}),
"[project]/lib/order-pricing.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "priceOrderInput",
    ()=>priceOrderInput,
    "totalsForExistingItems",
    ()=>totalsForExistingItems
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/mongodb.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$menu$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/menu.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$menu$2d$order$2d$types$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/menu-order-types.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/additional-options.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$quantity$2d$format$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/quantity-format.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$tax$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/tax.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2d$settings$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/order-settings.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$promotion$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/promotion.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$pricing$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/pricing.ts [app-rsc] (ecmascript)");
;
;
;
;
;
;
;
;
;
const MAX_QTY_PER_LINE = 999;
function sanitizeQuantity(value) {
    const qty = Math.floor(Number(value));
    if (!Number.isFinite(qty) || qty < 1) throw new Error("Jumlah item tidak valid.");
    if (qty > MAX_QTY_PER_LINE) throw new Error(`Jumlah item maksimal ${MAX_QTY_PER_LINE} per baris.`);
    return qty;
}
async function priceOrderInput(params) {
    await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
    const { accountId, branchId } = params;
    if (!Array.isArray(params.items) || params.items.length === 0) {
        throw new Error("Pesanan harus berisi minimal satu item.");
    }
    if (params.items.length > 200) {
        throw new Error("Terlalu banyak baris item dalam satu pesanan.");
    }
    const menuIds = [
        ...new Set(params.items.map((i)=>String(i.menuId)))
    ];
    const menus = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$menu$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].find({
        _id: {
            $in: menuIds
        },
        accountId,
        branchId
    }).lean();
    const menuMap = new Map(menus.map((m)=>[
            String(m._id),
            m
        ]));
    const additionalOptions = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["loadAdditionalOptions"])(accountId, branchId);
    const additionalPriceByName = new Map();
    const additionalOptionByName = new Map(additionalOptions.map((add)=>[
            add.name,
            add
        ]));
    for (const add of additionalOptions){
        additionalPriceByName.set(add.name, add.price);
    }
    const dbTaxes = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$tax$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].find({
        accountId
    }).lean();
    const allTaxes = dbTaxes.map((tax)=>({
            name: tax.name,
            percentage: tax.percentage
        }));
    // Pajak per menu:
    // - Menu taxIncluded: harga sudah termasuk pajak, tidak ada pajak yang
    //   dikenakan/ditampilkan lagi (total hanya bertambah biaya layanan).
    // - Menu biasa: taxIds tidak ada/null = semua pajak akun (perilaku lama),
    //   array kosong = tanpa pajak, array berisi id = hanya pajak terpilih.
    const menuTaxCache = new Map();
    const resolveMenuTaxes = (menu)=>{
        const key = String(menu._id);
        const cached = menuTaxCache.get(key);
        if (cached) return cached;
        const taxIds = menu.taxIds;
        let resolved;
        if (menu.taxIncluded === true) {
            resolved = [];
        } else if (taxIds === undefined || taxIds === null) {
            resolved = allTaxes;
        } else if (Array.isArray(taxIds) && taxIds.length > 0) {
            const idSet = new Set(taxIds.map(String));
            resolved = dbTaxes.filter((t)=>idSet.has(String(t._id))).map((t)=>({
                    name: t.name,
                    percentage: t.percentage
                }));
        } else {
            resolved = [];
        }
        menuTaxCache.set(key, resolved);
        return resolved;
    };
    const pricedItems = params.items.map((raw, index)=>{
        const menu = menuMap.get(String(raw.menuId));
        if (!menu) {
            throw new Error(`Menu pada baris ${index + 1} tidak ditemukan di cabang ini.`);
        }
        if (menu.isAvailable === false) {
            throw new Error(`Menu "${menu.name}" sedang tidak tersedia.`);
        }
        if (!(0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$menu$2d$order$2d$types$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["menuAllowsOrderType"])(menu, params.orderType)) {
            throw new Error(`Menu "${menu.name}" hanya tersedia untuk ${(0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$menu$2d$order$2d$types$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["allowedOrderTypesLabel"])(menu.allowedOrderTypes)}.`);
        }
        const quantity = sanitizeQuantity(raw.quantity);
        const seat = Math.max(1, Math.floor(Number(raw.seat) || 1));
        const additionals = (raw.additionals || []).map((add)=>{
            const price = additionalPriceByName.get(add.name);
            if (price === undefined) {
                throw new Error(`Tambahan "${add.name}" untuk menu "${menu.name}" tidak valid.`);
            }
            const rawQty = Math.floor(Number(add.quantity ?? 1));
            const addQty = Number.isFinite(rawQty) ? Math.min(99, Math.max(1, rawQty)) : 1;
            const option = additionalOptionByName.get(add.name);
            return {
                name: add.name,
                price: price * addQty,
                unitPrice: price,
                quantity: addQty,
                ...option ? {
                    usageUnit: option.usageUnit,
                    stockUnit: option.stockUnit,
                    conversionValue: option.conversionValue
                } : {}
            };
        });
        return {
            menuId: String(menu._id),
            menuName: menu.name,
            seat,
            quantity,
            paidQuantity: 0,
            price: menu.price,
            notes: String(raw.notes || "").slice(0, 500),
            discountAmount: 0,
            additionals,
            status: raw.status || "pending",
            kitchenStation: menu.kitchenStation || "",
            taxIncluded: menu.taxIncluded === true,
            taxes: resolveMenuTaxes(menu)
        };
    });
    // Diskon per baris: hanya boleh sebesar nilai baris itu sendiri.
    const additionalUsage = new Map();
    for (const priced of pricedItems){
        for (const add of priced.additionals){
            const used = (additionalUsage.get(add.name) || 0) + add.quantity * priced.quantity;
            additionalUsage.set(add.name, used);
            const option = additionalOptionByName.get(add.name);
            if (option && used > option.availableQty) {
                throw new Error(`Stok tambahan "${add.name}" tidak mencukupi (tersedia ${(0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$quantity$2d$format$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["formatQuantity"])(option.availableQty, option)}).`);
            }
        }
    }
    for (const priced of pricedItems){
        const requested = params.itemDiscounts?.find((d)=>d.menuId === priced.menuId && d.seat === priced.seat);
        if (!requested) continue;
        const lineTotal = (priced.price + priced.additionals.reduce((sum, add)=>sum + add.price, 0)) * priced.quantity;
        priced.discountAmount = Math.max(0, Math.min(Math.round(Number(requested.discountAmount) || 0), lineTotal));
    }
    const settings = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2d$settings$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
        accountId,
        branchId
    }).lean();
    const serviceCharges = (params.orderType === "take-away" ? settings?.takeAway?.serviceCharges || [] : settings?.dineIn?.serviceCharges || []).map((c)=>({
            name: c.name,
            percentage: c.percentage
        }));
    const baseTotals = (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$pricing$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["computeTotals"])({
        items: pricedItems,
        taxes: [],
        serviceCharges: []
    });
    let promoDiscount = 0;
    const appliedPromotions = [];
    if (params.promoId) {
        const promo = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$promotion$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            _id: params.promoId,
            accountId,
            branchId,
            isActive: true
        }).lean();
        if (!promo) throw new Error("Promosi tidak ditemukan atau tidak aktif.");
        const now = new Date();
        if (promo.startDate && new Date(promo.startDate) > now) throw new Error("Promosi belum berlaku.");
        if (promo.endDate && new Date(promo.endDate) < now) throw new Error("Promosi sudah berakhir.");
        if (baseTotals.baseSubtotal < (promo.minPurchaseAmount || 0)) {
            throw new Error("Belanja belum memenuhi syarat minimum promosi.");
        }
        if (promo.applyTo === "specific_items") {
            const eligible = new Set((promo.eligibleItems || []).map(String));
            const eligibleSubtotal = pricedItems.filter((item)=>eligible.has(item.menuId)).reduce((sum, item)=>{
                const addTotal = item.additionals.reduce((a, x)=>a + x.price, 0);
                return sum + (item.price + addTotal) * item.quantity - item.discountAmount;
            }, 0);
            if (eligibleSubtotal <= 0) throw new Error("Tidak ada item yang memenuhi syarat promosi.");
            promoDiscount = promo.discountType === "percentage" ? eligibleSubtotal * (promo.discountValue / 100) : promo.discountValue;
        } else {
            promoDiscount = promo.discountType === "percentage" ? baseTotals.baseSubtotal * (promo.discountValue / 100) : promo.discountValue;
        }
        if (promo.maxDiscountAmount && promoDiscount > promo.maxDiscountAmount) {
            promoDiscount = promo.maxDiscountAmount;
        }
        promoDiscount = Math.max(0, Math.min(Math.round(promoDiscount), baseTotals.baseSubtotal));
        appliedPromotions.push({
            promotionId: String(promo._id),
            name: promo.name,
            type: promo.discountType,
            value: promo.discountValue,
            amountDeducted: promoDiscount
        });
    }
    const totals = (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$pricing$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["computeTotals"])({
        items: pricedItems,
        taxes: allTaxes,
        serviceCharges,
        promoDiscount
    });
    return {
        items: pricedItems,
        subtotal: totals.baseSubtotal,
        totalDiscountAmount: totals.totalDiscountAmount,
        taxes: totals.taxes,
        serviceCharges: totals.serviceCharges,
        totalAmount: totals.grandTotal,
        appliedPromotions
    };
}
function totalsForExistingItems(params) {
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$pricing$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["computeTotals"])({
        items: params.items,
        taxes: params.taxes,
        serviceCharges: params.serviceCharges,
        promoDiscount: params.promoDiscount || 0
    });
}
}),
"[externals]/stream [external] (stream, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("stream", () => require("stream"));

module.exports = mod;
}),
"[externals]/http [external] (http, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("http", () => require("http"));

module.exports = mod;
}),
"[externals]/https [external] (https, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("https", () => require("https"));

module.exports = mod;
}),
"[externals]/url [external] (url, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("url", () => require("url"));

module.exports = mod;
}),
"[externals]/fs [external] (fs, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("fs", () => require("fs"));

module.exports = mod;
}),
"[externals]/crypto [external] (crypto, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("crypto", () => require("crypto"));

module.exports = mod;
}),
"[externals]/net [external] (net, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("net", () => require("net"));

module.exports = mod;
}),
"[externals]/tls [external] (tls, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("tls", () => require("tls"));

module.exports = mod;
}),
"[externals]/assert [external] (assert, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("assert", () => require("assert"));

module.exports = mod;
}),
"[externals]/tty [external] (tty, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("tty", () => require("tty"));

module.exports = mod;
}),
"[externals]/os [external] (os, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("os", () => require("os"));

module.exports = mod;
}),
"[externals]/events [external] (events, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("events", () => require("events"));

module.exports = mod;
}),
"[externals]/http2 [external] (http2, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("http2", () => require("http2"));

module.exports = mod;
}),
"[externals]/zlib [external] (zlib, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("zlib", () => require("zlib"));

module.exports = mod;
}),
"[externals]/querystring [external] (querystring, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("querystring", () => require("querystring"));

module.exports = mod;
}),
"[project]/app/actions/midtrans.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

/* __next_internal_action_entry_do_not_use__ [{"4027645c4742d92c12c1fe7ebc259beb9e27925ff6":"createSnapToken","40326739d544a3f9406d3e68905c43f83a6e115ba3":"refundMidtransTransaction"},"",""] */ __turbopack_context__.s([
    "createSnapToken",
    ()=>createSnapToken,
    "refundMidtransTransaction",
    ()=>refundMidtransTransaction
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/build/webpack/loaders/next-flight-loader/server-reference.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$midtrans$2d$client$2f$index$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/midtrans-client/index.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$action$2d$validate$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/build/webpack/loaders/next-flight-loader/action-validate.js [app-rsc] (ecmascript)");
;
;
const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
const snap = new __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$midtrans$2d$client$2f$index$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].Snap({
    isProduction,
    serverKey: process.env.MIDTRANS_SERVER_KEY || "",
    clientKey: process.env.MIDTRANS_CLIENT_KEY || ""
});
const core = new __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$midtrans$2d$client$2f$index$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].CoreApi({
    isProduction,
    serverKey: process.env.MIDTRANS_SERVER_KEY || "",
    clientKey: process.env.MIDTRANS_CLIENT_KEY || ""
});
async function createSnapToken(payload) {
    try {
        const { orderId, grossAmount, itemDetails, customerName, customerEmail } = payload;
        const parameter = {
            transaction_details: {
                order_id: orderId,
                gross_amount: Math.round(grossAmount)
            },
            item_details: itemDetails.map((item)=>({
                    id: item.id,
                    price: Math.round(item.price),
                    quantity: item.quantity,
                    name: item.name.substring(0, 50)
                })),
            customer_details: {
                first_name: customerName || "Guest",
                email: customerEmail || "guest@lerynpos.id"
            }
        };
        const transaction = await snap.createTransaction(parameter);
        return {
            success: true,
            token: transaction.token,
            redirectUrl: transaction.redirect_url
        };
    } catch (error) {
        console.error("[Midtrans] createSnapToken error:", error?.message);
        return {
            success: false,
            token: null,
            redirectUrl: null,
            message: error?.message || "Gagal membuat transaksi Midtrans"
        };
    }
}
async function refundMidtransTransaction(params) {
    const { midtransOrderId, amount, reason } = params;
    if (!midtransOrderId) {
        return {
            success: false,
            message: "Transaksi Midtrans untuk pesanan ini tidak ditemukan."
        };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
        return {
            success: false,
            message: "Jumlah refund tidak valid."
        };
    }
    if (!process.env.MIDTRANS_SERVER_KEY) {
        return {
            success: false,
            message: "MIDTRANS_SERVER_KEY belum diset; refund non-tunai tidak dapat diproses."
        };
    }
    try {
        const response = await core.transaction.refund(midtransOrderId, {
            refund_key: `${midtransOrderId}-${Date.now()}`,
            amount: Math.round(amount),
            reason: reason.substring(0, 200)
        });
        return {
            success: true,
            refundKey: response?.refund_key || response?.refund_id || ""
        };
    } catch (error) {
        const detail = error?.ApiResponse?.status_message || error?.message || "Gagal memproses refund ke Midtrans";
        console.error("[Midtrans] refund error:", detail);
        return {
            success: false,
            message: detail
        };
    }
}
;
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$action$2d$validate$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["ensureServerEntryExports"])([
    createSnapToken,
    refundMidtransTransaction
]);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(createSnapToken, "4027645c4742d92c12c1fe7ebc259beb9e27925ff6", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(refundMidtransTransaction, "40326739d544a3f9406d3e68905c43f83a6e115ba3", null);
}),
"[project]/model/role.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "role",
    ()=>role
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const RoleSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    name: {
        type: String,
        required: true
    },
    permissions: {
        type: [
            __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"].Types.ObjectId
        ],
        required: true,
        default: []
    },
    accessType: {
        type: String,
        enum: [
            "kasir",
            "dapur",
            "waitress"
        ],
        default: "kasir"
    },
    // Kapabilitas yang benar-benar ditegakkan server action.
    // Tidak diisi (undefined) = pakai default sesuai accessType.
    capabilities: {
        type: [
            String
        ],
        default: undefined
    }
}, {
    timestamps: true
});
RoleSchema.index({
    accountId: 1,
    name: 1
});
const role = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].Role || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("Role", RoleSchema);
;
}),
"[project]/lib/staff-capabilities.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

/**
 * Daftar kapabilitas staff yang aman diimpor komponen klien
 * (tanpa dependensi server seperti mongodb/session).
 */ __turbopack_context__.s([
    "ALL_CAPABILITY_IDS",
    ()=>ALL_CAPABILITY_IDS,
    "DEFAULT_CAPABILITIES",
    ()=>DEFAULT_CAPABILITIES,
    "STAFF_CAPABILITIES",
    ()=>STAFF_CAPABILITIES
]);
const STAFF_CAPABILITIES = [
    {
        id: "void_order",
        label: "Batalkan pesanan",
        description: "Void pesanan yang sudah aktif atau sudah dibayar."
    },
    {
        id: "refund_order",
        label: "Refund pesanan",
        description: "Mengembalikan uang untuk pesanan yang sudah selesai."
    },
    {
        id: "apply_discount",
        label: "Beri diskon",
        description: "Diskon manual per item dan promo saat checkout."
    },
    {
        id: "manage_shift",
        label: "Kelola shift & kas",
        description: "Buka/tutup shift dan catat kas masuk/keluar."
    },
    {
        id: "view_report",
        label: "Lihat laporan",
        description: "Melihat laporan penjualan cabang."
    }
];
const DEFAULT_CAPABILITIES = {
    kasir: [
        "void_order",
        "refund_order",
        "apply_discount",
        "manage_shift"
    ],
    waitress: [
        "apply_discount"
    ],
    dapur: []
};
const ALL_CAPABILITY_IDS = STAFF_CAPABILITIES.map((c)=>c.id);
}),
"[project]/lib/staff-permission.ts [app-rsc] (ecmascript) <locals>", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "assertCapability",
    ()=>assertCapability,
    "getStaffActor",
    ()=>getStaffActor
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/mongodb.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$auth$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/auth.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$role$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/role.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$staff$2d$capabilities$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/staff-capabilities.ts [app-rsc] (ecmascript)");
;
;
;
;
;
function normalizeRoleCapabilities(raw) {
    if (!Array.isArray(raw)) return null;
    const valid = new Set(__TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$staff$2d$capabilities$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["STAFF_CAPABILITIES"].map((c)=>c.id));
    return raw.filter((c)=>valid.has(c));
}
async function getStaffActor() {
    const session = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$auth$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["getStaffSession"])();
    if (!session || !session.branchId) return null;
    await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
    const roleDoc = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$role$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["role"].findOne({
        accountId: session.accountId,
        name: session.role
    }).lean();
    const accessType = roleDoc?.accessType || "kasir";
    const stored = normalizeRoleCapabilities(roleDoc?.capabilities);
    const capabilities = stored ?? __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$staff$2d$capabilities$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["DEFAULT_CAPABILITIES"][accessType] ?? [];
    return {
        accountId: session.accountId,
        branchId: session.branchId,
        staffId: session.staffId || session.sub,
        role: session.role || "",
        capabilities
    };
}
async function assertCapability(capability) {
    const adminSession = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$auth$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["getAdminSession"])();
    if (adminSession) {
        const staff = await getStaffActor();
        return {
            ok: true,
            actor: staff || {
                accountId: adminSession.accountId || "",
                branchId: adminSession.branchId || "",
                staffId: adminSession.sub,
                role: "admin",
                capabilities: __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$staff$2d$capabilities$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["STAFF_CAPABILITIES"].map((c)=>c.id)
            }
        };
    }
    const actor = await getStaffActor();
    if (!actor) return {
        ok: false,
        message: "Sesi tidak valid."
    };
    if (!actor.capabilities.includes(capability)) {
        const label = __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$staff$2d$capabilities$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["STAFF_CAPABILITIES"].find((c)=>c.id === capability)?.label || capability;
        return {
            ok: false,
            message: `Akses ditolak: role "${actor.role}" tidak memiliki izin "${label}". Minta admin mengatur izin role.`
        };
    }
    return {
        ok: true,
        actor
    };
}
}),
"[project]/model/shift.js [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>__TURBOPACK__default__export__
]);
var __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__ = __turbopack_context__.i("[externals]/mongoose [external] (mongoose, cjs)");
;
const CashTransactionSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    type: {
        type: String,
        enum: [
            "in",
            "out"
        ],
        required: true
    },
    amount: {
        type: Number,
        required: true,
        min: 0
    },
    reason: {
        type: String,
        required: true
    },
    time: {
        type: Date,
        default: Date.now
    }
}, {
    _id: true
});
// Non-cash transactions (QRIS, transfer, debit, credit)
// Dicatat terpisah karena tidak masuk ke laci fisik
const NonCashTransactionSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    method: {
        type: String,
        required: true
    },
    amount: {
        type: Number,
        required: true,
        min: 0
    },
    orderId: {
        type: String,
        default: ""
    },
    time: {
        type: Date,
        default: Date.now
    }
}, {
    _id: true
});
const ShiftSchema = new __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["Schema"]({
    accountId: {
        type: String,
        required: true,
        trim: true
    },
    branchId: {
        type: String,
        required: true,
        trim: true
    },
    staffId: {
        type: String,
        required: true,
        trim: true
    },
    status: {
        type: String,
        enum: [
            "open",
            "closed"
        ],
        default: "open"
    },
    startingCash: {
        type: Number,
        default: 0
    },
    expectedCash: {
        type: Number,
        default: 0
    },
    actualCash: {
        type: Number,
        default: 0
    },
    difference: {
        type: Number,
        default: 0
    },
    cashDrawerTransactions: {
        type: [
            CashTransactionSchema
        ],
        default: []
    },
    nonCashTransactions: {
        type: [
            NonCashTransactionSchema
        ],
        default: []
    },
    openedAt: {
        type: Date,
        default: Date.now
    },
    closedAt: {
        type: Date,
        default: null
    },
    shiftSummary: {
        type: Object,
        default: null
    },
    orderCounter: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
});
ShiftSchema.index({
    accountId: 1,
    branchId: 1,
    staffId: 1,
    status: 1
});
const __TURBOPACK__default__export__ = __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["models"].Shift || (0, __TURBOPACK__imported__module__$5b$externals$5d2f$mongoose__$5b$external$5d$__$28$mongoose$2c$__cjs$29$__["model"])("Shift", ShiftSchema);
}),
"[project]/app/actions/staff-orders.ts [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

/* __next_internal_action_entry_do_not_use__ [{"4054134518160cd775391c3a671da214928243dbcf":"getOrderByIdAction","4065e267ab9ef506f775b4e0f1c07203e6a3adab82":"createDraftOrderAction","40821d1fc261531e28e2fb8afd5c3f4c0580c90d21":"initializeSeatPaymentsAction","40a330fe09f896eb0b8ca2b31cd6aea25677da45ff":"getActiveOrderForTableAction","602daef40c35daf988f7075b2175843217e3ade114":"updateDraftOrderAction","60467100fdc87736fe22aa409e21e51a5d81b9d005":"unmergeOrderAction","60670e29f063787b395f6c491a788c36a628d0438e":"mergeOrdersAction","609826bd9611c4c9e4c412954f77d4162a2d57c137":"voidOrderAction","705d08253fde92480016db918c2137ffd110263dcf":"activateOrderAction","70a41bdd8ed7d1edd72b3fa9c47431337fc491d69b":"refundOrderAction","70aa869ef249938d66d3e8f8278d9f0d78b981f7a2":"addItemsToActiveOrderAction","70c95c38d8459ea8303f9922b04f2a4d20655cdccb":"getOrdersAction","78fa8fea3885418bcc7b5c319ad7299df1aa1dde1c":"recordMidtransOrderIdAction"},"",""] */ __turbopack_context__.s([
    "activateOrderAction",
    ()=>activateOrderAction,
    "addItemsToActiveOrderAction",
    ()=>addItemsToActiveOrderAction,
    "createDraftOrderAction",
    ()=>createDraftOrderAction,
    "getActiveOrderForTableAction",
    ()=>getActiveOrderForTableAction,
    "getOrderByIdAction",
    ()=>getOrderByIdAction,
    "getOrdersAction",
    ()=>getOrdersAction,
    "initializeSeatPaymentsAction",
    ()=>initializeSeatPaymentsAction,
    "mergeOrdersAction",
    ()=>mergeOrdersAction,
    "recordMidtransOrderIdAction",
    ()=>recordMidtransOrderIdAction,
    "refundOrderAction",
    ()=>refundOrderAction,
    "unmergeOrderAction",
    ()=>unmergeOrderAction,
    "updateDraftOrderAction",
    ()=>updateDraftOrderAction,
    "voidOrderAction",
    ()=>voidOrderAction
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/build/webpack/loaders/next-flight-loader/server-reference.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/mongodb.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$auth$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/auth.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$split$2d$bill$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/split-bill.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/order.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$menu$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/menu.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$recipe$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/recipe.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/inventory-item.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/prepared-stock.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$table$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/table.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$inventory$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/inventory.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$order$2d$pricing$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/order-pricing.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$app$2f$actions$2f$midtrans$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/app/actions/midtrans.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$staff$2d$permission$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/lib/staff-permission.ts [app-rsc] (ecmascript) <locals>");
var __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$shift$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/model/shift.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/lib/additional-options.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$action$2d$validate$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/build/webpack/loaders/next-flight-loader/action-validate.js [app-rsc] (ecmascript)");
;
;
;
;
;
;
;
;
;
;
;
;
;
;
;
;
async function resolveRecipeIngredientStock(refId, accountId, branchId) {
    const invById = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryItem"].findOne({
        _id: refId,
        accountId
    }, {
        name: 1
    }).lean();
    if (invById) return {
        kind: "inventory",
        itemId: refId,
        name: invById.name
    };
    const invByPurchase = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$inventory$2d$item$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["inventoryItem"].findOne({
        purchaseItemId: refId,
        accountId,
        branchId
    }, {
        name: 1
    }).lean();
    if (invByPurchase) return {
        kind: "inventory",
        itemId: String(invByPurchase._id),
        name: invByPurchase.name
    };
    const prepared = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
        preparedIngredientId: refId,
        accountId,
        branchId
    }, {
        name: 1
    }).lean();
    if (prepared) return {
        kind: "prepared",
        stockId: String(prepared._id),
        name: prepared.name
    };
    return null;
}
async function deductResolvedStock(stock, accountId, amount, source = "penjualan") {
    if (stock.kind === "inventory") {
        return (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$inventory$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["deductStockAtomic"])({
            itemId: stock.itemId,
            accountId,
            amount,
            source
        });
    }
    const updated = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOneAndUpdate({
        _id: stock.stockId,
        accountId,
        usageQty: {
            $gte: amount
        }
    }, {
        $inc: {
            usageQty: -amount
        }
    }, {
        new: true
    });
    if (!updated) return {
        success: false,
        message: "Stok tidak mencukupi"
    };
    const conversion = Number(updated.conversionValue) || 1;
    await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].updateOne({
        _id: updated._id
    }, {
        $set: {
            stockQty: (Number(updated.usageQty) || 0) / conversion
        }
    });
    return {
        success: true
    };
}
async function restoreResolvedStock(stock, accountId, amount, source) {
    if (stock.kind === "inventory") {
        return (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$inventory$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["restoreStockAtomic"])({
            itemId: stock.itemId,
            accountId,
            amount,
            source
        });
    }
    const updated = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOneAndUpdate({
        _id: stock.stockId,
        accountId
    }, {
        $inc: {
            usageQty: amount
        }
    }, {
        new: true
    });
    if (updated) {
        const conversion = Number(updated.conversionValue) || 1;
        await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$prepared$2d$stock$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].updateOne({
            _id: updated._id
        }, {
            $set: {
                stockQty: (Number(updated.usageQty) || 0) / conversion
            }
        });
    }
    return {
        success: true
    };
}
async function getStaffContext() {
    const session = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$auth$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["getStaffSession"])();
    if (!session || !session.branchId) return null;
    return {
        staffId: session.sub,
        branchId: session.branchId,
        accountId: session.accountId
    };
}
async function getOrdersAction(accountId, branchId, status) {
    try {
        const scope = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$auth$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["resolveBranchAccess"])(accountId, branchId);
        if (!scope) return {
            success: false,
            message: "Sesi tidak valid untuk cabang ini.",
            data: []
        };
        accountId = scope.accountId;
        branchId = scope.branchId;
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        // Support fetching active + partially_paid in one call
        const statusQuery = status === "active" ? {
            $in: [
                "active",
                "partially_paid"
            ]
        } : status;
        const orders = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].find({
            accountId,
            branchId,
            status: statusQuery
        }).sort({
            createdAt: -1
        }).lean();
        return {
            success: true,
            data: JSON.parse(JSON.stringify(orders))
        };
    } catch (error) {
        return {
            success: false,
            message: error.message,
            data: []
        };
    }
}
async function createDraftOrderAction(data) {
    try {
        const session = await getStaffContext();
        if (!session) return {
            success: false,
            message: "Sesi tidak valid."
        };
        const accountId = session.accountId;
        const branchId = session.branchId;
        const staffId = session.staffId;
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        // ── Deduplication: jika clientOrderId dikirim dan sudah ada di DB, return existing order ──
        if (data.clientOrderId) {
            const existing = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
                clientOrderId: data.clientOrderId,
                accountId,
                branchId
            }).lean();
            if (existing) {
                return {
                    success: true,
                    data: JSON.parse(JSON.stringify(existing)),
                    deduplicated: true
                };
            }
        }
        // Harga & total SELALU dihitung ulang dari master menu.
        // Harga klien tidak dipercaya (data.items klien hanya menuId/qty/seat/tambahan/notes).
        let priced;
        try {
            const wantsDiscount = (data.items || []).some((item)=>(Number(item.discountAmount) || 0) > 0) || (data.appliedPromotions || []).length > 0;
            if (wantsDiscount) {
                const discountPermission = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$staff$2d$permission$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__["assertCapability"])("apply_discount");
                if (!discountPermission.ok) return {
                    success: false,
                    message: discountPermission.message
                };
            }
            priced = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$order$2d$pricing$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["priceOrderInput"])({
                accountId,
                branchId,
                items: data.items || [],
                orderType: data.orderType
            });
        } catch (pricingError) {
            return {
                success: false,
                message: pricingError.message
            };
        }
        // Shift wajib ada: pesanan tanpa shift membuat laporan kas dan nomor
        // antrean hilang. Jangan diam-diam menyimpan orderNumber kosong.
        let shiftIdToUse = data.shiftId || "";
        const activeShift = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$shift$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            ...shiftIdToUse ? {
                _id: shiftIdToUse
            } : {},
            accountId,
            branchId,
            status: "open"
        }).lean();
        if (!activeShift) {
            return {
                success: false,
                message: "Tidak ada shift kasir yang terbuka. Buka shift terlebih dahulu sebelum membuat pesanan."
            };
        }
        shiftIdToUse = activeShift._id.toString();
        const updatedShift = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$shift$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOneAndUpdate({
            _id: shiftIdToUse,
            status: "open"
        }, {
            $inc: {
                orderCounter: 1
            }
        }, {
            new: true
        } // kembalikan dokumen SETELAH diupdate
        );
        const generatedOrderNumber = (updatedShift?.orderCounter || 0).toString().padStart(3, "0");
        const newOrder = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].create({
            accountId,
            branchId,
            staffId,
            tableId: data.tableId || "",
            tableName: data.tableName || "",
            tableAreaId: data.tableAreaId || "",
            pax: data.pax || 1,
            orderType: data.orderType || "dine-in",
            items: priced.items,
            subtotal: priced.subtotal,
            totalDiscountAmount: priced.totalDiscountAmount,
            taxes: priced.taxes,
            serviceCharges: priced.serviceCharges,
            appliedPromotions: priced.appliedPromotions,
            totalAmount: priced.totalAmount,
            shiftId: shiftIdToUse,
            orderNumber: generatedOrderNumber,
            clientOrderId: data.clientOrderId || "",
            status: "draft"
        });
        return {
            success: true,
            data: JSON.parse(JSON.stringify(newOrder))
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
}
async function updateDraftOrderAction(orderId, data) {
    try {
        const session = await getStaffContext();
        if (!session) return {
            success: false,
            message: "Sesi tidak valid."
        };
        const { branchId, accountId } = session;
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        const order = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            _id: orderId,
            accountId,
            branchId,
            status: "draft"
        });
        if (!order) {
            return {
                success: false,
                message: "Pesanan draft tidak ditemukan atau sudah tidak berstatus draft."
            };
        }
        // Hitung ulang harga dari master menu; diskon manual dan promo dibawa
        // ulang lewat parameter tervalidasi, bukan dari angka klien.
        let priced;
        try {
            const wantsDiscount = (data.items || []).some((item)=>(Number(item.discountAmount) || 0) > 0);
            if (wantsDiscount) {
                const discountPermission = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$staff$2d$permission$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__["assertCapability"])("apply_discount");
                if (!discountPermission.ok) return {
                    success: false,
                    message: discountPermission.message
                };
            }
            priced = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$order$2d$pricing$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["priceOrderInput"])({
                accountId,
                branchId,
                items: data.items || [],
                orderType: order.orderType,
                itemDiscounts: (data.items || []).map((item)=>({
                        menuId: String(item.menuId),
                        seat: Math.max(1, Math.floor(Number(item.seat) || 1)),
                        discountAmount: Number(item.discountAmount) || 0
                    })),
                promoId: order.appliedPromotions?.[0]?.promotionId
            });
        } catch (pricingError) {
            return {
                success: false,
                message: pricingError.message
            };
        }
        order.items = priced.items;
        order.subtotal = priced.subtotal;
        order.totalDiscountAmount = priced.totalDiscountAmount;
        order.taxes = priced.taxes;
        order.serviceCharges = priced.serviceCharges;
        order.appliedPromotions = priced.appliedPromotions;
        order.totalAmount = priced.totalAmount;
        order.pax = data.pax || order.pax;
        await order.save();
        return {
            success: true,
            data: JSON.parse(JSON.stringify(order))
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
}
async function activateOrderAction(orderId, accountId, branchId) {
    try {
        const scope = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$auth$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["resolveBranchAccess"])(accountId, branchId);
        if (!scope) return {
            success: false,
            message: "Sesi tidak valid untuk cabang ini."
        };
        accountId = scope.accountId;
        branchId = scope.branchId;
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        // 1. Ambil order
        const order = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            _id: orderId,
            accountId,
            branchId,
            status: "draft"
        });
        if (!order) {
            return {
                success: false,
                message: "Pesanan draft tidak ditemukan atau sudah aktif."
            };
        }
        // 2. Kumpulkan kebutuhan stok bahan baku (inventory requirements)
        const inventoryRequirements = {};
        for (const item of order.items){
            const menu = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$menu$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
                _id: item.menuId,
                accountId,
                branchId
            }).lean();
            if (!menu) continue;
            const recipe = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$recipe$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
                _id: menu.recipeId,
                accountId
            }).lean();
            if (!recipe) continue;
            for (const ingredient of recipe.ingredients){
                const invId = ingredient.inventoryItemId.toString();
                const qtyNeeded = ingredient.quantity * item.quantity;
                inventoryRequirements[invId] = (inventoryRequirements[invId] || 0) + qtyNeeded;
            }
        }
        // 3. Potong stok secara ATOMIK, dengan kompensasi bila ada yang gagal.
        const deducted = [];
        for (const [invId, totalQtyNeeded] of Object.entries(inventoryRequirements)){
            const stock = await resolveRecipeIngredientStock(invId, accountId, branchId);
            if (!stock) {
                for (const d of deducted){
                    await restoreResolvedStock(d.stock, accountId, d.amount);
                }
                return {
                    success: false,
                    message: `Bahan resep '${invId}' tidak ditemukan di stok cabang ini.`
                };
            }
            const result = await deductResolvedStock(stock, accountId, Number(totalQtyNeeded));
            if (!result.success) {
                for (const d of deducted){
                    await restoreResolvedStock(d.stock, accountId, d.amount);
                }
                return {
                    success: false,
                    message: `Stok bahan baku '${stock.name || invId}' tidak mencukupi. (Butuh: ${totalQtyNeeded})`
                };
            }
            deducted.push({
                stock,
                amount: Number(totalQtyNeeded)
            });
        }
        const additionalRequirements = (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["additionalRequirementsFromItems"])(order.items);
        const additionalResult = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["deductAdditionalRequirements"])(accountId, branchId, additionalRequirements);
        if (!additionalResult.success) {
            for (const d of deducted){
                await restoreResolvedStock(d.stock, accountId, d.amount);
            }
            return {
                success: false,
                message: additionalResult.message
            };
        }
        // 5. Inisialisasi seatPayments jika belum ada
        if (order.seatPayments.length === 0 && order.pax > 0) {
            const seatNos = [
                ...new Set(order.items.map((i)=>i.seat || 1))
            ];
            let totalOrderSubtotal = 0;
            const seatSubtotals = {};
            seatNos.forEach((seatNo)=>{
                const seatItems = order.items.filter((i)=>(i.seat || 1) === seatNo);
                const sTotal = seatItems.reduce((acc, i)=>{
                    const additionalsTotal = (i.additionals || []).reduce((a, x)=>a + x.price, 0);
                    const itemDiscount = i.discountAmount || 0;
                    return acc + (i.price + additionalsTotal) * i.quantity - itemDiscount;
                }, 0);
                seatSubtotals[seatNo] = sTotal;
                totalOrderSubtotal += sTotal;
            });
            let remainingTotal = order.totalAmount;
            order.seatPayments = seatNos.map((seatNo, index)=>{
                let finalSeatAmount = 0;
                if (totalOrderSubtotal > 0) {
                    if (index === seatNos.length - 1) {
                        finalSeatAmount = remainingTotal;
                    } else {
                        const ratio = seatSubtotals[seatNo] / totalOrderSubtotal;
                        finalSeatAmount = Math.round(order.totalAmount * ratio);
                        remainingTotal -= finalSeatAmount;
                    }
                }
                return {
                    seatNo,
                    subtotal: finalSeatAmount,
                    status: "unpaid",
                    paidAmount: 0,
                    midtransOrderId: "",
                    paidAt: null
                };
            });
        }
        // 5b. Tandai meja terisi (hanya untuk dine-in dengan meja)
        if (order.tableId) {
            await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$table$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOneAndUpdate({
                _id: order.tableId,
                accountId,
                branchId
            }, {
                status: "occupied"
            });
        }
        // 6. Ubah status order menjadi active
        order.status = "active";
        order.paymentStatus = "unpaid";
        try {
            await order.save();
        } catch (saveError) {
            // Simpan gagal: kembalikan seluruh potongan stok agar tidak ada
            // stok yang hilang tanpa transaksi.
            for (const d of deducted){
                await restoreResolvedStock(d.stock, accountId, d.amount);
            }
            await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["restoreAdditionalRequirements"])(accountId, branchId, additionalRequirements);
            return {
                success: false,
                message: `Gagal mengaktifkan pesanan: ${saveError.message}`
            };
        }
        // 7. Menu yang bahannya habis otomatis tidak bisa dipesan lagi.
        try {
            await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$inventory$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["refreshMenuAvailability"])(accountId, branchId, deducted.filter((d)=>d.stock.kind === "inventory").map((d)=>d.stock.itemId));
        } catch (availabilityError) {
            console.error("Gagal memperbarui ketersediaan menu:", availabilityError);
        }
        return {
            success: true,
            message: "Pesanan berhasil diaktifkan dan stok telah dipotong."
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
}
async function addItemsToActiveOrderAction(orderId, rawItems, seat) {
    try {
        const session = await getStaffContext();
        if (!session) return {
            success: false,
            message: "Sesi tidak valid."
        };
        const { accountId, branchId } = session;
        if (!Array.isArray(rawItems) || rawItems.length === 0) {
            return {
                success: false,
                message: "Tidak ada item yang ditambahkan."
            };
        }
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        const order = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            _id: orderId,
            accountId,
            branchId,
            status: {
                $in: [
                    "active",
                    "partially_paid"
                ]
            }
        });
        if (!order) {
            return {
                success: false,
                message: "Pesanan aktif tidak ditemukan."
            };
        }
        if (order.paymentStatus === "paid") {
            return {
                success: false,
                message: "Pesanan sudah lunas dan tidak bisa ditambah."
            };
        }
        let priced;
        try {
            priced = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$order$2d$pricing$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["priceOrderInput"])({
                accountId,
                branchId,
                items: rawItems,
                orderType: order.orderType
            });
        } catch (pricingError) {
            return {
                success: false,
                message: pricingError.message
            };
        }
        const targetSeat = Math.max(1, Math.floor(Number(seat) || Math.max(...order.items.map((i)=>i.seat || 1), 1)));
        const newItems = priced.items.map((item)=>({
                ...item,
                seat: targetSeat,
                status: "pending"
            }));
        // Potong stok hanya untuk item yang baru ditambahkan.
        const requirements = {};
        for (const item of newItems){
            const menu = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$menu$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
                _id: item.menuId,
                accountId,
                branchId
            }).lean();
            if (!menu || !menu.recipeId) continue;
            const recipe = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$recipe$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
                _id: menu.recipeId,
                accountId
            }).lean();
            if (!recipe) continue;
            for (const ingredient of recipe.ingredients){
                const invId = ingredient.inventoryItemId.toString();
                requirements[invId] = (requirements[invId] || 0) + ingredient.quantity * item.quantity;
            }
        }
        const deducted = [];
        for (const [invId, amount] of Object.entries(requirements)){
            const stock = await resolveRecipeIngredientStock(invId, accountId, branchId);
            if (!stock) {
                for (const d of deducted){
                    await restoreResolvedStock(d.stock, accountId, d.amount);
                }
                return {
                    success: false,
                    message: `Bahan resep '${invId}' tidak ditemukan di stok cabang ini.`
                };
            }
            const result = await deductResolvedStock(stock, accountId, amount);
            if (!result.success) {
                for (const d of deducted){
                    await restoreResolvedStock(d.stock, accountId, d.amount);
                }
                return {
                    success: false,
                    message: `Stok bahan baku '${stock.name || invId}' tidak mencukupi.`
                };
            }
            deducted.push({
                stock,
                amount
            });
        }
        const additionalRequirements = (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["additionalRequirementsFromItems"])(newItems);
        const additionalResult = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["deductAdditionalRequirements"])(accountId, branchId, additionalRequirements);
        if (!additionalResult.success) {
            for (const d of deducted){
                await restoreResolvedStock(d.stock, accountId, d.amount);
            }
            return {
                success: false,
                message: additionalResult.message
            };
        }
        order.items = [
            ...order.items,
            ...newItems
        ];
        const promoDiscount = (order.appliedPromotions || []).reduce((sum, p)=>sum + (p.amountDeducted || 0), 0);
        const totals = (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$order$2d$pricing$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["totalsForExistingItems"])({
            items: order.items,
            taxes: order.taxes,
            serviceCharges: order.serviceCharges,
            promoDiscount
        });
        order.subtotal = totals.baseSubtotal;
        order.totalDiscountAmount = totals.totalDiscountAmount;
        order.taxes = totals.taxes;
        order.serviceCharges = totals.serviceCharges;
        order.totalAmount = totals.grandTotal;
        // Bagi ulang tagihan per seat. Seat yang sudah dibayar tidak diubah.
        const seats = [
            ...new Set(order.items.map((i)=>i.seat || 1))
        ].sort((a, b)=>a - b);
        const paidBySeat = new Map();
        for (const sp of order.seatPayments || []){
            if (sp.status === "paid") {
                paidBySeat.set(sp.seatNo, {
                    status: sp.status,
                    paidAmount: sp.paidAmount,
                    midtransOrderId: sp.midtransOrderId || "",
                    paidAt: sp.paidAt
                });
            }
        }
        const unpaidSeats = seats.filter((s)=>!paidBySeat.has(s));
        const paidTotal = [
            ...paidBySeat.values()
        ].reduce((sum, v)=>sum + v.paidAmount, 0);
        const remaining = Math.max(0, order.totalAmount - paidTotal);
        order.seatPayments = seats.map((seatNo)=>{
            const paid = paidBySeat.get(seatNo);
            if (paid) {
                return {
                    seatNo,
                    subtotal: paid.paidAmount,
                    ...paid
                };
            }
            const seatTotal = order.items.filter((i)=>(i.seat || 1) === seatNo).reduce((acc, i)=>{
                const addTotal = (i.additionals || []).reduce((a, x)=>a + x.price, 0);
                return acc + (i.price + addTotal) * i.quantity - (i.discountAmount || 0);
            }, 0);
            const seatSubtotalAll = order.items.reduce((acc, i)=>{
                const addTotal = (i.additionals || []).reduce((a, x)=>a + x.price, 0);
                return acc + (i.price + addTotal) * i.quantity - (i.discountAmount || 0);
            }, 0);
            const ratio = seatSubtotalAll > 0 ? seatTotal / seatSubtotalAll : 0;
            const amount = Math.round(order.totalAmount * ratio);
            return {
                seatNo,
                subtotal: amount,
                status: "unpaid",
                paidAmount: 0,
                midtransOrderId: "",
                paidAt: null
            };
        });
        // Selisih pembulatan dimasukkan ke seat belum-bayar terakhir.
        const assigned = order.seatPayments.reduce((sum, sp)=>sum + sp.subtotal, 0);
        if (unpaidSeats.length > 0 && assigned !== order.totalAmount) {
            const lastUnpaid = order.seatPayments.filter((sp)=>sp.status === "unpaid").pop();
            if (lastUnpaid) lastUnpaid.subtotal += order.totalAmount - assigned;
        }
        if (order.status === "partially_paid") {
            order.paymentStatus = "partial";
        }
        try {
            await order.save();
        } catch (saveError) {
            for (const d of deducted){
                await restoreResolvedStock(d.stock, accountId, d.amount);
            }
            await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["restoreAdditionalRequirements"])(accountId, branchId, additionalRequirements);
            return {
                success: false,
                message: `Gagal menambah item: ${saveError.message}`
            };
        }
        try {
            await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$inventory$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["refreshMenuAvailability"])(accountId, branchId, deducted.filter((d)=>d.stock.kind === "inventory").map((d)=>d.stock.itemId));
        } catch (availabilityError) {
            console.error("Gagal memperbarui ketersediaan menu:", availabilityError);
        }
        return {
            success: true,
            data: JSON.parse(JSON.stringify(order))
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
}
async function initializeSeatPaymentsAction(orderId) {
    try {
        const session = await getStaffContext();
        if (!session) return {
            success: false,
            message: "Sesi tidak valid."
        };
        const { branchId, accountId } = session;
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        const order = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            _id: orderId,
            accountId,
            branchId
        });
        if (!order) return {
            success: false,
            message: "Order tidak ditemukan"
        };
        if (order.seatPayments.length > 0) {
            return {
                success: true,
                data: JSON.parse(JSON.stringify(order.seatPayments))
            };
        }
        const seatNos = [
            ...new Set(order.items.map((i)=>i.seat || 1))
        ];
        const allocations = (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$split$2d$bill$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["allocateSeatPayments"])(seatNos.map((seatNo)=>{
            const seatItems = order.items.filter((i)=>(i.seat || 1) === seatNo);
            const rawSubtotal = seatItems.reduce((acc, i)=>{
                const additionalsTotal = (i.additionals || []).reduce((a, x)=>a + x.price, 0);
                return acc + (i.price + additionalsTotal) * i.quantity - (i.discountAmount || 0);
            }, 0);
            return {
                seatNo,
                rawSubtotal
            };
        }), order.totalAmount);
        order.seatPayments = allocations.map((seat)=>({
                seatNo: seat.seatNo,
                subtotal: seat.subtotal,
                status: seat.status,
                paidAmount: seat.paidAmount,
                midtransOrderId: "",
                paidAt: null
            }));
        await order.save();
        return {
            success: true,
            data: JSON.parse(JSON.stringify(order.seatPayments))
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
}
async function recordMidtransOrderIdAction(orderId, mode, midtransOrderId, seatNos) {
    try {
        const session = await getStaffContext();
        if (!session) return {
            success: false,
            message: "Sesi tidak valid."
        };
        const { branchId, accountId } = session;
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        const order = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            _id: orderId,
            accountId,
            branchId
        });
        if (!order) return {
            success: false,
            message: "Order tidak ditemukan"
        };
        if (mode === "all") {
            order.seatPayments.forEach((sp)=>{
                sp.midtransOrderId = midtransOrderId;
            });
        } else if (mode === "split" && seatNos) {
            order.seatPayments.forEach((sp)=>{
                if (seatNos.includes(sp.seatNo)) {
                    sp.midtransOrderId = midtransOrderId;
                }
            });
        }
        await order.save();
        return {
            success: true
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
}
async function voidOrderAction(orderId, voidReason) {
    try {
        const permission = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$staff$2d$permission$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__["assertCapability"])("void_order");
        if (!permission.ok) return {
            success: false,
            message: permission.message
        };
        const session = await getStaffContext();
        if (!session) return {
            success: false,
            message: "Sesi tidak valid."
        };
        const { staffId, branchId, accountId } = session;
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        const order = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            _id: orderId,
            accountId,
            branchId
        });
        if (!order) return {
            success: false,
            message: "Pesanan tidak ditemukan."
        };
        if (order.status !== "active" && order.status !== "partially_paid" && order.status !== "draft") {
            return {
                success: false,
                message: "Hanya pesanan draft, aktif, atau sebagian dibayar yang dapat dibatalkan."
            };
        }
        if (order.status === "active" || order.status === "partially_paid") {
            for (const item of order.items){
                const menu = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$menu$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
                    _id: item.menuId,
                    accountId,
                    branchId
                }).lean();
                if (!menu) continue;
                const recipe = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$recipe$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
                    _id: menu.recipeId,
                    accountId
                }).lean();
                if (!recipe) continue;
                const itemRequirements = {};
                for (const ingredient of recipe.ingredients){
                    const invId = ingredient.inventoryItemId.toString();
                    const qtyNeeded = ingredient.quantity * item.quantity;
                    itemRequirements[invId] = (itemRequirements[invId] || 0) + qtyNeeded;
                }
                const isPreparingOrReady = item.status === "preparing" || item.status === "ready" || item.status === "served";
                for (const [invId, totalQtyNeeded] of Object.entries(itemRequirements)){
                    const stock = await resolveRecipeIngredientStock(invId, accountId, branchId);
                    if (!stock) continue;
                    const amount = Number(totalQtyNeeded);
                    if (!isPreparingOrReady) {
                        // Jika belum dimasak (pending), kembalikan ke stok murni
                        await restoreResolvedStock(stock, accountId, amount, "void - dikembalikan");
                    } else {
                        // Jika sudah/sedang dimasak, catat sebagai waste by cancel.
                        // Karena saat aktif sudah dicatat sebagai pengeluaran (penjualan),
                        // kita harus kembalikan dulu (koreksi), lalu keluarkan lagi sebagai waste.
                        await restoreResolvedStock(stock, accountId, amount, "koreksi batal pesanan");
                        await deductResolvedStock(stock, accountId, amount, "pembatalan");
                    }
                }
                const addRequirements = (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["additionalRequirementsFromItems"])([
                    item
                ]);
                if (Object.keys(addRequirements).length > 0) {
                    if (!isPreparingOrReady) {
                        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["restoreAdditionalRequirements"])(accountId, branchId, addRequirements, "void - dikembalikan");
                    } else {
                        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["restoreAdditionalRequirements"])(accountId, branchId, addRequirements, "koreksi batal pesanan");
                        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$additional$2d$options$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["deductAdditionalRequirements"])(accountId, branchId, addRequirements, "pembatalan");
                    }
                }
            }
        }
        for (const item of order.items){
            const isPreparingOrReady = item.status === "preparing" || item.status === "ready" || item.status === "served";
            const inventoryAction = order.status === "active" || order.status === "partially_paid" ? isPreparingOrReady ? "waste" : "return" : "none";
            order.voidedItems.push({
                menuId: item.menuId,
                menuName: item.menuName,
                quantity: item.quantity,
                price: item.price,
                voidReason,
                voidedBy: staffId,
                voidedAt: new Date(),
                inventoryAction
            });
        }
        const paidCash = order.payments.filter((p)=>p.method === "cash").reduce((sum, p)=>sum + (p.amount || 0), 0);
        // 1) Refund non-tunai dulu lewat Midtrans. Kalau gagal, pesanan tidak
        // dibatalkan supaya tidak ada uang pelanggan yang "hilang" tanpa jejak.
        if (order.refunds.length === 0) {
            const nonCashPayments = order.payments.filter((p)=>p.method !== "cash" && (p.amount || 0) > 0);
            for (const payment of nonCashPayments){
                const seatRef = order.seatPayments.find((sp)=>sp.midtransOrderId)?.midtransOrderId || "";
                const reference = payment.referenceId || seatRef;
                const result = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$app$2f$actions$2f$midtrans$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["refundMidtransTransaction"])({
                    midtransOrderId: reference,
                    amount: payment.amount,
                    reason: `Pembatalan pesanan: ${voidReason}`
                });
                if (!result.success) {
                    return {
                        success: false,
                        message: `Refund non-tunai (${payment.method}) gagal: ${result.message}. Pesanan belum dibatalkan.`
                    };
                }
                order.refunds.push({
                    amount: payment.amount,
                    reason: `Pembatalan pesanan: ${voidReason}`,
                    refundedBy: staffId,
                    refundMethod: payment.method,
                    refundedAt: new Date()
                });
            }
        }
        // 2) Refund tunai lewat laci kas shift yang sedang terbuka.
        if (paidCash > 0) {
            const shift = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$shift$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
                accountId,
                branchId,
                staffId,
                status: "open"
            });
            if (!shift) {
                return {
                    success: false,
                    message: "Tidak bisa membatalkan pesanan yang sudah dibayar tanpa shift kasir terbuka untuk pengembalian uang."
                };
            }
            shift.cashDrawerTransactions.push({
                type: "out",
                amount: paidCash,
                reason: `Pembatalan Order #${order._id.toString().slice(-6).toUpperCase()} - ${voidReason}`
            });
            shift.expectedCash -= paidCash;
            await shift.save();
            order.refunds.push({
                amount: paidCash,
                reason: `Pembatalan pesanan: ${voidReason}`,
                refundedBy: staffId,
                refundMethod: "cash",
                refundedAt: new Date()
            });
        }
        order.items = [];
        order.status = "voided";
        order.paymentStatus = order.payments.length > 0 ? "refunded" : "unpaid";
        order.subtotal = 0;
        order.totalAmount = 0;
        order.seatPayments = [];
        if (order.tableId) {
            await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$table$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOneAndUpdate({
                _id: order.tableId,
                accountId,
                branchId
            }, {
                status: "available"
            });
        }
        await order.save();
        return {
            success: true,
            message: "Pesanan berhasil dibatalkan."
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
}
async function refundOrderAction(orderId, reason, requestedAmount) {
    try {
        const permission = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$staff$2d$permission$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__["assertCapability"])("refund_order");
        if (!permission.ok) return {
            success: false,
            message: permission.message
        };
        const session = await getStaffContext();
        if (!session) return {
            success: false,
            message: "Sesi tidak valid."
        };
        const { staffId, branchId, accountId } = session;
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        const order = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            _id: orderId,
            accountId,
            branchId
        });
        if (!order) return {
            success: false,
            message: "Pesanan tidak ditemukan."
        };
        if (order.status !== "completed" && order.status !== "refunded") {
            return {
                success: false,
                message: "Hanya pesanan yang sudah selesai yang dapat direfund."
            };
        }
        const paidCash = order.payments.filter((p)=>p.method === "cash").reduce((sum, p)=>sum + (p.amount || 0), 0);
        const paidNonCash = order.payments.filter((p)=>p.method !== "cash").reduce((sum, p)=>sum + (p.amount || 0), 0);
        const cashRefunded = order.refunds.filter((r)=>(r.refundMethod || "cash") === "cash").reduce((sum, r)=>sum + (r.amount || 0), 0);
        const nonCashRefunded = order.refunds.filter((r)=>(r.refundMethod || "cash") !== "cash").reduce((sum, r)=>sum + (r.amount || 0), 0);
        const remainingCash = Math.max(0, paidCash - cashRefunded);
        const remainingNonCash = Math.max(0, paidNonCash - nonCashRefunded);
        const available = remainingCash + remainingNonCash;
        if (available <= 0) {
            return {
                success: false,
                message: "Pesanan ini sudah direfund seluruhnya."
            };
        }
        // Jumlah refund tidak boleh melebihi uang yang benar-benar diterima.
        const amount = requestedAmount && requestedAmount > 0 ? Math.min(Math.round(requestedAmount), available) : available;
        const cashPortion = Math.min(amount, remainingCash);
        const nonCashPortion = amount - cashPortion;
        // 1) Non-tunai dikembalikan ke metode asalnya lewat Midtrans.
        if (nonCashPortion > 0) {
            const seatRef = order.seatPayments.find((sp)=>sp.midtransOrderId)?.midtransOrderId || "";
            let remainingToRefund = nonCashPortion;
            for (const payment of order.payments.filter((p)=>p.method !== "cash" && (p.amount || 0) > 0)){
                if (remainingToRefund <= 0) break;
                const take = Math.min(payment.amount, remainingToRefund);
                const result = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$app$2f$actions$2f$midtrans$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["refundMidtransTransaction"])({
                    midtransOrderId: payment.referenceId || seatRef,
                    amount: take,
                    reason
                });
                if (!result.success) {
                    return {
                        success: false,
                        message: `Refund non-tunai (${payment.method}) gagal: ${result.message}`
                    };
                }
                order.refunds.push({
                    amount: take,
                    reason,
                    refundedBy: staffId,
                    refundMethod: payment.method,
                    refundedAt: new Date()
                });
                remainingToRefund -= take;
            }
        }
        // 2) Tunai keluar dari laci kas shift yang terbuka.
        if (cashPortion > 0) {
            const shift = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$shift$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
                accountId,
                branchId,
                staffId,
                status: "open"
            });
            if (!shift) {
                return {
                    success: false,
                    message: "Buka shift kasir terlebih dahulu untuk mencatat pengembalian uang tunai."
                };
            }
            shift.cashDrawerTransactions.push({
                type: "out",
                amount: cashPortion,
                reason: `Refund Order #${orderId.slice(-6).toUpperCase()}`
            });
            shift.expectedCash -= cashPortion;
            await shift.save();
            order.refunds.push({
                amount: cashPortion,
                reason,
                refundedBy: staffId,
                refundMethod: "cash",
                refundedAt: new Date()
            });
        }
        const totalRefunded = order.refunds.reduce((sum, r)=>sum + (r.amount || 0), 0);
        const fullyRefunded = totalRefunded >= paidCash + paidNonCash;
        order.status = fullyRefunded ? "refunded" : "completed";
        order.paymentStatus = fullyRefunded ? "refunded" : order.paymentStatus;
        await order.save();
        return {
            success: true,
            message: fullyRefunded ? "Pesanan berhasil direfund seluruhnya." : `Refund sebagian berhasil: Rp ${amount.toLocaleString("id-ID")}.`
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
}
async function getActiveOrderForTableAction(tableId) {
    try {
        const session = await getStaffContext();
        if (!session) return {
            success: false,
            message: "Sesi tidak valid.",
            data: null
        };
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        const order = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            accountId: session.accountId,
            branchId: session.branchId,
            tableId,
            status: {
                $in: [
                    "active",
                    "partially_paid"
                ]
            }
        }).sort({
            createdAt: -1
        }).lean();
        return {
            success: true,
            data: order ? JSON.parse(JSON.stringify(order)) : null
        };
    } catch (error) {
        return {
            success: false,
            message: error.message,
            data: null
        };
    }
}
async function getOrderByIdAction(orderId) {
    try {
        const session = await getStaffContext();
        if (!session) return {
            success: false,
            message: "Sesi tidak valid."
        };
        const { staffId, branchId, accountId } = session;
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        const order = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            _id: orderId,
            accountId,
            branchId
        }).lean();
        if (!order) {
            return {
                success: false,
                message: "Pesanan tidak ditemukan."
            };
        }
        return {
            success: true,
            data: JSON.parse(JSON.stringify(order))
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
}
async function mergeOrdersAction(targetOrderId, sourceOrderIds) {
    try {
        const session = await getStaffContext();
        if (!session) return {
            success: false,
            message: "Sesi tidak valid."
        };
        const { staffId, branchId, accountId } = session;
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        // Ambil target order
        const targetOrder = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            _id: targetOrderId,
            accountId,
            branchId,
            status: {
                $in: [
                    "active",
                    "partially_paid"
                ]
            }
        });
        if (!targetOrder) return {
            success: false,
            message: "Pesanan target tidak ditemukan atau tidak aktif."
        };
        // Iterasi setiap source order
        for (const sourceOrderId of sourceOrderIds){
            const sourceOrder = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
                _id: sourceOrderId,
                accountId,
                branchId,
                status: {
                    $in: [
                        "active",
                        "partially_paid"
                    ]
                }
            });
            if (!sourceOrder) continue;
            // Cari seat number tertinggi di target order saat ini
            const maxSeatInTarget = targetOrder.items.reduce((max, item)=>{
                return Math.max(max, item.seat || 1);
            }, 0);
            // Pindahkan setiap item dari source ke target, dengan seat digeser
            for (const sourceItem of sourceOrder.items){
                const shiftedSeat = (sourceItem.seat || 1) + maxSeatInTarget;
                targetOrder.items.push({
                    menuId: sourceItem.menuId,
                    menuName: sourceItem.menuName,
                    seat: shiftedSeat,
                    quantity: sourceItem.quantity,
                    paidQuantity: sourceItem.paidQuantity || 0,
                    price: sourceItem.price,
                    notes: sourceItem.notes || "",
                    discountAmount: sourceItem.discountAmount || 0,
                    additionals: sourceItem.additionals || [],
                    status: sourceItem.status,
                    kitchenStation: sourceItem.kitchenStation || "",
                    preparedAt: sourceItem.preparedAt || null,
                    servedAt: sourceItem.servedAt || null,
                    taxIncluded: sourceItem.taxIncluded || false,
                    taxes: sourceItem.taxes,
                    // Tag asal item untuk keperluan un-merge
                    mergedFromOrderId: sourceOrder._id.toString(),
                    mergedFromTableName: sourceOrder.tableName || `Order #${sourceOrder._id.toString().slice(-6).toUpperCase()}`
                });
            }
            // Pindahkan juga applied promotions (jika ada, pastikan tidak duplikat)
            for (const promo of sourceOrder.appliedPromotions || []){
                const alreadyExists = targetOrder.appliedPromotions.some((p)=>p.promotionId === promo.promotionId.toString());
                if (!alreadyExists) {
                    targetOrder.appliedPromotions.push({
                        promotionId: promo.promotionId,
                        name: promo.name,
                        type: promo.type,
                        value: promo.value,
                        amountDeducted: promo.amountDeducted
                    });
                }
            }
            // Void source order (tanpa pengembalian stok - item sudah dipindah)
            sourceOrder.voidedItems = sourceOrder.items.map((item)=>({
                    menuId: item.menuId,
                    menuName: item.menuName,
                    quantity: item.quantity,
                    price: item.price,
                    voidReason: `Digabungkan ke Order #${targetOrderId.slice(-6).toUpperCase()}`,
                    voidedBy: staffId,
                    voidedAt: new Date(),
                    inventoryAction: "none"
                }));
            sourceOrder.items = [];
            sourceOrder.status = "voided";
            sourceOrder.subtotal = 0;
            sourceOrder.totalAmount = 0;
            sourceOrder.totalDiscountAmount = 0;
            sourceOrder.seatPayments = [];
            // Bebaskan meja source
            if (sourceOrder.tableId) {
                await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$table$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findByIdAndUpdate(sourceOrder.tableId, {
                    status: "available"
                });
            }
            await sourceOrder.save();
        }
        // Hitung ulang subtotal, discount, taxes, totalAmount untuk target order
        let newSubtotal = 0;
        for (const item of targetOrder.items){
            const additionalsTotal = (item.additionals || []).reduce((acc, a)=>acc + a.price, 0);
            const itemDiscount = item.discountAmount || 0;
            newSubtotal += (item.price + additionalsTotal) * item.quantity - itemDiscount;
        }
        // Hitung total diskon dari appliedPromotions
        let newTotalDiscount = 0;
        for (const promo of targetOrder.appliedPromotions || []){
            newTotalDiscount += promo.amountDeducted || 0;
        }
        // Hitung ulang pajak (berdasarkan persentase yang sama dengan sebelumnya)
        let newTaxTotal = 0;
        const updatedTaxes = (targetOrder.taxes || []).map((tax)=>{
            const taxAmount = Math.round(newSubtotal * (tax.percentage / 100));
            newTaxTotal += taxAmount;
            return {
                ...tax,
                amount: taxAmount
            };
        });
        const newTotalAmount = newSubtotal + newTaxTotal;
        targetOrder.subtotal = newSubtotal;
        targetOrder.totalDiscountAmount = newTotalDiscount;
        targetOrder.taxes = updatedTaxes;
        targetOrder.totalAmount = newTotalAmount;
        // Re-generate seatPayments agar split per seat akurat
        const seatNos = [
            ...new Set(targetOrder.items.map((i)=>i.seat || 1))
        ];
        let totalOrderSubtotal = 0;
        const seatSubtotals = {};
        seatNos.forEach((seatNo)=>{
            const seatItems = targetOrder.items.filter((i)=>(i.seat || 1) === seatNo);
            const sTotal = seatItems.reduce((acc, i)=>{
                const additionalsTotal = (i.additionals || []).reduce((a, x)=>a + x.price, 0);
                const itemDiscount = i.discountAmount || 0;
                return acc + (i.price + additionalsTotal) * i.quantity - itemDiscount;
            }, 0);
            seatSubtotals[seatNo] = sTotal;
            totalOrderSubtotal += sTotal;
        });
        let remainingTotal = newTotalAmount;
        targetOrder.seatPayments = seatNos.map((seatNo, index)=>{
            let finalSeatAmount = 0;
            if (totalOrderSubtotal > 0) {
                if (index === seatNos.length - 1) {
                    finalSeatAmount = remainingTotal;
                } else {
                    const ratio = seatSubtotals[seatNo] / totalOrderSubtotal;
                    finalSeatAmount = Math.round(newTotalAmount * ratio);
                    remainingTotal -= finalSeatAmount;
                }
            }
            return {
                seatNo,
                subtotal: finalSeatAmount,
                status: "unpaid",
                paidAmount: 0,
                midtransOrderId: "",
                paidAt: null
            };
        });
        // Pastikan pax diupdate (total unik seat)
        targetOrder.pax = seatNos.length;
        await targetOrder.save();
        return {
            success: true,
            data: JSON.parse(JSON.stringify(targetOrder))
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
}
async function unmergeOrderAction(mergedOrderId, mergedFromOrderId) {
    try {
        const session = await getStaffContext();
        if (!session) return {
            success: false,
            message: "Sesi tidak valid."
        };
        const { staffId, branchId, accountId } = session;
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$lib$2f$mongodb$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["connectToDatabase"])();
        // 1. Ambil merged order
        const mergedOrder = await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].findOne({
            _id: mergedOrderId,
            accountId,
            branchId,
            status: "active"
        });
        if (!mergedOrder) {
            return {
                success: false,
                message: "Pesanan tidak ditemukan atau tidak dalam status aktif."
            };
        }
        // 2. Pisahkan item berdasarkan mergedFromOrderId
        const itemsToSplit = mergedOrder.items.filter((i)=>i.mergedFromOrderId === mergedFromOrderId);
        if (itemsToSplit.length === 0) {
            return {
                success: false,
                message: "Tidak ada item yang cocok dari tagihan asal ini."
            };
        }
        // Ambil nama meja asal dari item pertama
        const originalTableName = itemsToSplit[0].mergedFromTableName || "Meja Terpisah";
        // 3. Normalisasi nomor seat item yang akan dipisah (mulai ulang dari 1)
        const uniqueOldSeats = [
            ...new Set(itemsToSplit.map((i)=>i.seat || 1))
        ].sort((a, b)=>a - b);
        const seatMapping = {};
        uniqueOldSeats.forEach((oldSeat, idx)=>{
            seatMapping[oldSeat] = idx + 1;
        });
        // 4. Hitung subtotal item yang akan dipisah
        let newSubtotal = 0;
        const newItems = itemsToSplit.map((item)=>{
            const additionalsTotal = (item.additionals || []).reduce((acc, a)=>acc + a.price, 0);
            const itemDiscount = item.discountAmount || 0;
            newSubtotal += (item.price + additionalsTotal) * item.quantity - itemDiscount;
            return {
                menuId: item.menuId,
                menuName: item.menuName,
                seat: seatMapping[item.seat || 1] || 1,
                quantity: item.quantity,
                paidQuantity: 0,
                price: item.price,
                notes: item.notes || "",
                discountAmount: item.discountAmount || 0,
                additionals: item.additionals || [],
                status: item.status,
                kitchenStation: item.kitchenStation || "",
                preparedAt: item.preparedAt || null,
                servedAt: item.servedAt || null,
                taxIncluded: item.taxIncluded || false,
                taxes: item.taxes,
                mergedFromOrderId: "",
                mergedFromTableName: ""
            };
        });
        // 5. Hitung pajak untuk order baru (gunakan persentase yang sama)
        let newTaxTotal = 0;
        const newTaxes = (mergedOrder.taxes || []).map((tax)=>{
            const taxAmount = Math.round(newSubtotal * (tax.percentage / 100));
            newTaxTotal += taxAmount;
            return {
                name: tax.name,
                percentage: tax.percentage,
                amount: taxAmount
            };
        });
        const newTotalAmount = newSubtotal + newTaxTotal;
        // 6. Generate seatPayments untuk order baru
        const newSeatNos = Object.values(seatMapping);
        const newSeatSubtotals = {};
        let newTotalSub = 0;
        newSeatNos.forEach((seatNo)=>{
            const seatItems = newItems.filter((i)=>i.seat === seatNo);
            const sTotal = seatItems.reduce((acc, i)=>{
                const addTotal = (i.additionals || []).reduce((a, x)=>a + x.price, 0);
                return acc + (i.price + addTotal) * i.quantity - (i.discountAmount || 0);
            }, 0);
            newSeatSubtotals[seatNo] = sTotal;
            newTotalSub += sTotal;
        });
        let remTotal = newTotalAmount;
        const newSeatPayments = newSeatNos.map((seatNo, index)=>{
            let amt = 0;
            if (newTotalSub > 0) {
                if (index === newSeatNos.length - 1) {
                    amt = remTotal;
                } else {
                    const ratio = newSeatSubtotals[seatNo] / newTotalSub;
                    amt = Math.round(newTotalAmount * ratio);
                    remTotal -= amt;
                }
            }
            return {
                seatNo,
                subtotal: amt,
                status: "unpaid",
                paidAmount: 0,
                midtransOrderId: "",
                paidAt: null
            };
        });
        // 7. Buat Order baru dengan status active (stok tidak dipotong ulang)
        await __TURBOPACK__imported__module__$5b$project$5d2f$model$2f$order$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].create({
            accountId,
            branchId,
            staffId,
            pax: newSeatNos.length,
            tableId: "",
            tableAreaId: "",
            tableName: originalTableName,
            orderType: mergedOrder.orderType || "dine-in",
            status: "active",
            paymentStatus: "unpaid",
            items: newItems,
            subtotal: newSubtotal,
            totalDiscountAmount: 0,
            taxes: newTaxes,
            totalAmount: newTotalAmount,
            seatPayments: newSeatPayments,
            appliedPromotions: [],
            notes: `(Dipisahkan dari Order #${mergedOrderId.slice(-6).toUpperCase()})`
        });
        // 8. Hapus item yang dipisah dari merged order
        mergedOrder.items = mergedOrder.items.filter((i)=>i.mergedFromOrderId !== mergedFromOrderId);
        // 9. Hitung ulang total merged order yang tersisa
        let remainingSubtotal = 0;
        for (const item of mergedOrder.items){
            const additionalsTotal = (item.additionals || []).reduce((acc, a)=>acc + a.price, 0);
            const itemDiscount = item.discountAmount || 0;
            remainingSubtotal += (item.price + additionalsTotal) * item.quantity - itemDiscount;
        }
        let remainingTaxTotal = 0;
        const remainingTaxes = (mergedOrder.taxes || []).map((tax)=>{
            const taxAmount = Math.round(remainingSubtotal * (tax.percentage / 100));
            remainingTaxTotal += taxAmount;
            return {
                ...tax._doc || tax,
                amount: taxAmount
            };
        });
        const remainingTotal = remainingSubtotal + remainingTaxTotal;
        mergedOrder.subtotal = remainingSubtotal;
        mergedOrder.taxes = remainingTaxes;
        mergedOrder.totalAmount = remainingTotal;
        // 10. Re-generate seatPayments untuk merged order yang tersisa
        const remSeatNos = [
            ...new Set(mergedOrder.items.map((i)=>i.seat || 1))
        ];
        const remSeatSubtotals = {};
        let remTotalSub = 0;
        remSeatNos.forEach((seatNo)=>{
            const seatItems = mergedOrder.items.filter((i)=>(i.seat || 1) === seatNo);
            const sTotal = seatItems.reduce((acc, i)=>{
                const additionalsTotal = (i.additionals || []).reduce((a, x)=>a + x.price, 0);
                const itemDiscount = i.discountAmount || 0;
                return acc + (i.price + additionalsTotal) * i.quantity - itemDiscount;
            }, 0);
            remSeatSubtotals[seatNo] = sTotal;
            remTotalSub += sTotal;
        });
        let remSeatTotal = remainingTotal;
        mergedOrder.seatPayments = remSeatNos.map((seatNo, index)=>{
            let finalAmt = 0;
            if (remTotalSub > 0) {
                if (index === remSeatNos.length - 1) {
                    finalAmt = remSeatTotal;
                } else {
                    const ratio = remSeatSubtotals[seatNo] / remTotalSub;
                    finalAmt = Math.round(remainingTotal * ratio);
                    remSeatTotal -= finalAmt;
                }
            }
            return {
                seatNo,
                subtotal: finalAmt,
                status: "unpaid",
                paidAmount: 0,
                midtransOrderId: "",
                paidAt: null
            };
        });
        mergedOrder.pax = remSeatNos.length;
        await mergedOrder.save();
        return {
            success: true,
            data: JSON.parse(JSON.stringify(mergedOrder))
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
}
;
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$action$2d$validate$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["ensureServerEntryExports"])([
    getOrdersAction,
    createDraftOrderAction,
    updateDraftOrderAction,
    activateOrderAction,
    addItemsToActiveOrderAction,
    initializeSeatPaymentsAction,
    recordMidtransOrderIdAction,
    voidOrderAction,
    refundOrderAction,
    getActiveOrderForTableAction,
    getOrderByIdAction,
    mergeOrdersAction,
    unmergeOrderAction
]);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(getOrdersAction, "70c95c38d8459ea8303f9922b04f2a4d20655cdccb", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(createDraftOrderAction, "4065e267ab9ef506f775b4e0f1c07203e6a3adab82", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(updateDraftOrderAction, "602daef40c35daf988f7075b2175843217e3ade114", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(activateOrderAction, "705d08253fde92480016db918c2137ffd110263dcf", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(addItemsToActiveOrderAction, "70aa869ef249938d66d3e8f8278d9f0d78b981f7a2", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(initializeSeatPaymentsAction, "40821d1fc261531e28e2fb8afd5c3f4c0580c90d21", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(recordMidtransOrderIdAction, "78fa8fea3885418bcc7b5c319ad7299df1aa1dde1c", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(voidOrderAction, "609826bd9611c4c9e4c412954f77d4162a2d57c137", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(refundOrderAction, "70a41bdd8ed7d1edd72b3fa9c47431337fc491d69b", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(getActiveOrderForTableAction, "40a330fe09f896eb0b8ca2b31cd6aea25677da45ff", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(getOrderByIdAction, "4054134518160cd775391c3a671da214928243dbcf", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(mergeOrdersAction, "60670e29f063787b395f6c491a788c36a628d0438e", null);
(0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$server$2d$reference$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerServerReference"])(unmergeOrderAction, "60467100fdc87736fe22aa409e21e51a5d81b9d005", null);
}),
"[project]/.next-internal/server/app/ui-check-draft/page/actions.js { ACTIONS_MODULE0 => \"[project]/app/actions/staff-orders.ts [app-rsc] (ecmascript)\" } [app-rsc] (server actions loader, ecmascript) <locals>", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([]);
var __TURBOPACK__imported__module__$5b$project$5d2f$app$2f$actions$2f$staff$2d$orders$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/app/actions/staff-orders.ts [app-rsc] (ecmascript)");
;
}),
"[project]/.next-internal/server/app/ui-check-draft/page/actions.js { ACTIONS_MODULE0 => \"[project]/app/actions/staff-orders.ts [app-rsc] (ecmascript)\" } [app-rsc] (server actions loader, ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "602daef40c35daf988f7075b2175843217e3ade114",
    ()=>__TURBOPACK__imported__module__$5b$project$5d2f$app$2f$actions$2f$staff$2d$orders$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["updateDraftOrderAction"]
]);
var __TURBOPACK__imported__module__$5b$project$5d2f2e$next$2d$internal$2f$server$2f$app$2f$ui$2d$check$2d$draft$2f$page$2f$actions$2e$js__$7b$__ACTIONS_MODULE0__$3d3e$__$225b$project$5d2f$app$2f$actions$2f$staff$2d$orders$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$2922$__$7d$__$5b$app$2d$rsc$5d$__$28$server__actions__loader$2c$__ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i('[project]/.next-internal/server/app/ui-check-draft/page/actions.js { ACTIONS_MODULE0 => "[project]/app/actions/staff-orders.ts [app-rsc] (ecmascript)" } [app-rsc] (server actions loader, ecmascript) <locals>');
var __TURBOPACK__imported__module__$5b$project$5d2f$app$2f$actions$2f$staff$2d$orders$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/app/actions/staff-orders.ts [app-rsc] (ecmascript)");
}),
];

//# sourceMappingURL=%5Broot-of-the-server%5D__078bc1f7._.js.map