# Privacy Policy (Chrome Web Store)

Last updated: 2026-04-18

## Summary

LeetCode Daily Tracker is a browser extension with a single purpose: show your LeetCode daily submission stats (submitted/accepted), streak, and recent history in the extension popup.

## Data We Access

- LeetCode submissions data from `https://leetcode.com/api/submissions/` using your existing signed-in browser session.

The extension does not request your LeetCode password and does not create its own user accounts.

## How We Use Data

- To compute and display:
  - Today’s submissions and accepted submissions
  - Today’s accepted problem list
  - 7-day and 30-day summaries
  - Streak and goal progress

## Where Data Is Stored

- Locally on your device using `chrome.storage.local`:
  - Daily counts and recent history
  - Your daily goal setting
  - Last sync timestamp / last error message

## Data Sharing

- No selling of data.
- No sharing with third parties.
- No developer-operated servers. All processing happens locally in your browser.

## Permissions Rationale

- `storage`: store your local stats/history/settings.
- `alarms`: periodic sync to keep the dashboard up to date.
- Host permission `https://leetcode.com/*`: fetch your submissions from LeetCode while you’re signed in.

## User Controls

- Uninstalling the extension removes its local data.
- You can also clear extension data via Chrome’s site/extension data settings.

