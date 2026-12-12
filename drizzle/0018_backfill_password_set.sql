-- Accounts created by "Continue with Google/Apple" before password_set existed were given the default (true),
-- so they were asked for a "current password" they never had. Such an account is the only kind whose email is
-- verified in the same instant it is created (branch logins also are, but have a password set by the vendor).
UPDATE `users` SET `password_set` = false
WHERE `password_set` = true
  AND `email_verified_at` IS NOT NULL
  AND abs(`email_verified_at` - `created_at`) <= 2
  AND `created_at` >= 1796083200
  AND `is_super_admin` = false
  AND `role` != 'admin'
  AND `id` NOT IN (SELECT `account_user_id` FROM `vendor_branches` WHERE `account_user_id` IS NOT NULL);
