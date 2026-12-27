// Public API of the auth feature. Code outside features/auth/
// imports only from here (enforced by pnpm lint).
export { DemoSignIn } from "./components/demo-sign-in";
export {
  useChangePassword,
  useForgotPassword,
  useResetPassword,
  useSignIn,
  useSignOut,
  useSignUp,
  useUpdateProfile,
} from "./hooks/use-auth";
