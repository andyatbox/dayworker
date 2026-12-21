import { redirect } from "next/navigation";
import { config } from "@/lib/config";

/** Blast has no home page of its own: anyone who lands here is sent to Dayworker. */
export default function Home() {
  redirect(config.webUrl);
}
