# Forgotten passwords and signing out other phones: how to test it by hand

**What this proves:** a parent can get back in, and can lock a lost phone out.
**Takes:** about 10 minutes. **Checked against the running app:** 30 December 2026.

## Start

In a terminal in the project folder:

```powershell
npm run dev
```

Wait for `DuniaLab API on :3000`, then open http://localhost:5173 in a **new private window**. Docker Desktop must be open.

## Steps

### Prepare two "phones"

| # | Do this | You should see | OK? |
|---|---|---|---|
| 1 | In a private window (**phone A**) create an account with a new made-up email and the password `a long enough password` | You are signed in | ☐ |
| 2 | Open a **different browser**, such as Edge (**phone B**), go to http://localhost:5173 and sign in to the same account | Both are signed in | ☐ |

### Change the password

| # | Do this | You should see | OK? |
|---|---|---|---|
| 3 | On A press **Account and password**. Type a wrong current password, a new password `another long password`, and press **Change password** | "The current password is not right. Nothing was changed." | ☐ |
| 4 | Type the right current password and press **Change password** | "Password changed. Your other phones are signed out." | ☐ |
| 5 | Reload B | "Your sign-in has ended. Please sign in again. Progress on this phone is safe." | ☐ |

### Sign out on all phones

| # | Do this | You should see | OK? |
|---|---|---|---|
| 6 | Sign in on B with `another long password` | Signed in | ☐ |
| 7 | On A press **Sign out on all phones** | It asks if you are sure, with **Yes, sign out** and **No** | ☐ |
| 8 | Press **Yes, sign out**, then reload B | Both are signed out | ☐ |

### Forgotten password

| # | Do this | You should see | OK? |
|---|---|---|---|
| 9 | On A press **Forgot your password?**, type the email and press **Send me a link** | "If this email has an account, a link is on its way..." | ☐ |
| 10 | Look in the terminal running `npm run dev` for "Email (development, not sent)". Copy the whole link, which contains `#reset=` | No real email is sent yet: the terminal is the mailbox for now | ☐ |
| 11 | Paste the link into the **same tab** | "Set a new password", and the link's code disappears from the address bar | ☐ |
| 12 | Type `third long password`, press **Save password**, then **OK** | "Your password is changed, and every phone is signed out...", then the sign-in form | ☐ |
| 13 | Sign in with `third long password` | Signed in | ☐ |
| 14 | Open the same link again on B and try to save another password | "This link has expired or was already used. Ask for a new one." | ☐ |
| 15 | On A sign out, then ask for a link for `nobody@example.com` | Exactly the same message as before, and no email in the terminal | ☐ |

## Must not happen

- An old password still works after a change.
- A link works twice.
- The app reveals whether an email has an account when you ask for a link.

## Known, not a bug

- Links last 30 minutes, and one account gets at most 3 an hour.
- An email service must be chosen before real families use this.

Something different? Note the step number, what you saw, and take a screenshot ([how to report](README.md#what-to-report)).
