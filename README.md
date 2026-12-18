# Section 7520 rates

`rates.json` holds the IRS section 7520 rate for each month. A scheduled job reads the IRS table once a day and adds any new month. The charitable trust calculator reads this file each time it is opened, and falls back to its built-in rates if the file cannot be read.

If the job ever fails, GitHub emails the owner of this repository. The calculator keeps working in the meantime.
