# CAMFED Attendance System v4

## PDF layout update
The attendance PDF has been redesigned so that **all registered details for each person fit on one horizontal row** on A4 landscape.

Included columns:
- No.
- Full Name
- Gender
- Designation
- Organisation
- Phone
- NRC Number
- District
- Mobile Name
- Live Photo (captured from the device camera)\n- Signature

Long text is kept on the same row using compact typography and ellipsis where necessary. The CAMFED Zambia logo remains in the header and as a light watermark on every PDF page.

## Run
```cmd
npm install
npm start
```

Open http://localhost:3000/

The local server listens on all network interfaces, so it can also be opened from another device on the same network using the computer's LAN address and port 3000. For public access across different networks, deploy the app to a public HTTPS host such as Vercel and share that host's URL. Do not set `PUBLIC_BASE_URL` to `localhost` in a deployment; leave it empty to derive secure links from the incoming request, or set it to the deployment's canonical HTTPS URL.

Choose **Admin Dashboard** for administrator access or **User Dashboard** for provincial accounts. They use separate login pages, session cookies, and API routes. Admin access requires the configured administrator username and password, or an admin account email and password; provincial access requires the account email, password, and assigned province. Logging into one dashboard does not replace or redirect the other dashboard's session. Only the original administrator (configured through `ADMIN_USERNAME` and `ADMIN_PASSWORD`) can create, edit, or delete additional admin accounts, and can create, edit, or delete provincial accounts. All admins can view both account lists, and all admins have the same event and attendee management permissions. Additional admin accounts use email addresses as usernames, and their passwords must be at least 10 characters. A user's email address is their username. Each provincial account is assigned to exactly one of the seven provinces; its event and attendee access is enforced by the server on every request. Provincial users can manage events and attendance only in their assigned province. Provincial passwords are stored as salted scrypt hashes.

Provincial accounts are stored in the `camfed_provincial_users` table, and additional admin accounts are stored in the `camfed_admin_users` table; both are created automatically at startup. Admin account passwords are stored as salted scrypt hashes. No provincial user account is created by default; sign in with the original administrator account to create accounts using each user's real email and a temporary password. The admin account page shows account coverage by province and the number needed to reach the minimum of four. The server prevents deleting or reassigning an account when doing so would leave its province below four accounts.

Admin: http://localhost:3000/admin



## Registration expiry and reports

Administrators can choose the registration link validity in whole hours when creating an event (1–720 hours, up to 30 days). Each event card displays its expiry date/time and whether registration is open or expired. To change an existing link, enter a new number of hours and select **Save Expiry / Restart Countdown**. This starts a fresh countdown from the time the setting is saved, so an expired link can be reopened. Registration is checked on the server, not just hidden in the browser. After expiry, use the event card buttons to download the attendance PDF and CSV manually. No email delivery is configured.

## GPS location capture

The attendee registration form requests browser location permission when the attendee submits the form. It watches successive high-accuracy readings for up to 30 seconds and saves the most accurate fresh reading received during that period. There is no metre-based accuracy cutoff; the device-reported accuracy is stored with the coordinates so administrators can interpret the estimate. Latitude, longitude, reported accuracy, and capture timestamp are saved with the attendance record. Admins can view coordinates and open the location in Google Maps from the attendee list. Browser accuracy is an estimate and depends on device hardware, reception, and surroundings.

Browser geolocation requires a secure context (HTTPS on a deployed website; localhost is also permitted during local development). Explain the location collection to attendees and restrict access to attendee coordinates to authorised administrators.

This distribution ZIP starts with an empty data store and does not include previous attendee records, signatures, or generated attendance PDFs.

## Live photo capture

Attendees must capture a live photo with the device camera to register. The registration page checks lighting and clarity, then detects a prominent face with MediaPipe running in the browser; it does not depend on the browser's native face detection API. A classic-script MediaPipe detector is used if the task module is unavailable. Registration remains blocked if photo quality or face detection cannot be verified. Detector assets load from jsDelivr and the MediaPipe model host, so those hosts must be reachable during registration. The photo is included as a **Live Photo** column in the generated A4 landscape attendance PDF. Existing attendee records without a photo have a blank photo cell.

