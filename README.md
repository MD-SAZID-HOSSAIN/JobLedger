<p align="center">
  <img src="job-tracker-extension/icons/on128.png" alt="JobLedger icon" width="96">
</p>

<h1 align="center">JobLedger</h1>

<p align="center">Save every job you apply to in your own Google Sheet, with one click.</p>

<p align="center">
  <img src="docs/popup.png" alt="The JobLedger popup with a job's title, company, status, date and link filled in" width="330">
</p>

JobLedger is a Chrome extension for keeping a record of job applications. Open it on a job page, check the details and press Enter. The job becomes one row in a Google Sheet that only you control.

## Why I built it

I built JobLedger because of a problem I faced in my own job search. I was applying through several websites, and it was hard to keep track of where I had applied, when, and which applications needed a follow-up.

I wanted one private list that took seconds to update, covered the Bangladeshi job sites I use, and didn't hand my data to another service. JobLedger is my answer to that.

## Features

- **Quick saving:** the date, site, link and status are filled in on job pages. On supported sites, so are the job title and company.
- **Duplicate warnings:** it tells you when you have already saved a page, or a job with the same title and company.
- **Follow-up highlights:** jobs still marked *Applied* after 10 days stand out in the sheet.
- **No lost entries:** if a save fails, the entry is waiting when you reopen the popup.
- **Pause switch:** while paused, it fills in nothing and saves nothing.
- **Keyboard friendly:** press `Alt+Shift+J` to open it and `Enter` to save.

## Supported sites

| Site | Title and company | Checked against live page titles |
| --- | --- | --- |
| Bdjobs | Filled in | Yes |
| NextIntern | Filled in | Yes |
| LinkedIn, Greenhouse, Lever, Ashby | Filled in when the tab title follows the site's usual format | Not yet |
| Other job sites | Filled in when the tab title clearly reads like "Job title at Company" | Not yet |

If a title is unclear, the boxes stay blank for you to complete. JobLedger doesn't guess.

## How it works

```mermaid
flowchart LR
    A[Job page tab] -->|title and address only| B[JobLedger popup]
    B -->|job details and secret key| C[Your Apps Script]
    C -->|one new row| D[Your Google Sheet]
```

1. The popup reads the tab's title and address, never the page itself.
2. When you press Save, it sends the details to a small script attached to your sheet.
3. The script checks the key and every field, then adds the row.

There is no separate server, no account to create and no usage tracking.

## Getting started

You need a desktop computer with Chrome 116 or later, and a Google account.

### 1. Install the extension

1. Download this repository with **Code > Download ZIP** and unzip it into a folder you will keep.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `job-tracker-extension` folder.

Don't move or delete the folder afterwards, because Chrome runs the extension from there.

### 2. Connect your Google Sheet

The setup page opens by itself and guides you through five steps:

1. Make a Google Sheet.
2. Paste the script into **Extensions > Apps Script**.
3. Choose **JobLedger > Set up this sheet** and paste your key.
4. Deploy the script as a web app.
5. Press **Test connection**.

Google may warn that the script isn't verified. That is expected, because the script runs under your own account. It should ask only for spreadsheets where this application has been installed. If it asks for more, don't allow it.

## Daily use

1. Open a job page and click the JobLedger icon, or press `Alt+Shift+J`.
2. Check the job title and company. Add a location, salary or notes if you like.
3. Press `Enter`, then submit your application.
4. Update the status in the sheet later: *Applied*, *Interview*, *Offer*, *Rejected* or *Not sent*.

## Privacy and security

- **Few permissions:** it uses only `activeTab` and `storage`, and can contact only Google's script addresses.
- **No Google login:** the extension never holds your password or any access to your Google account.
- **Secret key:** the script refuses any request without your key and stores only a fingerprint of it.
- **Add only:** the script has no command to read out, edit or delete your list, and accepts at most 100 new rows a day.
- **Formula protection:** text is stored as plain text, so a job title can't run as a spreadsheet formula.

Keep your key and web app URL private, and don't share the sheet. If something looks wrong, choose **JobLedger > Stop all saving** in the sheet.

## Customization

These values are at the top of the script in your sheet:

| Setting | Default | Purpose |
| --- | --- | --- |
| `TIME_ZONE` | `Asia/Dhaka` | Time zone of the sheet |
| `FOLLOW_UP_DAYS` | `10` | Days before an application is highlighted |
| `DAILY_LIMIT` | `100` | Most rows that can be added in a day |

After a change, save the script and run **JobLedger > Set up this sheet**. Then choose **Deploy > Manage deployments**, edit the deployment and select **New version**.

## Development

JobLedger is plain JavaScript, HTML and CSS, with no dependencies and no build step.

```text
job-tracker-extension/
  manifest.json      Permissions and settings
  popup.*            The form that saves a job
  settings.*         The setup page
  lib.js             Site rules, link cleaning and checks
  state.js           What is stored on your PC
  sheet-script.js    The script you paste into your sheet
  startup.js         Restores the paused icon when Chrome starts
tests/               Automated tests
```

Run the tests from the project folder with a recent version of [Node.js](https://nodejs.org) (I use version 24):

```sh
node --test
```

The tests use stand-ins for Chrome and Google Sheets, so they need no account and add nothing to your sheet.

## Limitations

- It works in Chrome on a desktop computer. You can still view and edit the sheet on your phone.
- It isn't in the Chrome Web Store, so updates are installed by hand.
- Don't open a CSV export of the sheet in Excel, because formula protection doesn't carry over. Share a PDF instead.

## Author

Built by [MD Sazid Hossain](https://github.com/MD-SAZID-HOSSAIN).

## License

Released under the [MIT License](LICENSE).
