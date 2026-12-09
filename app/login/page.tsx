import { redirect } from "next/navigation"
import { getAccountSession } from "@/lib/auth"
import { Form } from "./form"

export default async function Login() {
  const session = await getAccountSession()

  if (session) {
    redirect("/home")
  }

  return (
    <Form />
  );
}
