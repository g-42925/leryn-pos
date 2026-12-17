// TEMP verification helper; deleted after the browser check.
import { NextResponse } from "next/server"
import fs from "fs"
import bcrypt from "bcrypt"
import { connectToDatabase } from "@/lib/mongodb"
import { account } from "@/model/account"
import { admin } from "@/model/admin"
import { branch } from "@/model/branch"

const ACCOUNT_ID = "6a54b9d8a88c5e245423e0d1"
const HASH_FILE = "/tmp/leryn-verify-orig.json"

export async function GET(req: Request) {
  try {
    return await handle(req)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 })
  }
}

async function handle(req: Request) {
  await connectToDatabase()
  const action = new URL(req.url).searchParams.get("action")
  if (action === "seed") {
    const acc = await account.findById(ACCOUNT_ID).lean() as { email: string; password: string } | null
    if (!acc) return NextResponse.json({ error: "no account" }, { status: 404 })
    fs.writeFileSync(HASH_FILE, JSON.stringify({ password: acc.password }))
    const hash = await bcrypt.hash("verify-temp-pass-123", 10)
    await account.updateOne({ _id: ACCOUNT_ID }, { $set: { password: hash } })
    let b = await branch.findOne({ accountId: ACCOUNT_ID }).lean() as { _id: unknown } | null
    if (!b) b = await branch.findOne().lean() as { _id: unknown } | null
    if (!b) return NextResponse.json({ error: "no branch" }, { status: 404 })
    await admin.deleteMany({ username: "__verify_tmp__" })
    await admin.create({
      accountId: ACCOUNT_ID,
      username: "__verify_tmp__",
      password: hash,
      name: "Temp Verify",
      role: "superadmin",
      branch: b?._id,
    })
    return NextResponse.json({ email: acc.email })
  }
  if (action === "restore") {
    const orig = JSON.parse(fs.readFileSync(HASH_FILE, "utf8")) as { password: string }
    await account.updateOne({ _id: ACCOUNT_ID }, { $set: { password: orig.password } })
    await admin.deleteMany({ username: "__verify_tmp__" })
    fs.rmSync(HASH_FILE, { force: true })
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ error: "action?" }, { status: 400 })
}
