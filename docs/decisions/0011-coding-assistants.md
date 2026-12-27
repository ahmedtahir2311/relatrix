# 0011. Coding assistants work through access keys and proposals

- Status: Accepted
- Date: 2026-12-27

## Context
U11 lets Claude Code, Cursor and others read a design, change it and make data.
An assistant acts on text it reads, so it can be talked into things. It also
works while nobody is watching, and a sign-in session gives it everything.

## Decision
The API serves the Model Context Protocol at `/api/mcp`, with the official
TypeScript SDK. A program opens it with an access key, never with a session,
and a key opens nothing else.

A key names the schemas it may see. Everything more is off until the user turns
it on: proposing changes, making data, and each database that data may go to.
A tool the key does not allow is not offered at all.

An assistant changes nothing. It sends SQL, which is read into the design by the
same parser as the editor's SQL tool and never run on a database. The result
waits as a proposal until the user accepts it in the editor, where undo takes it
back. Defaults that are SQL expressions are left out, since accepting one could
later run it.

Each call is logged with the key's name, and the log is kept for 90 days.

## Alternatives
- **OAuth.** Nicer to connect with, but needs an authorization server first. The
  MCP route can add it later beside the keys.
- **A program on the user's computer.** No open route, but one more thing to
  install, and it would hold a session.
- **Letting assistants edit directly, with undo.** A bad change would be found
  late, or not at all.

## Consequences
- Data goes into an allowed database without asking each time, so the key dialog
  says to choose test databases only.
- Nothing pushes a new proposal to an open editor. It asks every ten seconds.
- A design can't hold everything SQL can. The assistant is told what was left out,
  and so is the user.
