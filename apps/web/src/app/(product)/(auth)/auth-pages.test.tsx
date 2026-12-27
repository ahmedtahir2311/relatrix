import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth.store";
import { session } from "@/test/fixtures";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer } from "@/test/server";
import AppLayout from "../(app)/layout";
import ForgotPasswordPage from "./forgot-password/page";
import AuthLayout from "./layout";
import ResetPasswordPage from "./reset-password/page";
import SignInPage from "./sign-in/page";
import SignUpPage from "./sign-up/page";

const nav = vi.hoisted(() => ({ replace: vi.fn(), query: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.query),
  usePathname: () => "/",
}));
vi.mock("@/components/layout/app-shell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));

const demo = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/demo", async (original) => ({
  ...(await original<typeof import("@/lib/demo")>()),
  get IS_DEMO() { return demo.on; },
}));

const server = startServer();

/** Fills inputs in page order and submits. */
function submit(...values: string[]) {
  const inputs = [...document.querySelectorAll("input")];
  values.forEach((value, i) => fireEvent.change(inputs[i], { target: { value } }));
  fireEvent.submit(document.querySelector("form")!);
}
function api(reply: () => Response) {
  const { calls, handler } = recordCalls(reply);
  server.use(handler);
  return calls;
}

beforeEach(() => {
  localStorage.clear();
  useAuthStore.getState().clearSession();
  nav.replace.mockReset();
  nav.query = "";
});

describe("the demo", () => {
  beforeEach(() => { demo.on = true; });
  afterEach(() => { demo.on = false; });

  it.each([["sign-in", SignInPage], ["sign-up", SignUpPage]])("opens with one click on the %s page", async (_, Page) => {
    const calls = api(() => ok({ ...session() }));
    renderUi(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Try the demo" }));
    await waitFor(() => expect(useAuthStore.getState().user?.name).toBe("Ada"));
    expect(calls).toMatchObject([{ path: "/auth/sign-in", body: { email: "demo@relatrix.dev" } }]);
  });

  it("is not offered with a real API", () => {
    demo.on = false;
    renderUi(<SignInPage />);
    expect(screen.queryByRole("button", { name: "Try the demo" })).not.toBeInTheDocument();
  });
});

describe("sign in", () => {
  it("signs in and goes to the dashboard", async () => {
    const calls = api(() => ok({ ...session() }));
    renderUi(<SignInPage />);
    submit("ada@example.com", "secret");
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/dashboard"));
    expect(calls).toMatchObject([{ path: "/auth/sign-in", body: { email: "ada@example.com", password: "secret" } }]);
    expect(useAuthStore.getState().user?.name).toBe("Ada");
  });

  it.each([[["", ""], ["Email is required", "Password is required"]], [["nope", "x"], ["Enter a valid email address"]]])(
    "checks %j before asking the API", async (values, messages) => {
      renderUi(<SignInPage />);
      submit(...values);
      for (const message of messages) expect(await screen.findByText(message)).toBeInTheDocument();
    },
  );

  it("shows why it was refused, until the field changes", async () => {
    api(() => fail(401, "UNAUTHORIZED", "Invalid email or password"));
    renderUi(<SignInPage />);
    submit("ada@example.com", "wrong");
    expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled();
    fireEvent.change(document.querySelectorAll("input")[1], { target: { value: "again" } });
    expect(screen.queryByText("Invalid email or password")).not.toBeInTheDocument();
  });
});

describe("sign up", () => {
  it("creates the account and goes to the dashboard", async () => {
    const calls = api(() => ok({ ...session() }));
    renderUi(<SignUpPage />);
    submit("Ada", "ada@example.com", "long enough");
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/dashboard"));
    expect(calls[0].body).toEqual({ name: "Ada", email: "ada@example.com", password: "long enough" });
  });

  it("checks every field at once", async () => {
    renderUi(<SignUpPage />);
    submit("A", "nope", "short");
    expect(await screen.findByText(/at least 2 characters/)).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    expect(screen.getByText("Password must be at least 8 characters")).toBeInTheDocument();
  });

  it("says when the email is taken", async () => {
    api(() => fail(409, "CONFLICT", "An account with this email already exists"));
    renderUi(<SignUpPage />);
    submit("Ada", "ada@example.com", "long enough");
    expect(await screen.findByText("An account with this email already exists")).toBeInTheDocument();
  });
});

describe("forgot password", () => {
  it("confirms without saying whether the account exists", async () => {
    const calls = api(() => ok({ message: "sent" }));
    renderUi(<ForgotPasswordPage />);
    submit("ada@example.com");
    expect(await screen.findByText(/if an account exists/i)).toBeInTheDocument();
    expect(calls[0]).toMatchObject({ path: "/auth/forgot-password", body: { email: "ada@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /different email/i }));
    expect(document.querySelector("form")).toBeInTheDocument();
  });

  it("shows a bad address and an API error", async () => {
    renderUi(<ForgotPasswordPage />);
    submit("nope");
    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
    api(() => fail(429, "TOO_MANY_REQUESTS", "Too many requests"));
    submit("ada@example.com");
    expect(await screen.findByText("Too many requests")).toBeInTheDocument();
  });
});

describe("reset password", () => {
  it("offers a new link when the URL has no token", () => {
    renderUi(<ResetPasswordPage />);
    expect(document.querySelector("form")).toBeNull();
    expect(screen.getByRole("link", { name: /new link/i })).toHaveAttribute("href", "/forgot-password");
  });

  it("sends the token from the URL, then goes to sign in", async () => {
    nav.query = "token=tok";
    const calls = api(() => ok({ ok: true }));
    renderUi(<ResetPasswordPage />);
    submit("long enough", "long enough");
    expect(await screen.findByText(/password updated/i)).toBeInTheDocument();
    expect(calls[0].body).toEqual({ token: "tok", newPassword: "long enough" });
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/sign-in"), { timeout: 4000 });
  });

  it("catches a mismatch, and shows an expired token", async () => {
    nav.query = "token=tok";
    renderUi(<ResetPasswordPage />);
    submit("long enough", "different");
    expect(await screen.findByText("Passwords do not match")).toBeInTheDocument();
    api(() => fail(400, "BAD_REQUEST", "Reset token is invalid or has expired"));
    submit("long enough", "long enough");
    expect(await screen.findByText("Reset token is invalid or has expired")).toBeInTheDocument();
  });
});

describe("who sees what", () => {
  const reload = () => useAuthStore.setState({ user: null, token: null, hydrated: false });

  it("signed out: the app sends you to sign in and shows nothing", async () => {
    reload();
    renderUi(<AppLayout>private</AppLayout>);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/sign-in"));
    expect(screen.queryByText("private")).not.toBeInTheDocument();
  });

  it("signed in: the app opens, and the sign-in pages send you back to it", async () => {
    useAuthStore.getState().setSession(session());
    reload();
    const { unmount } = renderUi(<AppLayout>private</AppLayout>);
    expect(await screen.findByText("private")).toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled();
    unmount();
    renderUi(<AuthLayout>form</AuthLayout>);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/dashboard"));
  });
});
