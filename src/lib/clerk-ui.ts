/**
 * Single import path for Clerk React hooks/components so Vite bundles one @clerk/react
 * context (required when the root uses `@clerk/electron/react` ClerkProvider).
 */
export {
  ClerkProvider,
  Show,
  SignIn,
  SignInButton,
  SignUp,
  SignUpButton,
  UserButton,
  useAuth,
  useSession,
  useUser,
} from "@clerk/react"