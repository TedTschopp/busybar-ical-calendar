# Connect a calendar to your BUSY Bar

iCal Calendar subscribes to the **iCal** or **ICS** address supplied by your calendar service. Anyone with that address can read the details you publish, so paste it directly into the bar’s settings. Choose full details at the provider if you want meeting names on the bar.

## Add your first calendar

1. Install the app and its web manager with the USB installer. [Installation instructions](README.md#install-over-usb)
2. Open the bar’s web page. Choose **Apps → iCal Calendar → Saved calendars → Add calendar**. [Open the bar over USB](http://10.0.4.20/)
3. Paste your subscription address in **iCal link**. The field masks what you type. To try the app with fictional events, enter `demo`.
4. Optionally choose a name, emoji, front-display privacy and reminder settings. Choose **Save calendar**. If the app is closed, choose **Start iCal Calendar** in the browser.
5. Wait for **Calendar added**. The calendar appears in the list and you can add the next one the same way. If the link is already saved, the manager identifies the duplicate and preserves its settings.

<img src="screenshots/add-calendar.png" width="640" alt="Add calendar form in the BUSY Bar browser with the iCal link field, optional calendar settings and Save calendar button">

Click any saved name to edit its preferences or remove its subscription from the bar. You only need the link when adding a feed. On the bar itself, press **Start** from the live timeline to see every saved calendar on the rear display. Turn the wheel to see another page. [See the saved list and editor](README.md#manage-your-calendars)

## Find your subscription link

### Outlook and Microsoft 365

In Outlook on the web, open **Settings → Calendar → Shared calendars**. Under **Calendar publishing** or **Publish a calendar**, select your calendar, grant the desired level of detail and save or publish. Copy the **ICS** link. The HTML link opens the calendar in a browser. [Microsoft’s calendar publishing guide](https://support.microsoft.com/en-us/outlook/share-your-calendar-in-outlook-on-the-web)

Outlook.com uses the same publishing options. On work or school accounts, your organization can restrict publishing or the details a link includes. [Microsoft’s Outlook sharing guide](https://support.microsoft.com/en-us/outlook/sharing/share-an-outlook-calendar-as-view-only-with-others)

### Google Calendar

Open Google Calendar on a computer. In **Settings**, select the calendar under **Settings for my calendars**. Open **Integrate calendar** and copy the **Secret address in iCal format**. A work or school administrator can disable this option. [Google’s calendar sync guide](https://support.google.com/calendar/answer/37648?hl=en)

### iCloud and Apple Calendar

On iPhone, open **Calendar → Calendars** and tap the information button beside your iCloud calendar. Turn on **Public Calendar**, tap **Share Link** and copy the address. Paste the complete `webcal://` link into the bar. Anyone who has the public link can read the published events. [Apple’s iPhone calendar sharing guide](https://support.apple.com/en-ie/guide/iphone/iph7613c4fb/27/ios/27)

On iCloud.com, open Calendar, select the sharing control beside the calendar, enable **Public Calendar** and copy the link. [Apple’s iCloud sharing guide](https://support.apple.com/guide/icloud/mm6b1a9479/icloud)

### Proton Calendar

On a paid Proton plan, open Calendar on the web. Go to **Settings → All settings → Calendars** and select your calendar. Under **Share with anyone**, create a link, choose **Full view** to include titles and copy it. Proton says updates to a shared link can take up to eight hours. [Proton’s sharing guide](https://proton.me/support/share-calendar-via-link)

### Fastmail

Go to **Settings → Calendars**, edit your calendar and enable **Full event details** under **Publish**. Copy the URL and choose **Save** to activate it. [Fastmail’s calendar publishing guide](https://www.fastmail.help/hc/en-us/articles/360060590793-Calendar-sharing-via-public-URL)

### Nextcloud

Open the share menu beside the calendar and create a **Share link**. Open the public page and copy its **subscription link**. The server must be reachable from the bar’s Wi-Fi network. [Nextcloud’s calendar publishing guide](https://docs.nextcloud.com/server/latest/user_manual/en/groupware/calendar.html#publishing-a-calendar)

### Other services

Look for **Subscribe**, **Publish calendar**, **iCal** or **ICS**. Use an address that returns a calendar feed. If you use a scheduling service connected to Outlook or Google, get the link from the calendar where its events appear.

## If something doesn’t appear

| What you see | What to do |
| --- | --- |
| The browser only shows **Manage calendars** | Run the USB installer and reload the bar’s web page. A standalone `.tgz` upload on a fresh bar supplies the standard settings form. [Install over USB](README.md#install-over-usb) |
| **Start iCal Calendar** or a pending change | Choose **Start iCal Calendar**. The running app reads the request and confirms the change. |
| **Link no longer works** | Check that the calendar is still published. If its link changed, remove the old subscription and add the new address. |
| **Not a calendar link** | Copy the provider’s subscription address. A browser preview or sign-in page returns HTML. |
| **HTTP** with a number | The service returned an error. Check that the whole address was copied and the feed is reachable from the bar. |
| Incorrect meeting times | Set the BUSY Bar’s time zone in its settings. |
| A new event hasn’t appeared | Hold **OK** to refresh or wait for the next automatic check. The default is 10 minutes. Your provider can take longer to update its published feed. |
