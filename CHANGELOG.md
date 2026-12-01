# Release notes

## 0.7.0

**Install the app and its Saved calendars manager together.** Connect the BUSY Bar over USB. Download `install-ical-calendar.mjs` and run it from the download folder using Node.js 24.

~~~sh
node install-ical-calendar.mjs
~~~

Reload the bar’s web page and open **Apps → iCal Calendar → Saved calendars**. The installer preserves saved feeds and imports the old numbered fields. Running it again restores the manager after a firmware web-page update. [Download the 0.7.0 USB installer](https://github.com/TedTschopp/busybar-ical-calendar/releases/download/0.7.0/install-ical-calendar.mjs)

- **Manage every subscription in the browser.** Paste an iCal link once to add a calendar. Click a saved name to edit its settings or remove it. The bar confirms each change. Press **Start** from the live timeline to see the list on its rear display.
- **Recognize each calendar on the bar.** Choose from twelve pixel emoji or the provider’s icon. The automatic iCloud icon follows the day of the month.
- **Control what others see and hear.** Hide titles on the front display and choose a reminder time and sound per calendar.
- **Find your next opening.** The rear agenda shows your next free block during working hours. Hold **Start** to see it on the front.

The release also includes the standard `app.mrlunev.ical_calendar-0.7.0.tgz` for the device uploader. For the full browser manager on a fresh bar, use the USB installer. [Illustrated guide](https://github.com/TedTschopp/busybar-ical-calendar/blob/0.7.0/README.md) · [Find your calendar link](https://github.com/TedTschopp/busybar-ical-calendar/blob/0.7.0/CALENDAR-LINKS.md)
