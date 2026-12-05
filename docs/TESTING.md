# Crowdfund test results

Automated tests for the Laravel API (PHPUnit 12 through `php artisan test`). Each row below is one test method; tests that run several cases (data sets) are one row, and the Actual Result says how many cases passed. **Actual Result and Status come from a real run**, read from its JUnit log by `crowdfund-api/scripts/test-table.py`.

| | |
|---|---|
| Run | 2026-12-05 10:50 UTC |
| Command | `php artisan test --log-junit junit.xml` in `crowdfund-api` |
| Environment | PHP 8.5.4, Laravel 13, MySQL 8.4, Linux |
| Database | `crowdfund_test` only (forced in `phpunit.xml`; `tests/TestCase.php` refuses any database not ending in `_test`), rebuilt for every run |
| Outside services | None in the automated tests: Modem Pay is simulated (faked from its documentation), real HTTP calls are blocked and test keys are made up |
| Result | **102 of 102 test cases passed** (76 test methods, 508 assertions) |

## Test plan

| Item | Plan |
|---|---|
| Objective | Show that the system meets every functional requirement (FR-01 to FR-14) and non-functional requirement (NFR-01 to NFR-08) through the acceptance criteria in the report (Section 3.4), covering the use cases and user stories. |
| In scope | Registration and login, phone-number rules, funds, donations and the backup route, duplicate transaction IDs, owner confirmation and the status log, admin actions, roles and permissions, the Modem Pay integration and its webhook, payouts, image compression, and the payment and payout screens in a browser. |
| Out of scope | The wallet apps themselves; Modem Pay's own service beyond one manual end-to-end test; Modem Pay live mode; load and penetration testing; automated tests of the React pages other than the payment and payout screens (checked by hand). |
| Test levels and types | Unit tests (phone rules, image conversion); feature tests that send real HTTP requests to the API and check responses, validation messages, status codes, authorisation and database state; the browser check below (headless Chromium, desktop and phone); one manual end-to-end payment against Modem Pay's test service (D7 to D9); lint and build of the website. |
| Traceability | Test IDs by area (AUTH, PHONE, FUND, DON, DUP, REP, OWN, ADM, PERM, MP, PAY, SPD, SITE; UI for the browser check). The report maps every requirement to the IDs that check it. Reliability (NFR-08): MP-05 to MP-07, MP-10, MP-12 to MP-14, DUP-02, OWN-01, OWN-04, PAY-03. |
| Environment | See the run details above. Tests use only `crowdfund_test`; the browser check runs a separate copy of the app on that database. |
| Test data | Made-up users and funds created by each test and rolled back afterwards; the browser check wipes and seeds `crowdfund_test` with made-up people (`scripts/browser-seed.php`). No real user data. Modem Pay keys are made up and its responses simulated. |
| When tests run | The full automated suite after every code change, before it is committed; the browser check after changes to the payment or payout screens. This file is regenerated from the latest run. |
| Entry criteria | `crowdfund_test` exists and the app's MySQL user can use it (`scripts/setup-test-db.sh` prints OK); `composer install` and `npm install` have been run. |
| Pass (exit) criteria | Every automated test case passes; every browser check passes; each requirement has at least one passing test; every failure met is recorded below with its cause, fix and retest. |
| Risks | Unstable internet can time out the browser check's real redirect to Modem Pay (the app fails cleanly; the check is rerun); Modem Pay's real service was exercised only once; screens outside the browser check rely on manual checks. |

## Summary by area

| Area | Test cases | Passed | Failed |
|---|---|---|---|
| Register and log in | 8 | 8 | 0 |
| Phone numbers | 15 | 15 | 0 |
| Start a fund | 6 | 6 | 0 |
| Donate | 10 | 10 | 0 |
| Duplicate transaction ID | 2 | 2 | 0 |
| Repeat donations | 1 | 1 | 0 |
| Owner confirm / reject | 4 | 4 | 0 |
| Admin actions | 6 | 6 | 0 |
| Permissions | 19 | 19 | 0 |
| Modem Pay (test mode) | 17 | 17 | 0 |
| Payouts (simulated) | 6 | 6 | 0 |
| Speed | 6 | 6 | 0 |
| Site | 2 | 2 | 0 |

## Test table

