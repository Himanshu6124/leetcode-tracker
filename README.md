# LeetCode Daily Tracker

A lightweight Chrome extension that tracks your daily LeetCode submissions using the signed-in session already present in your browser.

## What it does

- Polls LeetCode's submissions API every 15 minutes while Chrome is running.
- Counts today's total submissions and accepted submissions.
- Lists accepted problems for today.
- Shows a 30-day dashboard (heatmap + list).
- Accepted problems in the popup are clickable and open the problem on LeetCode.
- Shows a weekly summary card (last 7 days).
- Tracks your current streak (consecutive days with at least 1 accepted).
- Lets you set a daily accepted-goal in the popup.
- Shows today's accepted count as the extension badge.

## How to use it

1. Open Chrome and visit `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this folder:
   `/Users/apple/leetcode-tracker`
4. Sign in to [LeetCode](https://leetcode.com/) in the same Chrome profile.
5. Open the extension popup and click **Refresh**.

## Notes

- The tracker reads from `https://leetcode.com/api/submissions/`, so it depends on your browser already being authenticated with LeetCode.
- If you are signed out, the popup will tell you and keep the last known local history.
- Data is stored locally with `chrome.storage.local`.
- Not affiliated with or endorsed by LeetCode.
