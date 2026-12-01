# iCal Calendar for BUSY Bar

See your week on the front display, read the agenda on the back, and find the next opening across your calendars. Start with one iCal feed and add more whenever you need them. Outlook, Microsoft 365, Google Calendar, iCloud, Proton, Fastmail and Nextcloud are supported.

<img src="screenshots/front-1@8x.png" width="576" alt="BUSY Bar timeline showing the current time during a design review">

## Install over USB

1. Connect the BUSY Bar to your computer with a USB data cable. The installer runs on your computer with Node.js 24. [Get Node.js](https://nodejs.org/en/download)
2. Download the single-file installer. It includes the app package and the Saved calendars web manager. [Download the USB installer](https://github.com/TedTschopp/busybar-ical-calendar/releases/latest/download/install-ical-calendar.mjs)
3. Open a terminal in the folder where you saved the file and run the following command.

   ```sh
   node install-ical-calendar.mjs
   ```

4. Open or reload the bar’s web page and choose **Apps → iCal Calendar → Saved calendars**. [Open your BUSY Bar over USB](http://10.0.4.20/)

The installer carries over saved calendars, including feeds in the old **Calendar 1**, **Calendar 2** and **Calendar 3** fields. If a firmware update replaces the web page, run the installer again and reload the browser. To restore the standard web page, run `node install-ical-calendar.mjs --remove-manager`.

The release also includes a `.tgz` for the bar’s built-in uploader. Uploading the archive alone installs the app. On a fresh bar, run the USB installer above to enable the browser manager. [All release downloads](https://github.com/TedTschopp/busybar-ical-calendar/releases/latest)

## Manage your calendars

**Saved calendars** shows each subscription by name, emoji and provider, including calendars with no upcoming events. The examples below use fictional calendars.

<img src="screenshots/saved-calendars.png" width="640" alt="Saved calendars in the BUSY Bar web app with Work, Family and Rehearsals and an Add calendar button">

- **Add a calendar.** Choose **Add calendar**, paste the iCal link and choose **Save calendar**. The panel confirms **Calendar added**. To try it first, enter `demo` for a sample week. [Find your iCal link and add your first calendar](CALENDAR-LINKS.md)
- **Edit a calendar.** Click its name, change the settings and choose **Save changes**. Its subscription link stays on the bar.
- **Remove a calendar.** Click its name, choose **Remove calendar…**, then **Remove from bar**. This removes the subscription from this device.
- **If the app is closed**, choose **Start iCal Calendar** when prompted. The running app applies browser changes automatically.

<img src="screenshots/edit-calendar.png" width="640" alt="Edit Work with an emoji picker, front-display privacy, reminder time and sound, Save changes and Remove calendar">

Choose one of twelve pixel emoji or **Automatic** for the provider icon. The automatic iCloud icon shows the day of the month in the bar’s time zone. [See the emoji](screenshots/calendar-emoji.png) · [See all 31 iCloud dates](screenshots/icloud-days.png)

## On the bar

| Control | What it does |
| --- | --- |
| Turn the wheel | Browse the timeline. After 30 seconds of inactivity it returns to now. |
| Press **Start** on the live timeline | Open **Saved calendars** on the rear. Turn the wheel for more calendars, four per page. |
| Press **OK** | Open the meeting under the marker. **Start** does the same while browsing. Either button dismisses a reminder. |
| Press **Back** | Close the current view, return to now, then leave the app. |
| Hold **Start** | Show the next free block on the front. Press **Back** to return. |
| Hold **OK** | Apply standard device settings and refresh the feeds. |

**Rear agenda and saved calendars.** The agenda shows the next opening and the events that follow. Press **Start** to see which calendars are subscribed. A text list of names and providers is also available over USB. [Download calendar names from your connected bar](http://10.0.4.20/api/storage/read?path=/ext/apps_data/js_apps/app.mrlunev.ical_calendar/saved-calendars.txt)

<img src="screenshots/back-1@4x.png" width="480" alt="Rear agenda with a free block before Design review, followed by Family lunch and Choir practice">
<img src="screenshots/back-2@4x.png" width="480" alt="Rear Saved calendars screen listing Work, Family and Rehearsals">

**Meeting reminders.** Each calendar can inherit the app’s reminder time, set its own lead time, or turn off the early reminder. Choose **Standard chime** or **Visual only**. Turn **Alerts** off for that calendar to disable both. When an event appears on multiple calendars, dismissing its reminder clears all copies.

<img src="screenshots/front-2@8x.png" width="432" alt="Front display showing the Work calendar’s briefcase and a reminder ten minutes before Design review">

**Private on front display** replaces private titles and emoji with a lock, busy or free status, and timing. The rear keeps the event details. A shared event is private on the front if any copy is private. An unavailable private feed also hides titles for times the bar cannot check.

<img src="screenshots/front-4@8x.png" width="432" alt="Private event on the front display with a lock, Busy status and the ending time">

## Next free block

Under **Next free block**, choose a **30**- or **60-minute** minimum, working days, and start and end times. The default is Monday through Friday, 9 AM–5 PM in the bar’s time zone. For an overnight shift, select its starting day and set the end earlier than the start.

The bar checks the next seven days across your feeds. Busy all-day events reserve their dates. Free and cancelled events leave time open. The rear shows the next opening and what ends it. Hold **Start** for the front view. A **+** marks a minimum duration when the available data ends first. **Availability unknown** means the bar needs fresher or more complete calendar data.

<img src="screenshots/front-3@8x.png" width="432" alt="Front display showing FREE 45m until 10:00">

## General settings

- **Warn before** sets the default early reminder to off, 1, 2, 5, 10 or 15 minutes. The default is 5 minutes.
- **Warn again at the start** shows a second reminder if the first is still active.
- **Sound** controls audio across calendars. Visual reminders continue when sound is off.
- **All-day events** controls whether the agenda includes them. All-day events never trigger reminders.
- **Check calendars every** sets the refresh interval to 5, 10, 15 or 30 minutes. The default is 10. The calendar provider’s own update interval also affects when changes appear.

The bar reads the feeds directly over Wi-Fi. Treat subscription links like passwords. Set the bar’s time zone for correct local times. A BUSY session closes this app and pauses reminders until the app runs again.

The app requires firmware 1.4.1 or newer. On 1.4.1, a large Microsoft 365 response can be truncated. The app keeps complete events and shows the last covered date on the rear display.

## Build from source

Use Node.js 24 in the repository root.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run app:install
```

The default build writes `dist/app.mrlunev.ical_calendar.tgz` and `dist/install-ical-calendar.mjs`. The install command applies both components to a connected bar. To build versioned files locally, run `npm run build -- --tgz-name "{id}-{version}.tgz"`.

## Publish a release

Push a three-part version tag on the commit you want to ship. Both `0.7.1` and `v0.7.1` are supported. This example releases the current commit as 0.7.1.

```sh
git tag 0.7.1
git push origin 0.7.1
```

GitHub Actions takes the version from the tag, runs the tests and builds both files. It verifies that the installer contains the exact published `.tgz`, then publishes the release. A matching version heading in [CHANGELOG.md](CHANGELOG.md) supplies the release notes.

You can also publish a version tag from GitHub’s **Releases** page. To retry an existing tag, open **Actions → Release → Run workflow**, select **main**, and enter the tag name. [Release workflow](https://github.com/TedTschopp/busybar-ical-calendar/actions/workflows/release.yml)

## License

Distributed under the MIT license. Calendar provider names are trademarks of their respective owners. [License](LICENSE)