### Register and log in

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **AUTH-01**<br>`AuthTest::test_register_creates_an_account_and_returns_a_token` | Register with name, email, password and phone | Account created (201) with a login token; phone stored as "+220 871 234 567"; password stored hashed and never returned; not an admin. | As expected. (11 assertions) | Pass |
| **AUTH-02**<br>`AuthTest::test_register_validates_its_fields` | Registration validation | Bad email, short password, mismatched confirmation, empty name and an old 7-digit phone are each refused (422); no account created. | As expected. (11 assertions) | Pass |
| **AUTH-03**<br>`AuthTest::test_register_refuses_a_second_account_with_the_same_email` | Duplicate email | Second registration with the same email refused: "already exists". | As expected. (3 assertions) | Pass |
| **AUTH-04**<br>`AuthTest::test_register_cannot_make_itself_admin` | Cannot self-register as admin | Sending is_admin=true still creates a normal user. | As expected. (2 assertions) | Pass |
| **AUTH-05**<br>`AuthTest::test_login_with_the_right_password_returns_a_token_that_works` | Log in | Correct password returns a token; GET /api/auth/me with it returns the same user. | As expected. (4 assertions) | Pass |
| **AUTH-06**<br>`AuthTest::test_login_with_a_wrong_password_or_unknown_email_fails` | Wrong password / unknown email | Both refused with the same message "Wrong email or password." (does not reveal which accounts exist). | As expected. (5 assertions) | Pass |
| **AUTH-07**<br>`AuthTest::test_suspended_users_cannot_log_in` | Suspended user logs in | Refused with 403. | As expected. (1 assertions) | Pass |
| **AUTH-08**<br>`AuthTest::test_logout_revokes_the_token` | Log out | Token deleted. | As expected. (2 assertions) | Pass |

### Phone numbers

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **PHONE-01**<br>`GambianPhoneTest::test_accepted_numbers_are_stored_in_one_format` | Accepted Gambian numbers (6 cases: Africell 87, QCell 83 with +220, Comium 86 with 00220, 220 prefix, Gamcel 7-digit, Gamcel with +220) | Each accepted, stored as "+220 XXX XXXX"/"+220 XXX XXX" and its network recognised. | As expected in all 6 cases. (18 assertions) | Pass |
| **PHONE-02**<br>`GambianPhoneTest::test_refused_numbers_explain_why` | Refused numbers (6 cases: old 7-digit, old 7-digit with +220, unknown prefix 77, too short, letters, empty) | Each refused with the right message; nothing stored. | As expected in all 6 cases. (12 assertions) | Pass |
| **PHONE-03**<br>`GambianPhoneTest::test_old_number_message_is_exactly_as_required` | Message for old 7-digit numbers | Exactly "Use the new 9-digit number, e.g. 87 XXX XXXX". | As expected. (1 assertions) | Pass |
| **PHONE-04**<br>`GambianPhoneTest::test_networks_can_be_limited_per_payment_method` | Network per payment method | AfriMoney accepts only Africell (87); QMoney only QCell (83), with a clear message otherwise. | As expected. (4 assertions) | Pass |
| **PHONE-05**<br>`FundTest::test_saving_numbers_checks_the_network_for_each_method` | Save Wave / AfriMoney / QMoney numbers on My account | Valid numbers saved in one format; AfriMoney with an 83 number, QMoney with an 87 number and an old 7-digit number refused; Gamcel 7-digit accepted for Wave. | As expected. (12 assertions) | Pass |

### Start a fund

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **FUND-01**<br>`FundTest::test_a_logged_in_owner_with_a_number_can_start_a_fund_that_waits_for_approval` | Start a fund with a photo | Created (201) with status "pending" and D0 raised; photo saved as WebP plus a 600 px card copy; not in the public list until approved. | As expected. (7 assertions) | Pass |
| **FUND-02**<br>`FundTest::test_starting_a_fund_needs_a_login_and_a_mobile_money_number` | Start a fund without login / without a payout number | Guest gets 401; a user with no saved payout number is refused with "Add a payout number…"; no fund created. | As expected. (4 assertions) | Pass |
| **FUND-03**<br>`FundTest::test_fund_fields_are_validated` | Fund form validation | Empty title, unknown category, goal 0, empty story and a PDF as photo are each refused; no fund created. | As expected. (11 assertions) | Pass |
| **FUND-04**<br>`FundTest::test_a_pending_fund_is_visible_only_to_its_owner_and_admins` | Visibility of a fund waiting for approval | Owner and admin can open it; another user gets 404. | As expected. (4 assertions) | Pass |
| **FUND-05**<br>`FundTest::test_donations_are_refused_while_a_fund_is_not_public` | Donate to an unapproved fund | Refused with 404. | As expected. (1 assertions) | Pass |
| **FUND-06**<br>`FundTest::test_my_funds_lists_every_status_with_confirmed_totals` | My funds list | Lists all the owner's funds, including pending ones, with the pending-donation count. | As expected. (6 assertions) | Pass |

