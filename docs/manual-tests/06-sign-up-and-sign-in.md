# Creating an account and signing in: how to test it by hand

**What this proves:** a parent can get in, and is told clearly what is wrong when they cannot.
**Takes:** about 7 minutes. **Checked against the running app:** 30 December 2026.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.

## Steps

### Create an account

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | Find **Parent area** below the progress list | "Welcome back", Email, Password, **Sign in**, **Create an account** and **Forgot your password?** | ☐ |
| 2 | Press **Create an account** | "New parent account" | ☐ |
| 3 | Email `test1@example.com`, password `short`, press **Create account** | "Use a password of at least 10 characters." | ☐ |
| 4 | Change the password to `a long enough password` and press **Show password** | You can read the password | ☐ |
| 5 | Press **Create account** | The consent sentence and "Child's nickname". You are signed in | ☐ |
| 6 | Reload the page | You are still signed in | ☐ |
| 7 | Press **Sign out** | "Welcome back" again | ☐ |

### Sign in

| # | Do this | You should see | OK? |
|---|---|---|---|
| 8 | Sign in with `test1@example.com` and `a long enough password` | You are signed in. Sign out again | ☐ |
| 9 | Press **Create an account** and use `test1@example.com` again | "This email already has an account. Sign in instead." | ☐ |
| 10 | Press **Sign in instead** and sign in with a wrong password | "That email and password do not match. Check both and try again." | ☐ |

### When the server is down

| # | Do this | You should see | OK? |
|---|---|---|---|
| 11 | In the terminal press Ctrl+C. Without reloading the page, try to sign in | A message saying the app cannot be reached. It must **not** say "Failed to fetch" or blame the password | ☐ |
| 12 | Start a mission | It still works | ☐ |
| 13 | Run `npm run dev` again, wait for `DuniaLab API on :3000`, and sign in | You are signed in | ☐ |

### Do this last: too many tries

| # | Do this | You should see | OK? |
|---|---|---|---|
| 14 | Sign out. Sign in with a wrong password six times | The first five say it does not match. The sixth says "Too many tries. Wait a few minutes, then try again." | ☐ |

## Must not happen

- "Failed to fetch" anywhere.
- A password you can read without pressing **Show password**.

## Known, not a bug

- Accounts stay in the database on this computer. If `test1@example.com` already exists, use `test2@example.com`, and so on.
- After "Too many tries" that account waits 15 minutes. Use another email for the next guide.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
