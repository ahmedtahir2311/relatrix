import Link from "next/link";
import type { ComponentProps } from "react";

const INTO_THE_APP = /^\/(sign-in|sign-up|dashboard)$/;

/**
 * A link on the public pages. Those into the app load the page anew, because
 * the app has a stricter security policy (src/proxy.ts), and a browser keeps
 * the policy of the page it loaded first.
 */
export function SiteLink({ href, ...props }: Omit<ComponentProps<"a">, "href"> & { href: string }): React.ReactElement {
  return INTO_THE_APP.test(href) ? <a href={href} {...props} /> : <Link href={href} {...props} />;
}