### Donate

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **DON-01**<br>`DonationVerificationTest::test_a_valid_donation_is_stored_pending_with_all_details` | Record a donation | Created (201) as "pending" with amount, method, transaction ID, sender number, owner's number and payment time stored. | As expected. (8 assertions) | Pass |
| **DON-02**<br>`DonationVerificationTest::test_each_required_field_is_checked` | Missing fields (5 cases: transaction ID, amount, method, sender wallet number, payment time) | Each missing field refused (422); no donation stored. | As expected in all 5 cases. (20 assertions) | Pass |
| **DON-03**<br>`DonationVerificationTest::test_blank_values_and_bad_values_are_refused` | Bad values | Blank transaction ID, amount 0, a method the owner has no number for, an old 7-digit sender, wrong network for AfriMoney, a future time, a time 40 days ago and an invalid date are each refused. | As expected. (17 assertions) | Pass |
| **DON-04**<br>`DonationVerificationTest::test_a_screenshot_is_compressed_and_stored_privately` | Optional payment screenshot | Stored on the private disk as WebP, 1080 px wide, at most 150 KB; nothing on the public disk. | As expected. (7 assertions) | Pass |
| **DON-05**<br>`DonationVerificationTest::test_screenshots_must_be_small_images` | Screenshot limits | PDF, a fake image and a 3 MB image are refused ("2 MB"); no donation or file stored. | As expected. (8 assertions) | Pass |
| **DON-06**<br>`DonationVerificationTest::test_only_the_owner_an_admin_and_the_donor_can_open_a_screenshot` | Who can see a screenshot | Owner, admin and the donor get the image; any other user gets 404. | As expected. (7 assertions) | Pass |

### Duplicate transaction ID

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **DUP-01**<br>`DonationVerificationTest::test_a_transaction_id_can_only_be_used_once_across_all_donations` | Reuse a transaction ID | Refused on the same fund, another fund, another method and with different spacing/case ("t12 ab" = "T12AB"): "This transaction ID has already been used." Only one donation stored. | As expected. (15 assertions) | Pass |
| **DUP-02**<br>`DonationVerificationTest::test_the_database_itself_refuses_a_duplicate_transaction_id` | Database unique index | A second row with the same transaction ID is refused by MySQL itself, even with another method. | As expected. (1 assertions) | Pass |

### Repeat donations

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **REP-01**<br>`DonationVerificationTest::test_one_user_may_give_to_the_same_fund_many_times_with_different_ids` | One user donates three times to the same fund | All three accepted (different transaction IDs) and shown in that user's My donations; another user sees none of them. | As expected. (9 assertions) | Pass |

### Owner confirm / reject

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **OWN-01**<br>`DonationVerificationTest::test_the_fund_owner_can_confirm_and_reject` | Owner confirms one donation and rejects another | Statuses become "confirmed" and "rejected"; reviewer recorded; changing an already-reviewed donation gives 409. | As expected. (9 assertions) | Pass |
| **OWN-02**<br>`DonationVerificationTest::test_the_waiting_list_shows_only_pending_donations_to_my_own_funds` | "Donations waiting for you" list | Shows only pending donations to the owner's own funds, with sender number and pending count. | As expected. (8 assertions) | Pass |
| **OWN-03**<br>`DonationVerificationTest::test_only_confirmed_donations_count_toward_totals` | Totals | With one confirmed (D100), one rejected and one pending donation, the fund and site totals show D100 and 1 donation. | As expected. (9 assertions) | Pass |
| **OWN-04**<br>`DonationVerificationTest::test_every_status_change_is_logged_with_who_when_and_from_to` | Status change log | Two log rows: (none -> pending, by the donor) and (pending -> rejected, by the owner, with note and time); shown in the owner's history. | As expected. (11 assertions) | Pass |

