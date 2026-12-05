#!/usr/bin/env python3
"""
Builds docs/TESTING.md (the test table) from a real PHPUnit run.

    cd crowdfund-api
    php artisan test --log-junit /tmp/junit.xml
    python3 scripts/test-table.py /tmp/junit.xml ../docs/TESTING.md [/tmp/browser-out/results.json]

The optional third file is the results of crowdfund-ui/scripts/browser-check.mjs (a real
browser run at desktop and phone sizes); its rows are added as a separate section.

"Actual Result" and "Status" come only from the JUnit file. The Functionality
and Expected Result columns are written below, one entry per test.
"""
import platform
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from collections import OrderedDict
from datetime import datetime, timezone

# (class, method) -> (area, functionality, expected result)
CASES = OrderedDict([
    # ---- Registration and login
    (('AuthTest', 'test_register_creates_an_account_and_returns_a_token'), ('Register and log in', 'Register with name, email, password and phone', 'Account created (201) with a login token; phone stored as "+220 871 234 567"; password stored hashed and never returned; not an admin.')),
    (('AuthTest', 'test_register_validates_its_fields'), ('Register and log in', 'Registration validation', 'Bad email, short password, mismatched confirmation, empty name and an old 7-digit phone are each refused (422); no account created.')),
    (('AuthTest', 'test_register_refuses_a_second_account_with_the_same_email'), ('Register and log in', 'Duplicate email', 'Second registration with the same email refused: "already exists".')),
    (('AuthTest', 'test_register_cannot_make_itself_admin'), ('Register and log in', 'Cannot self-register as admin', 'Sending is_admin=true still creates a normal user.')),
    (('AuthTest', 'test_login_with_the_right_password_returns_a_token_that_works'), ('Register and log in', 'Log in', 'Correct password returns a token; GET /api/auth/me with it returns the same user.')),
    (('AuthTest', 'test_login_with_a_wrong_password_or_unknown_email_fails'), ('Register and log in', 'Wrong password / unknown email', 'Both refused with the same message "Wrong email or password." (does not reveal which accounts exist).')),
    (('AuthTest', 'test_suspended_users_cannot_log_in'), ('Register and log in', 'Suspended user logs in', 'Refused with 403.')),
    (('AuthTest', 'test_logout_revokes_the_token'), ('Register and log in', 'Log out', 'Token deleted.')),
    # ---- Phone numbers
    (('GambianPhoneTest', 'test_accepted_numbers_are_stored_in_one_format'), ('Phone numbers', 'Accepted Gambian numbers (6 cases: Africell 87, QCell 83 with +220, Comium 86 with 00220, 220 prefix, Gamcel 7-digit, Gamcel with +220)', 'Each accepted, stored as "+220 XXX XXXX"/"+220 XXX XXX" and its network recognised.')),
    (('GambianPhoneTest', 'test_refused_numbers_explain_why'), ('Phone numbers', 'Refused numbers (6 cases: old 7-digit, old 7-digit with +220, unknown prefix 77, too short, letters, empty)', 'Each refused with the right message; nothing stored.')),
    (('GambianPhoneTest', 'test_old_number_message_is_exactly_as_required'), ('Phone numbers', 'Message for old 7-digit numbers', 'Exactly "Use the new 9-digit number, e.g. 87 XXX XXXX".')),
    (('GambianPhoneTest', 'test_networks_can_be_limited_per_payment_method'), ('Phone numbers', 'Network per payment method', 'AfriMoney accepts only Africell (87); QMoney only QCell (83), with a clear message otherwise.')),
    (('FundTest', 'test_saving_numbers_checks_the_network_for_each_method'), ('Phone numbers', 'Save Wave / AfriMoney / QMoney numbers on My account', 'Valid numbers saved in one format; AfriMoney with an 83 number, QMoney with an 87 number and an old 7-digit number refused; Gamcel 7-digit accepted for Wave.')),
    # ---- Funds
    (('FundTest', 'test_a_logged_in_owner_with_a_number_can_start_a_fund_that_waits_for_approval'), ('Start a fund', 'Start a fund with a photo', 'Created (201) with status "pending" and D0 raised; photo saved as WebP plus a 600 px card copy; not in the public list until approved.')),
    (('FundTest', 'test_starting_a_fund_needs_a_login_and_a_mobile_money_number'), ('Start a fund', 'Start a fund without login / without a payout number', 'Guest gets 401; a user with no saved payout number is refused with "Add a payout number…"; no fund created.')),
    (('FundTest', 'test_fund_fields_are_validated'), ('Start a fund', 'Fund form validation', 'Empty title, unknown category, goal 0, empty story and a PDF as photo are each refused; no fund created.')),
    (('FundTest', 'test_a_pending_fund_is_visible_only_to_its_owner_and_admins'), ('Start a fund', 'Visibility of a fund waiting for approval', 'Owner and admin can open it; another user gets 404.')),
    (('FundTest', 'test_donations_are_refused_while_a_fund_is_not_public'), ('Start a fund', 'Donate to an unapproved fund', 'Refused with 404.')),
    (('FundTest', 'test_my_funds_lists_every_status_with_confirmed_totals'), ('Start a fund', 'My funds list', 'Lists all the owner\'s funds, including pending ones, with the pending-donation count.')),
    # ---- Donating
    (('DonationVerificationTest', 'test_a_valid_donation_is_stored_pending_with_all_details'), ('Donate', 'Record a donation', 'Created (201) as "pending" with amount, method, transaction ID, sender number, owner\'s number and payment time stored.')),
    (('DonationVerificationTest', 'test_each_required_field_is_checked'), ('Donate', 'Missing fields (5 cases: transaction ID, amount, method, sender wallet number, payment time)', 'Each missing field refused (422); no donation stored.')),
    (('DonationVerificationTest', 'test_blank_values_and_bad_values_are_refused'), ('Donate', 'Bad values', 'Blank transaction ID, amount 0, a method the owner has no number for, an old 7-digit sender, wrong network for AfriMoney, a future time, a time 40 days ago and an invalid date are each refused.')),
    (('DonationVerificationTest', 'test_a_screenshot_is_compressed_and_stored_privately'), ('Donate', 'Optional payment screenshot', 'Stored on the private disk as WebP, 1080 px wide, at most 150 KB; nothing on the public disk.')),
    (('DonationVerificationTest', 'test_screenshots_must_be_small_images'), ('Donate', 'Screenshot limits', 'PDF, a fake image and a 3 MB image are refused ("2 MB"); no donation or file stored.')),
    (('DonationVerificationTest', 'test_only_the_owner_an_admin_and_the_donor_can_open_a_screenshot'), ('Donate', 'Who can see a screenshot', 'Owner, admin and the donor get the image; any other user gets 404.')),
    # ---- Duplicate IDs and repeat donations
    (('DonationVerificationTest', 'test_a_transaction_id_can_only_be_used_once_across_all_donations'), ('Duplicate transaction ID', 'Reuse a transaction ID', 'Refused on the same fund, another fund, another method and with different spacing/case ("t12 ab" = "T12AB"): "This transaction ID has already been used." Only one donation stored.')),
    (('DonationVerificationTest', 'test_the_database_itself_refuses_a_duplicate_transaction_id'), ('Duplicate transaction ID', 'Database unique index', 'A second row with the same transaction ID is refused by MySQL itself, even with another method.')),
    (('DonationVerificationTest', 'test_one_user_may_give_to_the_same_fund_many_times_with_different_ids'), ('Repeat donations', 'One user donates three times to the same fund', 'All three accepted (different transaction IDs) and shown in that user\'s My donations; another user sees none of them.')),
    # ---- Owner confirms
    (('DonationVerificationTest', 'test_the_fund_owner_can_confirm_and_reject'), ('Owner confirm / reject', 'Owner confirms one donation and rejects another', 'Statuses become "confirmed" and "rejected"; reviewer recorded; changing an already-reviewed donation gives 409.')),
    (('DonationVerificationTest', 'test_the_waiting_list_shows_only_pending_donations_to_my_own_funds'), ('Owner confirm / reject', '"Donations waiting for you" list', 'Shows only pending donations to the owner\'s own funds, with sender number and pending count.')),
    (('DonationVerificationTest', 'test_only_confirmed_donations_count_toward_totals'), ('Owner confirm / reject', 'Totals', 'With one confirmed (D100), one rejected and one pending donation, the fund and site totals show D100 and 1 donation.')),
    (('DonationVerificationTest', 'test_every_status_change_is_logged_with_who_when_and_from_to'), ('Owner confirm / reject', 'Status change log', 'Two log rows: (none -> pending, by the donor) and (pending -> rejected, by the owner, with note and time); shown in the owner\'s history.')),
    (('DonationVerificationTest', 'test_nobody_else_can_confirm_through_the_owner_route'), ('Permissions', 'Donor, another owner or an admin uses the owner\'s confirm route', 'All get 403; donation stays pending.')),
    (('DonationVerificationTest', 'test_guests_and_suspended_owners_cannot_confirm'), ('Permissions', 'Guest or suspended owner confirms', 'Guest 401, suspended owner 403; donation stays pending.')),
    (('DonationVerificationTest', 'test_admins_confirm_through_the_admin_route_and_owners_cannot_use_it'), ('Permissions', 'Admin confirm route', 'Owner gets 403 on the admin route; admin confirms (200).')),
    # ---- Admin
    (('AdminTest', 'test_admin_login_only_works_for_admins'), ('Admin actions', 'Admin login', 'Admin gets a token; a normal user gets "Wrong email or password."')),
    (('AdminTest', 'test_admin_approves_hides_and_shows_a_fund'), ('Admin actions', 'Approve, hide and show a fund', 'Approve -> active and listed publicly; hide -> hidden and removed from the list; show -> active again.')),
    (('AdminTest', 'test_admin_suspends_a_user_who_is_then_locked_out'), ('Admin actions', 'Suspend and unsuspend a user', 'User\'s tokens deleted and their old token gets 401; unsuspend works.')),
    (('AdminTest', 'test_admin_cannot_suspend_themselves_or_another_admin'), ('Admin actions', 'Suspend self / another admin', 'Both refused (422).')),
    (('AdminTest', 'test_reports_can_hide_a_fund_or_be_dismissed'), ('Admin actions', 'Fund reports', 'User reports a fund once (second report refused); admin sees 1 open report, hides the fund, cannot handle the report twice (409), and can unhide the fund.')),
    (('AdminTest', 'test_overview_counts'), ('Admin actions', 'Admin dashboard counts', 'Shows 1 pending fund and 2 users.')),
    # ---- Permissions
    (('PermissionsTest', 'test_guests_must_log_in'), ('Permissions', 'Guest opens member pages (8 routes: account, my funds, my donations, waiting donations, profile, numbers, start fund, me)', 'Every route answers 401.')),
    (('PermissionsTest', 'test_admin_pages_need_an_admin'), ('Permissions', 'Admin pages (6 routes: overview, users, funds, donations, tips, reports)', 'Guest 401, normal user 403, admin 200 on every route.')),
    (('PermissionsTest', 'test_suspended_users_are_blocked_even_with_a_valid_token'), ('Permissions', 'Suspended user with a valid token', 'Refused with 403.')),
    (('PermissionsTest', 'test_public_pages_need_no_login'), ('Permissions', 'Public pages', 'Fund list, payment methods and stats open without login (200).')),
    # ---- Modem Pay (optional, test mode)
    (('ModemPayTest', 'test_pay_online_creates_a_pending_donation_and_returns_the_checkout_link'), ('Modem Pay (test mode)', 'Pay with mobile money (Modem Pay)', 'Pending donation created; Modem Pay called with the secret key, amount, GMD and our metadata; checkout link returned; nothing counted yet.')),
    (('ModemPayTest', 'test_funds_whose_owner_has_no_wallet_number_still_take_online_donations'), ('Modem Pay (test mode)', 'Fund whose owner has no payout number', 'The fund offers online payment, and an online donation is created with a checkout link and no number shown.')),
    (('ModemPayTest', 'test_online_payment_is_off_without_a_test_key_and_live_keys_are_refused'), ('Modem Pay (test mode)', 'No key or a live key', 'Online option hidden and the endpoint answers 404; Modem Pay never called.')),
    (('ModemPayTest', 'test_online_amount_must_be_at_least_the_modem_pay_minimum'), ('Modem Pay (test mode)', 'Minimum amount', 'D5 and a missing amount refused ("at least D10").')),
    (('ModemPayTest', 'test_if_modem_pay_fails_no_donation_is_left_behind'), ('Modem Pay (test mode)', 'Modem Pay refuses the payment', '502; no donation left.')),
    (('ModemPayTest', 'test_if_modem_pay_cannot_be_reached_no_donation_is_left_behind'), ('Modem Pay (test mode)', 'Modem Pay unreachable (connection timeout)', '502 with "Online payment is not available right now…"; no donation left.')),
    (('ModemPayTest', 'test_modem_pays_reason_for_refusing_is_logged'), ('Modem Pay (test mode)', 'Modem Pay refuses with a reason (key without payments:write)', '502; the log records HTTP 403 and Modem Pay\'s reason; no donation left.')),
    (('ModemPayTest', 'test_a_checkout_link_outside_modem_pay_is_refused'), ('Modem Pay (test mode)', 'Checkout link not on modempay.com', '502; donor is not sent there; no donation left.')),
    (('ModemPayTest', 'test_a_webhook_with_a_bad_signature_changes_nothing'), ('Modem Pay (test mode)', 'Webhook with a bad signature', 'Wrong secret, empty, non-hex and a changed body all get 400; donation stays pending; nothing recorded.')),
    (('ModemPayTest', 'test_the_webhook_refuses_everything_until_its_secret_is_set'), ('Modem Pay (test mode)', 'Webhook before the secret is set', '503; donation stays pending.')),
    (('ModemPayTest', 'test_a_successful_charge_confirms_the_donation'), ('Modem Pay (test mode)', 'Successful charge', 'Donation confirmed by "system" with Modem Pay\'s reference as transaction ID; counted in the total; logged.')),
    (('ModemPayTest', 'test_a_duplicate_webhook_is_handled_only_once'), ('Modem Pay (test mode)', 'Same webhook delivered three times', 'First confirms; the next two answer "duplicate"; one event row, two history lines, D450 counted once.')),
    (('ModemPayTest', 'test_a_failed_payment_does_not_confirm_and_an_expired_one_is_rejected'), ('Modem Pay (test mode)', 'Failed, then expired payment', 'Failed charge leaves it pending; expiry rejects it; a late success cannot revive it; nothing counted.')),
    (('ModemPayTest', 'test_a_wrong_amount_live_payment_or_unknown_reference_never_confirms'), ('Modem Pay (test mode)', 'Wrong amount, wrong currency, live-mode event, guessed reference', 'None of them confirms; donation stays pending.')),
    (('ModemPayTest', 'test_the_webhook_never_touches_manual_wallet_donations'), ('Modem Pay (test mode)', 'Webhook naming a wallet donation', 'Ignored; wallet donation stays pending for the owner.')),
    (('ModemPayTest', 'test_owners_confirm_wallet_transfers_but_not_online_payments'), ('Modem Pay (test mode)', 'Owner flow kept', 'Owner\'s waiting list shows only the wallet donation; confirming the online one gives 409; the wallet one can be confirmed.')),
    (('ModemPayTest', 'test_returning_from_checkout_only_redirects_and_changes_nothing'), ('Modem Pay (test mode)', 'Return from checkout', 'Redirects to the fund page (done/cancelled); unknown result 404; status unchanged.')),
    # ---- Payouts (simulated)
    (('PayoutTest', 'test_only_confirmed_online_donations_count_as_collected'), ('Payouts (simulated)', 'Collected online', 'Only confirmed Modem Pay donations count (D500); pending, rejected and wallet donations do not.')),
    (('PayoutTest', 'test_admin_records_a_simulated_payout_and_the_balance_drops'), ('Payouts (simulated)', 'Admin records a payout', '201; payout marked simulated and recorded by the admin; paid out D300, balance D200; message says no money was moved.')),
    (('PayoutTest', 'test_a_payout_cannot_exceed_the_balance'), ('Payouts (simulated)', 'Payout larger than the balance', 'Refused ("at most D100.00"); a fund with no online money can\'t be paid out.')),
    (('PayoutTest', 'test_payout_amount_is_validated'), ('Payouts (simulated)', 'Payout validation', 'Missing, zero, negative and non-numeric amounts and a note over 255 characters are refused; nothing recorded.')),
    (('PayoutTest', 'test_only_admins_can_see_or_record_payouts'), ('Payouts (simulated)', 'Who may see or record payouts', 'Guest 401; a normal user, even the fund\'s owner, 403; nothing recorded.')),
    (('PayoutTest', 'test_the_owner_sees_collected_paid_out_and_balance_in_my_funds'), ('Payouts (simulated)', 'Owner view', 'My funds shows D500 collected online, D150 paid out, D350 balance.')),
    # ---- Speed and site
    (('WebpImageTest', 'test_large_photo_is_scaled_to_the_width_and_fits_the_budget'), ('Speed', 'Fund photo compression', 'Large photo becomes WebP at the set width and within the size budget.')),
    (('WebpImageTest', 'test_small_photo_is_not_enlarged'), ('Speed', 'Small photo', 'Kept at its own width (400 px).')),
    (('WebpImageTest', 'test_something_that_is_not_an_image_is_rejected'), ('Speed', 'Not an image', 'Refused.')),
    (('WebpImageTest', 'test_card_path_sits_next_to_the_full_photo'), ('Speed', 'Card image name', '"funds/abc.webp" -> "funds/abc-600.webp"; none for old JPGs or no photo.')),
    (('CompressResponseTest', 'test_large_json_is_gzipped_when_the_browser_accepts_it'), ('Speed', 'Gzip of large responses', 'Gzipped with "Vary: Accept-Encoding"; unzips to the same data.')),
    (('CompressResponseTest', 'test_not_gzipped_without_accept_encoding_or_when_small'), ('Speed', 'No gzip when not wanted', 'Not gzipped without Accept-Encoding or for small responses.')),
    (('ExampleTest', 'test_the_application_returns_a_successful_response'), ('Site', 'Home page', 'GET / answers 200.')),
    (('ExampleTest', 'test_that_true_is_true'), ('Site', 'Test runner works (Laravel\'s sample unit test)', 'Passes.')),
])

