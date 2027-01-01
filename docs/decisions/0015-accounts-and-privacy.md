# 0015. Confirmed emails, deleted accounts and a privacy policy

- Status: Accepted
- Date: 2027-01-01

## Context
Anyone could sign up with someone else's address and then connect to servers,
send email and share links in that person's name. Nobody could delete their
account. Relatrix also runs on people's own servers, often without a mail server.

## Decision
- **Confirming is asked only for what reaches outside the account**:
  connections, integrations, shared recipes and access keys. Designing and
  generating files work at once, so that people can try Relatrix first.
- **Only where the server can send email** (`SMTP_URL`). Otherwise a server
  without one would lock everybody out.
- **The link holds a signed token and no row is stored.** It names the user and
  the address, so it stops counting once that address does.
- **A new address takes effect once it is confirmed.** A typing mistake
  can't cut anyone off from their account. It also takes the password, so that a
  stolen session can't move the account.
- **Deleting is at once and for good**, after the password. All or nothing:
  files first, then the user's row, and the database deletes the rest.
- **The privacy policy describes the software.** Whoever hosts it adds their
  name and address with two settings, and answers for it.

## Alternatives
- **No sign-in until confirmed.** Simpler to explain, but loses people whose
  email is slow, and blocks servers without mail.
- **Thirty days to change your mind.** Protects against regret, but keeps data
  that someone asked to be rid of, and needs a job that cleans up.

## Consequences
- Every new table with users' data must reference `users` with `ON DELETE
  CASCADE`. A test checks it.
- Every new route that reaches outside needs `@ConfirmedEmail()`.
- Setting `SMTP_URL` on a running server asks the users who signed up without it
  to confirm.
- There are no terms of use. Whoever offers Relatrix to others writes their own.