### Admin actions

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **ADM-01**<br>`AdminTest::test_admin_login_only_works_for_admins` | Admin login | Admin gets a token; a normal user gets "Wrong email or password." | As expected. (5 assertions) | Pass |
| **ADM-02**<br>`AdminTest::test_admin_approves_hides_and_shows_a_fund` | Approve, hide and show a fund | Approve -> active and listed publicly; hide -> hidden and removed from the list; show -> active again. | As expected. (10 assertions) | Pass |
| **ADM-03**<br>`AdminTest::test_admin_suspends_a_user_who_is_then_locked_out` | Suspend and unsuspend a user | User's tokens deleted and their old token gets 401; unsuspend works. | As expected. (6 assertions) | Pass |
| **ADM-04**<br>`AdminTest::test_admin_cannot_suspend_themselves_or_another_admin` | Suspend self / another admin | Both refused (422). | As expected. (2 assertions) | Pass |
| **ADM-05**<br>`AdminTest::test_reports_can_hide_a_fund_or_be_dismissed` | Fund reports | User reports a fund once (second report refused); admin sees 1 open report, hides the fund, cannot handle the report twice (409), and can unhide the fund. | As expected. (9 assertions) | Pass |
| **ADM-06**<br>`AdminTest::test_overview_counts` | Admin dashboard counts | Shows 1 pending fund and 2 users. | As expected. (3 assertions) | Pass |

### Permissions

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **PERM-01**<br>`DonationVerificationTest::test_nobody_else_can_confirm_through_the_owner_route` | Donor, another owner or an admin uses the owner's confirm route | All get 403; donation stays pending. | As expected. (5 assertions) | Pass |
| **PERM-02**<br>`DonationVerificationTest::test_guests_and_suspended_owners_cannot_confirm` | Guest or suspended owner confirms | Guest 401, suspended owner 403; donation stays pending. | As expected. (4 assertions) | Pass |
| **PERM-03**<br>`DonationVerificationTest::test_admins_confirm_through_the_admin_route_and_owners_cannot_use_it` | Admin confirm route | Owner gets 403 on the admin route; admin confirms (200). | As expected. (4 assertions) | Pass |
| **PERM-04**<br>`PermissionsTest::test_guests_must_log_in` | Guest opens member pages (8 routes: account, my funds, my donations, waiting donations, profile, numbers, start fund, me) | Every route answers 401. | As expected in all 8 cases. (8 assertions) | Pass |
| **PERM-05**<br>`PermissionsTest::test_admin_pages_need_an_admin` | Admin pages (6 routes: overview, users, funds, donations, tips, reports) | Guest 401, normal user 403, admin 200 on every route. | As expected in all 6 cases. (18 assertions) | Pass |
| **PERM-06**<br>`PermissionsTest::test_suspended_users_are_blocked_even_with_a_valid_token` | Suspended user with a valid token | Refused with 403. | As expected. (1 assertions) | Pass |
| **PERM-07**<br>`PermissionsTest::test_public_pages_need_no_login` | Public pages | Fund list, payment methods and stats open without login (200). | As expected. (3 assertions) | Pass |

