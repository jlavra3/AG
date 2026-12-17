---
title: "Sales Logistics Tool: Security Overview"
subtitle: "American Gypsum · For IT and cybersecurity review"
date: "December 2026"
---

# Summary

The Sales Logistics Tool is a static web page: HTML, CSS and plain JavaScript files opened in Chrome or Edge.

| Question | Answer |
|:--|:--|
| Does it install anything or run an executable? | No. There are no `.exe`, installer, macro, script host or browser extension files. |
| Does it need a server, database or account? | No. It runs by opening `index.html` from a folder. |
| Does it connect to the internet? | No. It makes no network requests, and a browser security policy blocks it from doing so. |
| Does it use third-party code? | No. It has no libraries, frameworks, CDNs, analytics or tracking. All code was written for this tool. |
| Where does company data go? | Nowhere. The rate CSV chosen by the user is read in browser memory and discarded when the page closes. |
| What does it store? | Display settings only (assumption values and last selections), in the browser's local storage on that computer. |

# How it works

1. The user opens `index.html` in Chrome or Edge from a shared drive or local folder.
2. The user chooses the *History and Current Rates* CSV with the browser's standard file picker. The browser's `FileReader` API reads it into memory.
3. The JavaScript in the folder calculates freight estimates and draws tables and maps.
4. Closing or reloading the page discards the data. Nothing is written to disk, uploaded or cached.

The tool can only read a file the user explicitly selects. Browser sandboxing prevents it from reading any other file on the computer or network.

# Network isolation

`index.html` sets a Content Security Policy that the browser enforces:

```
default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline';
font-src 'self'; img-src 'self' data:; connect-src 'none';
object-src 'none'; base-uri 'none'; form-action 'none'
```

- Scripts, fonts, styles and images can only come from the tool's own folder.
- `connect-src 'none'` blocks all outbound connections: fetch, XHR, WebSocket and beacons. So even if unexpected content got into the page, it could not send data out through these channels.
- No forms can be submitted, and no plugins or embedded objects can load.
- `'unsafe-inline'` is allowed for **styles only**, for inline layout attributes. Inline **scripts** are not allowed.
- A `no-referrer` policy is also set.

Testing confirmed that, with the policy in place, a test request to an outside website was blocked. No outside requests occurred while using every page, either opened from a folder or served by a web server.

# Handling of the data file

The CSV is treated strictly as data:

- No content from the file is ever executed or evaluated. The code contains no `eval`, `new Function`, `document.write` or similar calls.
- Every text value from the file is HTML-escaped before display. This covers carrier, city, customer and switching-city names, as well as the file name.
- **Injection test:** a CSV was crafted with HTML/JavaScript payloads (for example `<img src=x onerror=...>`) in every text column and in the file name. It was loaded and every page was visited. The payloads displayed as plain text and never executed.
- The tool does not write or export CSV/Excel files, so spreadsheet formula injection does not apply. **Copy summary** puts plain text on the clipboard, and **Print** uses the browser's print dialog.

# Browser features used

| Feature | Purpose |
|:--|:--|
| File picker / `FileReader` | Read the CSV the user selects |
| `localStorage` (key `dukeFreightMap.v2.prefs`) | Remember settings such as mill net, fuel surcharge and last selected plant. No rate data is stored. |
| Clipboard (write only) | The **Copy summary** button |
| Print | The **Print** button |

The tool does not use cookies, camera, microphone, location, notifications, service workers or background tasks.

# Files and third-party components

| Component | Origin | Notes |
|:--|:--|:--|
| `index.html`, `app.js`, `model.js`, `routing.js`, `config.js`, `styles.css` | Written for this tool | Readable source, not minified or obfuscated |
| `routes.js`, `geo.js` | Generated data files | Map outlines, road/rail lines, city and ZIP coordinates as plain data |
| `fonts/` | Inter typeface: 4 font files and `fonts.css` | Open-source font (SIL Open Font License). Loaded from the folder, never downloaded. |
| `logo.png` | American Gypsum logo | |
| `tools/` | Optional build scripts | Only used to rebuild map data. Never run by the tool and not needed for deployment. |

The map data came from Natural Earth (public domain), us-atlas and a public ZIP-code dataset. It was converted into the two `.js` data files ahead of time. Nothing is downloaded at run time.

The font licence file contains the font project's web address as part of its required copyright notice. Map-data sources are named the same way in comments. These are plain text only: the tool never contacts those addresses or any other site.

A `SHA256SUMS.txt` file in the package lists a checksum for every tool file, so IT can confirm the reviewed files are the ones deployed.

# Recommended deployment controls

- Place the **Tool** folder on a shared drive with **read-only** access for users and write access for the tool owner only. This prevents unreviewed changes.
- Open it in a supported, up-to-date Chrome or Edge. Internet Explorer is not supported.
- Re-review any future code changes the same way, and update the checksums.
- Hosting on an internal web server is also supported without code changes. If so, the same policy can be sent as an HTTP header, adding `frame-ancestors 'none'`.

# Source code

The full source code is included in the **Tool** folder, and every file is plain text that can be read in any editor. The development history is kept in a GitHub repository maintained by the student team. That repository is not needed to run or maintain the tool.
