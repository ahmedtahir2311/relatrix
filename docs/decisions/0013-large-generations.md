# 0013. Large generations run in a thread and end up in files

- Status: Accepted
- Date: 2026-12-28

## Context
A job made at most 10,000 rows a table. The rows were built in the API's own
thread, which answered nobody meanwhile, and the export was one string in the
job's database row. Neither works for large jobs.

## Decision
Each job gets a worker thread with a memory limit (`GENERATION_MEMORY_MB`). It
builds the rows and hands over the result in pieces of at most 1,000 rows, each
when it is asked for, so that little is in memory twice. Direct seeding runs the
pieces in one transaction.

An export goes through a temporary file into a `FileStore`: a folder, or any
service that speaks S3. In production one of them has to be chosen, because a
container's own folder is lost with it.

A table can have 100,000 rows and a job 500,000. The total keeps the largest job
at about 800 MB and half a minute. To find a parent with room for one more
child, the engine now searches a tree instead of a list; the rows are the same
as before for the same seed.

## Alternatives
- **Writing rows to disk while they are made.** No limit on the total, but links,
  totals and facts need rows that were made earlier, so most stay in memory anyway.
- **Links that download straight from S3.** Saves traffic through the API, but
  the link works for whoever has it, and a folder can't offer the same.

## Consequences
- Several API processes need a bucket or a shared folder.
- Files are deleted with their job. A crash between storing the file and saving
  the job can leave one behind until the job is deleted.
- Exports made before this stay in their database row and still download.
- A relationship's highest maximum, 10,000, now means any number.