### Modem Pay (test mode)

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **MP-01**<br>`ModemPayTest::test_pay_online_creates_a_pending_donation_and_returns_the_checkout_link` | Pay with mobile money (Modem Pay) | Pending donation created; Modem Pay called with the secret key, amount, GMD and our metadata; checkout link returned; nothing counted yet. | As expected. (11 assertions) | Pass |
| **MP-02**<br>`ModemPayTest::test_funds_whose_owner_has_no_wallet_number_still_take_online_donations` | Fund whose owner has no payout number | The fund offers online payment, and an online donation is created with a checkout link and no number shown. | As expected. (5 assertions) | Pass |
| **MP-03**<br>`ModemPayTest::test_online_payment_is_off_without_a_test_key_and_live_keys_are_refused` | No key or a live key | Online option hidden and the endpoint answers 404; Modem Pay never called. | As expected. (8 assertions) | Pass |
| **MP-04**<br>`ModemPayTest::test_online_amount_must_be_at_least_the_modem_pay_minimum` | Minimum amount | D5 and a missing amount refused ("at least D10"). | As expected. (7 assertions) | Pass |
| **MP-05**<br>`ModemPayTest::test_if_modem_pay_fails_no_donation_is_left_behind` | Modem Pay refuses the payment | 502; no donation left. | As expected. (2 assertions) | Pass |
| **MP-06**<br>`ModemPayTest::test_if_modem_pay_cannot_be_reached_no_donation_is_left_behind` | Modem Pay unreachable (connection timeout) | 502 with "Online payment is not available right now…"; no donation left. | As expected. (3 assertions) | Pass |
| **MP-07**<br>`ModemPayTest::test_modem_pays_reason_for_refusing_is_logged` | Modem Pay refuses with a reason (key without payments:write) | 502; the log records HTTP 403 and Modem Pay's reason; no donation left. | As expected. (3 assertions) | Pass |
| **MP-08**<br>`ModemPayTest::test_a_checkout_link_outside_modem_pay_is_refused` | Checkout link not on modempay.com | 502; donor is not sent there; no donation left. | As expected. (2 assertions) | Pass |
| **MP-09**<br>`ModemPayTest::test_a_webhook_with_a_bad_signature_changes_nothing` | Webhook with a bad signature | Wrong secret, empty, non-hex and a changed body all get 400; donation stays pending; nothing recorded. | As expected. (8 assertions) | Pass |
| **MP-10**<br>`ModemPayTest::test_the_webhook_refuses_everything_until_its_secret_is_set` | Webhook before the secret is set | 503; donation stays pending. | As expected. (3 assertions) | Pass |
| **MP-11**<br>`ModemPayTest::test_a_successful_charge_confirms_the_donation` | Successful charge | Donation confirmed by "system" with Modem Pay's reference as transaction ID; counted in the total; logged. | As expected. (13 assertions) | Pass |
| **MP-12**<br>`ModemPayTest::test_a_duplicate_webhook_is_handled_only_once` | Same webhook delivered three times | First confirms; the next two answer "duplicate"; one event row, two history lines, D450 counted once. | As expected. (10 assertions) | Pass |
| **MP-13**<br>`ModemPayTest::test_a_failed_payment_does_not_confirm_and_an_expired_one_is_rejected` | Failed, then expired payment | Failed charge leaves it pending; expiry rejects it; a late success cannot revive it; nothing counted. | As expected. (12 assertions) | Pass |
| **MP-14**<br>`ModemPayTest::test_a_wrong_amount_live_payment_or_unknown_reference_never_confirms` | Wrong amount, wrong currency, live-mode event, guessed reference | None of them confirms; donation stays pending. | As expected. (7 assertions) | Pass |
| **MP-15**<br>`ModemPayTest::test_the_webhook_never_touches_manual_wallet_donations` | Webhook naming a wallet donation | Ignored; wallet donation stays pending for the owner. | As expected. (4 assertions) | Pass |
| **MP-16**<br>`ModemPayTest::test_owners_confirm_wallet_transfers_but_not_online_payments` | Owner flow kept | Owner's waiting list shows only the wallet donation; confirming the online one gives 409; the wallet one can be confirmed. | As expected. (9 assertions) | Pass |
| **MP-17**<br>`ModemPayTest::test_returning_from_checkout_only_redirects_and_changes_nothing` | Return from checkout | Redirects to the fund page (done/cancelled); unknown result 404; status unchanged. | As expected. (7 assertions) | Pass |

### Payouts (simulated)

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **PAY-01**<br>`PayoutTest::test_only_confirmed_online_donations_count_as_collected` | Collected online | Only confirmed Modem Pay donations count (D500); pending, rejected and wallet donations do not. | As expected. (7 assertions) | Pass |
| **PAY-02**<br>`PayoutTest::test_admin_records_a_simulated_payout_and_the_balance_drops` | Admin records a payout | 201; payout marked simulated and recorded by the admin; paid out D300, balance D200; message says no money was moved. | As expected. (11 assertions) | Pass |
| **PAY-03**<br>`PayoutTest::test_a_payout_cannot_exceed_the_balance` | Payout larger than the balance | Refused ("at most D100.00"); a fund with no online money can't be paid out. | As expected. (8 assertions) | Pass |
| **PAY-04**<br>`PayoutTest::test_payout_amount_is_validated` | Payout validation | Missing, zero, negative and non-numeric amounts and a note over 255 characters are refused; nothing recorded. | As expected. (11 assertions) | Pass |
| **PAY-05**<br>`PayoutTest::test_only_admins_can_see_or_record_payouts` | Who may see or record payouts | Guest 401; a normal user, even the fund's owner, 403; nothing recorded. | As expected. (5 assertions) | Pass |
| **PAY-06**<br>`PayoutTest::test_the_owner_sees_collected_paid_out_and_balance_in_my_funds` | Owner view | My funds shows D500 collected online, D150 paid out, D350 balance. | As expected. (5 assertions) | Pass |

