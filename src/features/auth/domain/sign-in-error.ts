// The reasons our own `signIn` callback puts into the `error` of the sign-in
// page; Auth.js adds its own.
export const SESSION_ENDED_ERROR = "SessionEnded";
export const GITHUB_EMAIL_UNVERIFIED_ERROR = "GitHubEmailUnverified";

// The page is also `pages.error` of Auth.js, so every flow of its own that
// fails ends there. `Configuration` is its word for any error it does not name
// to the client: in practice an OAuth callback whose cookies are gone (the flow
// took more than 15 minutes, or its address was opened again). A person gets
// there only through GitHub.
const SIGN_IN_ERRORS = new Map([
  ["CredentialsSignin", "invalidCredentials"],
  ["OAuthAccountNotLinked", "oauthAccountNotLinked"],
  ["OAuthCallbackError", "githubSignInFailed"],
  ["Configuration", "githubSignInFailed"],
  [GITHUB_EMAIL_UNVERIFIED_ERROR, "githubEmailUnverified"],
  [SESSION_ENDED_ERROR, "sessionEnded"],
] as const);

type SignInError = Parameters<(typeof SIGN_IN_ERRORS)["get"]>[0];

// The `error` of the URL as one of our codes; anything unknown is the general
// one, and no error is none.
export function signInErrorCode(error: string | string[] | undefined) {
  const name = Array.isArray(error) ? error[0] : error;
  if (!name) return undefined;
  return SIGN_IN_ERRORS.get(name as SignInError) ?? "generic";
}
