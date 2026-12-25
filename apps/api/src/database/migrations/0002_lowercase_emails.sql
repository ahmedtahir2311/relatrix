-- Sign-in looks up the lowercase email, but changing an email in the profile
-- used to store it as typed, which locked the account out. Two accounts that
-- differ only in capitals are left alone: which one keeps the email is not
-- something a migration can decide.
UPDATE "users" AS u SET "email" = lower(u."email")
WHERE u."email" <> lower(u."email")
  AND NOT EXISTS (
    SELECT 1 FROM "users" AS other
    WHERE other."id" <> u."id" AND lower(other."email") = lower(u."email")
  );
