/** The whole app on sample data, without an API. Only when asked for: a build that forgot the variable must not show made-up data. */
export const IS_DEMO = process.env.NEXT_PUBLIC_ENABLE_MOCKS === "true";

/** Where the demo keeps what a visitor changes. A new number throws the old data away. */
export const DEMO_STORAGE_KEY = "relatrix.demo.2";

export const DEMO_LOGIN = { email: "demo@relatrix.dev", password: "demo1234" };
