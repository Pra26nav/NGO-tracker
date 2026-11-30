import { redirect } from "next/navigation";

export default function DonateRedirect() {
  redirect("/projects");
}