### Speed

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **SPD-01**<br>`WebpImageTest::test_large_photo_is_scaled_to_the_width_and_fits_the_budget` | Fund photo compression | Large photo becomes WebP at the set width and within the size budget. | As expected. (8 assertions) | Pass |
| **SPD-02**<br>`WebpImageTest::test_small_photo_is_not_enlarged` | Small photo | Kept at its own width (400 px). | As expected. (1 assertions) | Pass |
| **SPD-03**<br>`WebpImageTest::test_something_that_is_not_an_image_is_rejected` | Not an image | Refused. | As expected. (1 assertions) | Pass |
| **SPD-04**<br>`WebpImageTest::test_card_path_sits_next_to_the_full_photo` | Card image name | "funds/abc.webp" -> "funds/abc-600.webp"; none for old JPGs or no photo. | As expected. (3 assertions) | Pass |
| **SPD-05**<br>`CompressResponseTest::test_large_json_is_gzipped_when_the_browser_accepts_it` | Gzip of large responses | Gzipped with "Vary: Accept-Encoding"; unzips to the same data. | As expected. (4 assertions) | Pass |
| **SPD-06**<br>`CompressResponseTest::test_not_gzipped_without_accept_encoding_or_when_small` | No gzip when not wanted | Not gzipped without Accept-Encoding or for small responses. | As expected. (2 assertions) | Pass |

