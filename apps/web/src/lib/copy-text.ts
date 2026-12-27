import { toast } from "sonner";

/** Copies text, and says what to do when the browser won't. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    toast.error("Couldn’t copy it", { description: "Allow clipboard access, or select the text and copy it." });
    return false;
  }
}
