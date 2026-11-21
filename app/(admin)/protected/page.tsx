import { redirect } from "next/navigation";

// A bejelentkezés utáni kezdőoldal az irányítópult: a bekötött rendszerek összesített képe a leghasznosabb első nézet.
export default function ProtectedPage() {
  redirect("/iranyitopult");
}
