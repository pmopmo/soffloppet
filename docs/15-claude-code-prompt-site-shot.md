# Claude Code prompt – Site-Shot screenshot collection

Implement a small, maintainable Bash tool for collecting website screenshots for the Soffloppet design analysis. Target environment: WSL Ubuntu, Bash, curl, jq. Prefer a single script plus a plain-text input file and a short README. Do not use Node/Python unless there is a concrete need.

Purpose  
Collect desktop and mobile screenshots of 22 European public race websites using Site-Shot (https\://www\.site-shot.com/), with a mandatory delay of AT LEAST 30 seconds between ALL outgoing Site-Shot API requests. Produce files that can be uploaded for comparative visual analysis. This is a one-time research tool, not part of the Soffloppet production app.

IMPORTANT: Verify the current official Site-Shot API documentation before implementing request URLs, parameters, authentication, output format, and error handling. Do not guess endpoint syntax or whether the service supports direct binary image responses. If documentation is inaccessible, stop and ask for it instead of inventing an integration.

Security  
\- Read the API key from SITE\_SHOT\_API\_KEY in the environment, or from a local .env file that is gitignored and permission-restricted. Never hardcode or echo the key; never put it in source control, output files, logs, command-line traces or README examples.  
\- Avoid exposing secrets in process arguments where possible; if API requirements make that unavoidable, document the limitation.  
\- Ensure logs redact authentication material and avoid curl verbose/debug output with credentials.  
\- Do not reproduce any key that appeared in earlier chats.

Functional requirements  
1\. Input: a TSV file with slug, display name, URL. Include all 22 sites below, in the original order. Use the corrected Helsinki URL and the no-www Stockholm Marathon URL. Keep URLs configurable.  
2\. For each site collect TWO screenshots: desktop viewport 1440x900 and mobile viewport 390x844, ideally full-page if the API supports it. Configure device/mobile emulation only if documented; changing viewport width alone must not be mislabeled as genuine mobile emulation.  
3\. Output: screenshots/\<slug\>/desktop.png and mobile.png, plus a manifest.tsv or manifest.jsonl containing timestamp, name, source URL, effective screenshot URL (if known), requested viewport, capture settings, file path, HTTP status, result (success/failure), and concise error.  
4\. Respect a strict global rate limit: at least 30 seconds between the start of any two requests to Site-Shot, INCLUDING retries and requests for different sites. Prefer monotonic-clock timing where available. No parallel requests. If an API call requires polling, that polling also counts unless it is explicitly a different non-rate-limited endpoint in official docs.  
5\. Allow configurable delay, but reject values below 30 seconds. Never skip the delay after an error or timeout. Print progress with \[n/44\], site, viewport and next permitted request time.  
6\. Handle 429 with Retry-After when present, using max(30 seconds, Retry-After) and respecting the global limit. Handle 5xx/network timeouts with bounded retries and exponential backoff, always preserving the 30-second minimum. Treat permanent 4xx as errors, not endless retries.  
7\. Support resuming: skip existing valid images by default, \--force to recapture, and \--only SLUG to test one site. Do not treat zero-byte or HTML error files as valid PNGs. Validate the image signature (or actual returned format if PNG is not supported).  
8\. Provide \--dry-run that makes NO API requests, prints all planned captures, estimated request count and minimum duration. Provide \--help.  
9\. Do not save misleading images when bot challenges, cookie dialogs or errors appear. These cannot always be detected automatically: mark uncertain captures as requiring manual review in the manifest. Do not bypass access controls.  
10\. Include a simple test strategy using a local mock HTTP server or a curl stub to verify timing, resume behavior, rate limiting, 429 handling, output validation and redaction. Tests must not call the live paid API.  
11\. Fail gracefully on missing dependencies or missing key. Quote Bash variables and use strict shell settings where practical; ensure errors are handled intentionally rather than silently swallowed.  
12\. Avoid sending images or keys to any additional third-party service.

Input sites (slug \| name \| URL)  
goteborgsvarvet \| Göteborgsvarvet \| https\://www\.goteborgsvarvet.se/  
stockholm-marathon \| Stockholm Marathon \| https\://stockholmmarathon.se/  
lidingoloppet \| Lidingöloppet \| https\://www\.lidingoloppet.se/  
vasaloppet \| Vasaloppet \| https\://vasaloppet.se/  
midnattsloppet \| Midnattsloppet \| https\://midnattsloppet.com/  
blodomloppet \| Blodomloppet \| https\://blodomloppet.se/  
varruset \| Vårruset \| https\://varruset.se/  
tjejmilen \| Tjejmilen \| https\://tjejmilen.se/  
vatternrundan \| Vätternrundan \| https\://vatternrundan.se/  
vansbrosimningen \| Vansbrosimningen \| https\://vansbrosimningen.se/  
svensk-klassiker \| En Svensk Klassiker \| https\://ensvenskklassiker.se/  
copenhagen-marathon \| Copenhagen Marathon \| https\://copenhagenmarathon.dk/en/  
royal-run \| Royal Run \| https\://royalrun.dk/  
oslo-maraton \| Oslo Maraton \| https\://oslomaraton.no/  
helsinki-city-run \| Helsinki City Running Day \| https\://helsinkicityrun.fi/en/  
reykjavik-marathon \| Reykjavik Marathon \| https\://www\.rmi.is/en  
berlin-marathon \| Berlin Marathon \| https\://www\.bmw-berlin-marathon.com/en/  
london-marathon \| London Marathon \| https\://www\.londonmarathonevents.co.uk/london-marathon  
paris-marathon \| Marathon de Paris \| https\://www\.schneiderelectricparismarathon.com/en/  
amsterdam-marathon \| Amsterdam Marathon \| https\://www\.tcsamsterdammarathon.eu/  
great-north-run \| Great North Run \| https\://www\.greatrun.org/events/great-north-run/  
valencia-marathon \| Valencia Marathon \| https\://www\.valenciaciudaddelrunning.com/en/marathon/maraton/

Deliverables  
\- capture-sites.sh  
\- sites.tsv  
\- README.md with installation, secure key setup, dry-run, test-one-site, full run, resume and estimated duration  
\- automated tests where feasible  
\- .gitignore covering .env, screenshots, temporary responses and logs that might contain sensitive data

Acceptance criteria  
\- Running the dry run shows exactly 44 captures, no network calls.  
\- A one-site test requests two images sequentially and never starts the second Site-Shot request less than 30 seconds after the first.  
\- A full successful run produces 44 valid screenshots and a usable manifest; failures are recorded and the process can resume.  
\- The key never appears in committed files or logs.  
\- API request syntax and supported features are traced to current documentation, not assumptions.

Before writing code, briefly summarize the documented Site-Shot API contract and any limits or uncertainty. Then implement the tool, run offline tests, and report exactly what passed and what still needs a live API test.  