AREA_ORDER = ['Register and log in', 'Phone numbers', 'Start a fund', 'Donate', 'Duplicate transaction ID', 'Repeat donations',
              'Owner confirm / reject', 'Admin actions', 'Permissions', 'Modem Pay (test mode)', 'Payouts (simulated)', 'Speed', 'Site']
AREA_PREFIX = {'Register and log in': 'AUTH', 'Phone numbers': 'PHONE', 'Start a fund': 'FUND', 'Donate': 'DON',
               'Duplicate transaction ID': 'DUP', 'Repeat donations': 'REP', 'Owner confirm / reject': 'OWN',
               'Admin actions': 'ADM', 'Permissions': 'PERM', 'Modem Pay (test mode)': 'MP', 'Payouts (simulated)': 'PAY', 'Speed': 'SPD', 'Site': 'SITE'}

# Real problems found while building and testing, how they were fixed, and the retest.
DEFECTS = '''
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
'''

SCREENSHOTS = '''
- [INSERT SCREENSHOT: terminal showing `php artisan test` with every test passing]
- [INSERT SCREENSHOT: register form showing the error "Use the new 9-digit number, e.g. 87 XXX XXXX"]
- [INSERT SCREENSHOT: donate form showing "This transaction ID has already been used."]
- [INSERT SCREENSHOT: My donations with two donations to the same fund (pending and confirmed)]
- [INSERT SCREENSHOT: My funds, "Donations waiting for you" with Confirm and Reject]
- [INSERT SCREENSHOT: a donation's History showing who changed the status and when]
- [INSERT SCREENSHOT: admin Funds page approving a fund]
- [INSERT SCREENSHOT: admin Users page suspending a user]
- [INSERT SCREENSHOT: a normal user opening #/admin and being refused]
'''