Camera access requires HTTPS on the deployed site (Vercel provides HTTPS) or localhost during local development. Explain to attendees why photos are collected and restrict access to the stored photos. Signature images and live photos are uploaded to a private Neon Object Storage bucket when configured. On Vercel, set `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `NEON_STORAGE_BUCKET`, and `AWS_REGION` from the Neon storage guide. The Neon credential needs `storage:read` and `storage:write` scopes. Keep the bucket private.

## Automatic attendee data deletion after three months

Attendee personal records are automatically deleted three calendar months after their registration timestamp. The cleanup also removes each expired attendee's saved signature and live-photo files. Any generated attendance PDF for an affected event is deleted because it may contain expired personal data; an administrator can generate a fresh PDF containing only the remaining attendee records. Event definitions are retained.

Cleanup runs when the server starts, on incoming requests, and once every 24 hours while the Node.js process remains running. Records with missing or invalid registration timestamps are left untouched rather than being deleted accidentally.

**Hosting note:** event and attendee records are stored in Neon Postgres. Signatures and live photos are stored in Neon Object Storage. Generated PDFs are built in temporary local storage and downloaded on demand. Vercel does not guarantee continuously running timers, so use a scheduled cleanup job for reliable automatic deletion there.

## Neon database setup

Set `DATABASE_URL` to the connection string for the Neon branch used by the deployment. At startup, the app creates the `camfed_events` and `camfed_attendees` tables and indexes if they do not exist. If those tables are empty and a local `data/data.json` file exists, its event and attendee records are imported once. New event and attendee changes are written directly to Neon Postgres. Uploaded signature and photo bytes are stored in Neon Object Storage; their object keys are kept on each attendee row. The `/api/test` endpoint checks both the database and object storage connections.

### Redis caching

Set `REDIS_REST_URL` and `REDIS_REST_TOKEN` to a managed Redis REST endpoint (for example, Upstash) to enable short-lived caching of event details and province-scoped dashboard summaries. Dashboard summaries expire after 15 seconds; public registration event details expire after 30 seconds. Event creation, expiry changes, attendee registration/deletion, and retention cleanup invalidate affected summaries. Cache reads and writes have a short timeout and fail open to Postgres; Redis is never the source of truth. Do not put attendee personal records, credentials, or private registration details in the cache. When Redis is not configured, the app runs normally against Postgres.

The Neon serverless HTTP driver is designed for serverless requests and does not keep a process-held socket pool. It reuses its initialized query client and relies on Neon's serverless connection handling. Event list queries are province-filtered and use an index; attendee duplicate checks use indexed existence queries instead of downloading every attendee record. Add an index through the existing startup migration for future query patterns rather than loading full tables into each dashboard request.

### Keeping Neon available

The app uses Neon's HTTP serverless driver, which opens a request for each query and lets Neon wake an idle compute when a query arrives. It does not hold a database socket open, so a socket keep-alive or application timer cannot reliably prevent sleep on Vercel. Database schema initialization retries transient failures and can be retried by later requests if the initial attempt fails.

To keep the compute continuously active, disable **Scale to zero** for the production branch's compute in the Neon Console (project → branch → **Computes** → **Edit**). Neon only allows disabling scale to zero on paid plans. On the Free plan the compute automatically sleeps after five minutes; on the Scale plan, increase the timeout if continuous activity is not required. Keeping a compute active increases compute usage and requires periodic manual restarts to pick up Neon compute image updates. See [Neon's scale-to-zero guide](https://neon.com/docs/guides/scale-to-zero-guide).


## EPRF document downloads

The administrator event card includes a **Download EPRF** action. It uses the original workbook template at `templates/EPRF.xlsx` and populates participant rows beginning at row 8 using each event's existing registration records:

- District (`district`)
- Participant name (`full_name`)
- Designation (`designation`)
- Phone number (`phone_number`)
- Name registered to mobile (`mobile_registered_name`, column V beginning at V8)

The event name and date are populated beside and below the `Activity :` label. The phone number is written to the EPRF as a numeric cell. The registration record retains the submitted phone number for validation and reporting. The participant count is written beside the `Total` label. The participant table expands to the exact number of registered participants, with no fixed participant-row limit. The Total row is placed immediately after the final participant (for example, 100 participants occupy rows 8–107 and Total appears on row 108). Later template sections move with the Total row, retaining the template's formatting and manually completed columns. The downloaded file is named `EPRF – [Event Name].xlsx`.

Keep `templates/EPRF.xlsx` in place when deploying the application; it is the source template for every EPRF download. No additional attendee registration fields are required.

## Weak or interrupted connections

The public page shell, stylesheet, and core branding assets are cached by the browser after the first visit, so returning users can reopen the pages during a temporary outage. Private API responses are never cached. Dashboard reads retry short network and server failures; registrations retry with the same unique submission key so a lost response cannot create a duplicate. The live photo is resized before upload, and face verification retries through jsDelivr and an alternate CDN. Saving registrations still requires a working connection to the database; if a retry cannot complete, keep the page open and submit again when service returns.
