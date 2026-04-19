# Chrome Web Store Listing (Template)

## Title

LeetCode Daily Tracker

## Short Description

Daily LeetCode dashboard: submissions, accepted, streak, weekly stats, and a 30‑day heatmap.

## Detailed Description

LeetCode Daily Tracker is a simple, single‑purpose extension that helps you track your LeetCode progress without leaving the browser.

Features:
- Today: total submissions + accepted submissions
- Accepted today: clickable list of accepted problems
- Streak: consecutive days with at least 1 accepted
- Weekly summary: last 7 days accepted/submitted and goal days
- 30‑day view: heatmap + daily history list
- Daily goal: set your accepted goal in the popup

How it works:
- You sign in to LeetCode in the same Chrome profile.
- The extension reads your submissions from LeetCode’s submissions endpoint and aggregates stats locally.
- Your data stays on your device (stored in Chrome extension storage).

Permissions:
- Storage: save local stats/history/goal.
- Alarms: refresh stats periodically.
- LeetCode host permission: read your submissions while you’re signed in.

Disclaimer:
- This extension is not affiliated with or endorsed by LeetCode.

## Privacy

Use this for the Web Store “Privacy” section and your policy link:
- Privacy policy file in this repo: `PRIVACY_POLICY.md`
- In-extension privacy page: `privacy.html` (linked from the popup)

Data handling summary:
- Accesses your LeetCode submissions using your signed-in session.
- Stores aggregated stats locally.
- Does not sell or share data.
- No external servers.

## Reviewer Notes / Test Instructions

To test:
1. Install the extension (unpacked or from the store).
2. Sign in to LeetCode in the same Chrome profile.
3. Open the extension popup and click “Refresh”.
4. Verify the dashboard updates (today counts, accepted list, weekly card, heatmap).

If signed out:
- The popup will show a “Sign in to LeetCode” message.