def short(msg: str) -> str:
    # JUnit text: "Tests\\...::test_name" line, then "ExceptionClass: message", then the trace.
    lines = [l.strip() for l in (msg or '').strip().splitlines() if l.strip()]
    if lines and '::test_' in lines[0]:
        lines = lines[1:]
    first = lines[0] if lines else 'failed'
    first = re.sub(r'^[A-Za-z\\]+(Exception|Error|Failure): ', '', first)
    first = re.sub(r'\(Connection: .*', '', first).strip()
    return first[:220]


def browser_section(path: str) -> list:
    import json, os
    rows = json.load(open(path))
    when = datetime.fromtimestamp(os.path.getmtime(path), timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
    passed = sum(1 for r in rows if r['ok'])
    out = ['## Browser check (desktop and phone)\n',
           f'A real browser (headless Chromium) driven by `crowdfund-ui/scripts/browser-check.mjs` against a copy of the app on '
           f'the test database, at desktop (1280×900) and phone (390×844, touch) sizes. The online steps make real Modem Pay '
           f'**test-mode** payment intents and check the redirect to Modem Pay\'s checkout. Run: {when}. '
           f'**Result: {passed} of {len(rows)} checks passed.**\n',
           '| Test Case | Functionality | Expected Result | Actual Result | Status |\n|---|---|---|---|---|']
    for i, r in enumerate(rows, 1):
        actual = 'As expected.' if r['ok'] else ('Not as expected: ' + str(r.get('detail', ''))[:200]).replace('|', '/')
        out.append(f"| **UI-{i:02d}** | {r['size'].capitalize()} | {r['name']} | {actual} | {'Pass' if r['ok'] else '**Fail**'} |")
    out.append('')
    return out


def main(junit_path: str, out_path: str, browser_path: str | None = None) -> None:
    root = ET.parse(junit_path).getroot()
    results = OrderedDict()
    for tc in root.iter('testcase'):
        cls = tc.get('class').split('\\')[-1]
        name = tc.get('name').split(' with data set')[0]
        r = results.setdefault((cls, name), {'cases': 0, 'passed': 0, 'assertions': 0, 'errors': []})
        r['cases'] += 1
        r['assertions'] += int(tc.get('assertions') or 0)
        bad = tc.find('failure') if tc.find('failure') is not None else tc.find('error')
        if bad is None:
            r['passed'] += 1
        else:
            r['errors'].append(short(bad.text or bad.get('message')))

    missing = [k for k in results if k not in CASES]
    if missing:
        sys.exit(f'Tests with no description in scripts/test-table.py: {missing}')
    not_run = [k for k in CASES if k not in results]

    total_cases = sum(r['cases'] for r in results.values())
    total_passed = sum(r['passed'] for r in results.values())
    total_assert = sum(r['assertions'] for r in results.values())
    php = subprocess.run(['php', '-r', 'echo PHP_VERSION;'], capture_output=True, text=True).stdout.strip()
    when = datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')

    rows_by_area = OrderedDict((a, []) for a in AREA_ORDER)
    for key, (area, func, expected) in CASES.items():
        if key not in results:
            continue
        rows_by_area[area].append((key, func, expected, results[key]))

    out = []
    out.append('# Crowdfund test results\n')
    out.append('Automated tests for the Laravel API (PHPUnit 12 through `php artisan test`). Each row below is one test '
               'method; tests that run several cases (data sets) are one row, and the Actual Result says how many cases passed. '
               '**Actual Result and Status come from a real run**, read from its JUnit log by `crowdfund-api/scripts/test-table.py`.\n')
    out.append('| | |\n|---|---|')
    out.append(f'| Run | {when} |')
    out.append(f'| Command | `php artisan test --log-junit junit.xml` in `crowdfund-api` |')
    out.append(f'| Environment | PHP {php}, Laravel 13, MySQL 8.4, {platform.system()} |')
    out.append('| Database | `crowdfund_test` only (forced in `phpunit.xml`; `tests/TestCase.php` refuses any database not ending in `_test`), rebuilt for every run |')
    out.append('| Outside services | None in the automated tests: Modem Pay is simulated (faked from its documentation), real HTTP calls are blocked and test keys are made up |')
    out.append(f'| Result | **{total_passed} of {total_cases} test cases passed** ({len(results)} test methods, {total_assert} assertions) |')
    out.append('')
    if not_run:
        out.append(f'Not run in this log: {", ".join(c + "::" + m for c, m in not_run)}\n')

    out.append('## Test plan\n')
    out.append('| Item | Plan |\n|---|---|')
    for item, text in [
        ('Objective', 'Show that the system meets every functional requirement (FR-01 to FR-14) and non-functional requirement (NFR-01 to NFR-08) through the acceptance criteria in the report (Section 3.4), covering the use cases and user stories.'),
        ('In scope', 'Registration and login, phone-number rules, funds, donations and the backup route, duplicate transaction IDs, owner confirmation and the status log, admin actions, roles and permissions, the Modem Pay integration and its webhook, payouts, image compression, and the payment and payout screens in a browser.'),
        ('Out of scope', "The wallet apps themselves; Modem Pay's own service beyond one manual end-to-end test; Modem Pay live mode; load and penetration testing; automated tests of the React pages other than the payment and payout screens (checked by hand)."),
        ('Test levels and types', 'Unit tests (phone rules, image conversion); feature tests that send real HTTP requests to the API and check responses, validation messages, status codes, authorisation and database state; the browser check below (headless Chromium, desktop and phone); one manual end-to-end payment against Modem Pay\'s test service (D7 to D9); lint and build of the website.'),
        ('Traceability', 'Test IDs by area (AUTH, PHONE, FUND, DON, DUP, REP, OWN, ADM, PERM, MP, PAY, SPD, SITE; UI for the browser check). The report maps every requirement to the IDs that check it. Reliability (NFR-08): MP-05 to MP-07, MP-10, MP-12 to MP-14, DUP-02, OWN-01, OWN-04, PAY-03.'),
        ('Environment', 'See the run details above. Tests use only `crowdfund_test`; the browser check runs a separate copy of the app on that database.'),
        ('Test data', 'Made-up users and funds created by each test and rolled back afterwards; the browser check wipes and seeds `crowdfund_test` with made-up people (`scripts/browser-seed.php`). No real user data. Modem Pay keys are made up and its responses simulated.'),
        ('When tests run', 'The full automated suite after every code change, before it is committed; the browser check after changes to the payment or payout screens. This file is regenerated from the latest run.'),
        ('Entry criteria', '`crowdfund_test` exists and the app\'s MySQL user can use it (`scripts/setup-test-db.sh` prints OK); `composer install` and `npm install` have been run.'),
        ('Pass (exit) criteria', 'Every automated test case passes; every browser check passes; each requirement has at least one passing test; every failure met is recorded below with its cause, fix and retest.'),
        ('Risks', "Unstable internet can time out the browser check's real redirect to Modem Pay (the app fails cleanly; the check is rerun); Modem Pay's real service was exercised only once; screens outside the browser check rely on manual checks."),
    ]:
        out.append(f'| {item} | {text} |')
    out.append('')

    out.append('## Summary by area\n')
    out.append('| Area | Test cases | Passed | Failed |\n|---|---|---|---|')
    for area, rows in rows_by_area.items():
        c = sum(r['cases'] for *_x, r in rows)
        p = sum(r['passed'] for *_x, r in rows)
        out.append(f'| {area} | {c} | {p} | {c - p} |')
    out.append('')

    out.append('## Test table\n')
    for area, rows in rows_by_area.items():
        if not rows:
            continue
        out.append(f'### {area}\n')
        out.append('| Test Case | Functionality | Expected Result | Actual Result | Status |\n|---|---|---|---|---|')
        for i, ((cls, name), func, expected, r) in enumerate(rows, 1):
            tid = f'{AREA_PREFIX[area]}-{i:02d}'
            ok = r['passed'] == r['cases']
            if ok:
                actual = 'As expected.' if r['cases'] == 1 else f"As expected in all {r['cases']} cases."
            else:
                actual = f"{r['cases'] - r['passed']} of {r['cases']} failed: " + '; '.join(sorted(set(r['errors'])))
            actual += f" ({r['assertions']} assertions)"
            test_ref = f'`{cls}::{name}`'
            out.append(f"| **{tid}**<br>{test_ref} | {func} | {expected} | {actual.replace('|', '/')} | {'Pass' if ok else '**Fail**'} |")
        out.append('')

    if browser_path:
        out.extend(browser_section(browser_path))

    out.append('## Problems found, fixes and retests\n')
    out.append('Real failures met while building and testing, in the order they happened.')
    out.append(DEFECTS)
    out.append('## What these tests do not cover\n')
    out.append('- The React pages have no unit tests. The online payment and payout screens are covered by the browser check above (desktop and phone); the other pages were checked by hand and with headless Chromium scripts during development (`npm run lint` and `npm run build` pass).')
    out.append('- Payments themselves: wallet transfers happen outside the site, and the owner confirms them by hand because Wave, AfriMoney and QMoney offer no public way to verify a transaction ID.')
    out.append('- Payouts are simulated records: no money is transferred. Real payouts would need a Modem Pay business account and identity checks of fund owners.')
    out.append('- The automated Modem Pay tests use simulated Modem Pay responses. Separately, Modem Pay was tested end-to-end once by hand against Modem Pay\'s test service (not live) on 4 December 2026: a D100 test payment on fund #2 was confirmed by Modem Pay\'s signed webhook (see D7 to D9). Failed, cancelled and expired payments have only been tested with simulated responses.\n')
    out.append('## Screenshots to add\n')
    out.append(SCREENSHOTS)
    open(out_path, 'w').write('\n'.join(out))
    print(f'{total_passed}/{total_cases} passed; wrote {out_path}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