### Site

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **SITE-01**<br>`ExampleTest::test_the_application_returns_a_successful_response` | Home page | GET / answers 200. | As expected. (1 assertions) | Pass |
| **SITE-02**<br>`ExampleTest::test_that_true_is_true` | Test runner works (Laravel's sample unit test) | Passes. | As expected. (1 assertions) | Pass |

## Browser check (desktop and phone)

A real browser (headless Chromium) driven by `crowdfund-ui/scripts/browser-check.mjs` against a copy of the app on the test database, at desktop (1280×900) and phone (390×844, touch) sizes. The online steps make real Modem Pay **test-mode** payment intents and check the redirect to Modem Pay's checkout. Run: 2026-12-04 23:06 UTC. **Result: 58 of 58 checks passed.**

| Test Case | Functionality | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| **UI-01** | Desktop | fund (no payout number): one "Pay with mobile money" button, no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-02** | Desktop | fund page: hint says the wallet is chosen on Modem Pay's page | As expected. | Pass |
| **UI-03** | Desktop | fund page: no sideways scroll | As expected. | Pass |
| **UI-04** | Desktop | sheet: no separate wallet choices; button reads "Pay D100 with mobile money" | As expected. | Pass |
| **UI-05** | Desktop | sheet: no number shown to the donor | As expected. | Pass |
| **UI-06** | Desktop | sheet: no sideways scroll | As expected. | Pass |
| **UI-07** | Desktop | sheet: tapping Pay redirects to Modem Pay's checkout (wallet chosen there) | As expected. | Pass |
| **UI-08** | Desktop | fund (with payout number): "Other ways to pay" link present and closed by default | As expected. | Pass |
| **UI-09** | Desktop | fund: opened "Other ways to pay" offers the owner's Wave number as a backup | As expected. | Pass |
| **UI-10** | Desktop | backup: sheet opens with "Other ways to pay" open and Wave selected | As expected. | Pass |
| **UI-11** | Desktop | backup: owner-confirms flow still shows the owner's number and asks for the transaction ID | As expected. | Pass |
| **UI-12** | Desktop | home card (no payout number): takes donations, one "Pay D250 with mobile money" button, no wallet choices | As expected. | Pass |
| **UI-13** | Desktop | home page: no sideways scroll | As expected. | Pass |
| **UI-14** | Desktop | home card: tapping Pay redirects to Modem Pay's checkout | As expected. | Pass |
| **UI-15** | Desktop | home card (with payout number): "Other ways to pay" closed, no visible wallet choices | As expected. | Pass |
| **UI-16** | Desktop | home card backup: Wave shows the owner's number, button "Continue with Wave" | As expected. | Pass |
| **UI-17** | Desktop | page /#/: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-18** | Desktop | page /#/browse: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-19** | Desktop | page /#/fund/1: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-20** | Desktop | page /#/fund/2: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-21** | Desktop | page /#/how-it-works: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-22** | Desktop | page /#/faq: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-23** | Desktop | page /#/about: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-24** | Desktop | page /#/terms: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-25** | Desktop | admin: simulated payout recorded; page says real payouts need a business account and identity checks | As expected. | Pass |
| **UI-26** | Desktop | admin payouts: no sideways scroll | As expected. | Pass |
| **UI-27** | Desktop | owner: My funds shows collected online, paid out and balance | As expected. | Pass |
| **UI-28** | Desktop | My account: section is called "My payout numbers" | As expected. | Pass |
| **UI-29** | Desktop | my account: no sideways scroll | As expected. | Pass |
| **UI-30** | Phone | fund (no payout number): one "Pay with mobile money" button, no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-31** | Phone | fund page: hint says the wallet is chosen on Modem Pay's page | As expected. | Pass |
| **UI-32** | Phone | fund page: no sideways scroll | As expected. | Pass |
| **UI-33** | Phone | sheet: no separate wallet choices; button reads "Pay D100 with mobile money" | As expected. | Pass |
| **UI-34** | Phone | sheet: no number shown to the donor | As expected. | Pass |
| **UI-35** | Phone | sheet: no sideways scroll | As expected. | Pass |
| **UI-36** | Phone | sheet: tapping Pay redirects to Modem Pay's checkout (wallet chosen there) | As expected. | Pass |
| **UI-37** | Phone | fund (with payout number): "Other ways to pay" link present and closed by default | As expected. | Pass |
| **UI-38** | Phone | fund: opened "Other ways to pay" offers the owner's Wave number as a backup | As expected. | Pass |
| **UI-39** | Phone | backup: sheet opens with "Other ways to pay" open and Wave selected | As expected. | Pass |
| **UI-40** | Phone | backup: owner-confirms flow still shows the owner's number and asks for the transaction ID | As expected. | Pass |
| **UI-41** | Phone | home card (no payout number): takes donations, one "Pay D250 with mobile money" button, no wallet choices | As expected. | Pass |
| **UI-42** | Phone | home page: no sideways scroll | As expected. | Pass |
| **UI-43** | Phone | home card: tapping Pay redirects to Modem Pay's checkout | As expected. | Pass |
| **UI-44** | Phone | home card (with payout number): "Other ways to pay" closed, no visible wallet choices | As expected. | Pass |
| **UI-45** | Phone | home card backup: Wave shows the owner's number, button "Continue with Wave" | As expected. | Pass |
| **UI-46** | Phone | page /#/: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-47** | Phone | page /#/browse: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-48** | Phone | page /#/fund/1: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-49** | Phone | page /#/fund/2: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-50** | Phone | page /#/how-it-works: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-51** | Phone | page /#/faq: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-52** | Phone | page /#/about: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-53** | Phone | page /#/terms: no separate Wave/AfriMoney/QMoney choices | As expected. | Pass |
| **UI-54** | Phone | admin: simulated payout recorded; page says real payouts need a business account and identity checks | As expected. | Pass |
| **UI-55** | Phone | admin payouts: no sideways scroll | As expected. | Pass |
| **UI-56** | Phone | owner: My funds shows collected online, paid out and balance | As expected. | Pass |
| **UI-57** | Phone | My account: section is called "My payout numbers" | As expected. | Pass |
| **UI-58** | Phone | my account: no sideways scroll | As expected. | Pass |

## Problems found, fixes and retests

Real failures met while building and testing, in the order they happened.

| # | Found by | Problem (actual result) | Cause | Fix | Retest |
|---|---|---|---|---|---|
| D1 | `WebpImageTest` (speed work) | The photo-compression test failed: the converted photo came out 452 px wide instead of the expected width. | Test data: the test used random noise, which can't be compressed, so the code correctly shrank the picture to stay under 97 KB. Real photos compress far better. | The test now draws a photo-like image (stripes and shapes) and checks colours relative to the image size. The code was not changed. | Passed. |
| D2 | Browser check of the Job 2 pages | Donation status labels showed as "Waiting For Confirmation" (every word capitalised). | A shared CSS rule (`text-transform: capitalize`) applied to the new status labels. | Added `.my-donation .status { text-transform: none }`. | Re-checked in headless Chromium: "Waiting for confirmation". |
| D3 | First run of the feature tests | All database tests stopped with "Access denied for user 'crowdfund'@'localhost' to database 'crowdfund_test'". | The separate test database did not exist yet. | Added `scripts/setup-test-db.sh` and ran it (sudo part run by the owner of the machine). | 79 of 79 passed. |
| D4 | `ModemPayTest::test_a_successful_charge_confirms_the_donation` | Expected the last history entry to be by "system", got "donor". | Test bug: the history relation is already sorted oldest first, so `latest('id')->first()` returned the first entry. | Test changed to take the last entry. | 93 of 93 passed. |
| D5 | Recording the examples for `docs/API.md` | The admin user page showed the payment method of an online donation as "—" instead of "Modem Pay". | `Admin/UserController` looked labels up only among the wallet methods. | Uses the shared `DonationView::methodLabel()`; an assertion was added to `ModemPayTest`. | All tests passed (commit d91020c). |
| D6 | Test run on 2026-12-03 | 71 database tests stopped again with "Access denied for user 'crowdfund'@'localhost' to database 'crowdfund_test'"; the 22 tests without a database passed. | `.env` was switched from the MySQL `root` user back to `crowdfund`, which had no rights on `crowdfund_test`. A first grant made in MySQL Workbench did not reach the `crowdfund`@`localhost` account the app uses (`SHOW GRANTS` from the app's connection showed only the `crowdfund` database). | Access granted to `crowdfund`@`localhost` on `crowdfund_test` only, in MySQL Workbench. `scripts/setup-test-db.sh` was changed to just check this access (no root, sudo or password), printing the SQL an admin must run if it is missing. | `setup-test-db.sh` printed OK; the full run above passed. |
| D7 | First real Modem Pay test payment (2026-12-03, about 20:02 UTC) | "Pay online" failed: Modem Pay refused to create the payment with HTTP 403, so the donor was told online payment was not available. No donation was left behind. | The Modem Pay test secret key was a restricted key without the `payments:write` permission (Modem Pay's own reply, once the app logged it). | The key was given `payments:write` in the Modem Pay dashboard. The app now logs Modem Pay's reason when it refuses a payment, with keys stripped (commit a7fca27). | A payment-creation check with the key on 2026-12-04 returned HTTP 201; the new test for the logged reason passes. |
| D8 | Real test payment attempts during unstable internet (2026-12-03, 20:09 UTC) | The connection to api.modempay.com timed out; the donor got a server error (500) and two donations were left Pending without a Modem Pay payment. | A connection timeout raises a different exception from a refusal, and the code did not catch it. | Timeouts and DNS failures now give the same clean failure; the controller removes the donation on any failure; new test; the two stuck test donations were deleted (commit a7fca27). | The new test passes; two later real attempts that hit a DNS timeout (21:31 and 21:32 UTC) failed cleanly and left no donation. |
| D9 | Real test payment, donation #38 (2026-12-04) | Modem Pay reported the payment successful (13:43 UTC), but every webhook delivery was refused with 400 "Invalid signature", so the donation stayed Pending. | The running `php artisan serve --no-reload` had been started before the webhook secret in `.env` was updated, and kept the old secret (the secrets' fingerprints differed). The signing method itself matched Modem Pay's documentation and SDK. | The server was restarted. The README now says to restart after changing `.env`, and refused webhooks are logged with the reason, without secrets (commits 9f373f5, 40eaf65). | The resent webhook was accepted at 14:27:47 UTC: donation #38 was confirmed by "system" with Modem Pay's reference, and the fund total updated. |
| D10 | Browser check of online-first donating (2026-12-04) | The fund page still said "Every donation is confirmed by the organizer, once the money is in their wallet", which is wrong for online payments; About, FAQ, How it works and Terms likewise described only transfers to the organizer. | The text was written before online payment became the first and default way to give. | The fund page, About, FAQ, How it works and Terms now describe both ways to give: online, confirmed by Modem Pay (test mode, payouts simulated), and mobile money to the organizer, who confirms it (commit b09a9e6). | Browser check rerun: 42 of 42 checks passed, and the built site carries the new text. |

## What these tests do not cover

- The React pages have no unit tests. The online payment and payout screens are covered by the browser check above (desktop and phone); the other pages were checked by hand and with headless Chromium scripts during development (`npm run lint` and `npm run build` pass).
- Payments themselves: wallet transfers happen outside the site, and the owner confirms them by hand because Wave, AfriMoney and QMoney offer no public way to verify a transaction ID.
- Payouts are simulated records: no money is transferred. Real payouts would need a Modem Pay business account and identity checks of fund owners.
- The automated Modem Pay tests use simulated Modem Pay responses. Separately, Modem Pay was tested end-to-end once by hand against Modem Pay's test service (not live) on 4 December 2026: a D100 test payment on fund #2 was confirmed by Modem Pay's signed webhook (see D7 to D9). Failed, cancelled and expired payments have only been tested with simulated responses.

## Screenshots to add


- [INSERT SCREENSHOT: terminal showing `php artisan test` with every test passing]
- [INSERT SCREENSHOT: register form showing the error "Use the new 9-digit number, e.g. 87 XXX XXXX"]
- [INSERT SCREENSHOT: donate form showing "This transaction ID has already been used."]
- [INSERT SCREENSHOT: My donations with two donations to the same fund (pending and confirmed)]
- [INSERT SCREENSHOT: My funds, "Donations waiting for you" with Confirm and Reject]
- [INSERT SCREENSHOT: a donation's History showing who changed the status and when]
- [INSERT SCREENSHOT: admin Funds page approving a fund]
- [INSERT SCREENSHOT: admin Users page suspending a user]
- [INSERT SCREENSHOT: a normal user opening #/admin and being refused]
