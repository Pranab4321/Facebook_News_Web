# Deploy FB News on Netlify

The repository is configured to publish `public/` and run the existing Express API as a Netlify Function. All browser API calls use `/api/...` on the website's own domain. MongoDB must be reachable from the hosted backend. ImageKit continues to store uploaded images.

## 1. Prepare MongoDB Atlas

Create or use an Atlas cluster, create a database user, and use **Connect → Drivers** to obtain its connection string. Set the database name to `fbnewschannel`. Set `MONGODB_URI` to this connection string on Netlify. A local `mongodb://localhost:27017/...` address cannot reach your computer from Netlify.

Configure Atlas Network Access to permit your deployed backend. Ordinary Netlify Function outbound addresses are not fixed. If you choose Atlas's broad network access option, retain strong database credentials and a database user with only the permissions this app needs.

Existing local data does not transfer automatically. Import it into the chosen Atlas database if you want to preserve your headlines and admin accounts. Before publishing, point your local backend at Atlas and create your first admin through `/admin.html` if that database has no admins yet. The current application allows anyone to create the initial admin until that first account exists.

## 2. Push project files to GitHub

Include `netlify.toml`, `server/app.js`, `server/database.js`, `server/netlify/functions/api.js`, both server package files, and the frontend changes. Keep real `.env` files and credentials out of Git. The root `.gitignore` excludes environment secrets and dependency directories.

## 3. Import the GitHub repository in Netlify

Choose **Add new project → Import an existing project**, select GitHub, and select this repository. Netlify reads the root `netlify.toml` configuration.

| Setting | Value |
| --- | --- |
| Base directory | `server` |
| Build command | `node --check app.js` |
| Publish directory | `../public` (relative to the base directory) |
| Functions directory | `netlify/functions` (relative to the base directory) |
| Node version | `22` (already in `netlify.toml`) |

Use Git-based deployment. Uploading only the public folder through drag-and-drop does not deploy the backend function.

## 4. Add backend environment variables before deployment

Set these in the project's environment-variable settings, available to Functions in the Production context. Keep the private values in Netlify's settings rather than `netlify.toml` or frontend files.

| Variable | Value to supply |
| --- | --- |
| `MONGODB_URI` | Atlas connection string, including database name and database-user credentials |
| `JWT_SECRET` | Your private, strong random signing secret of at least 32 characters |
| `IMAGEKIT_PRIVATE_KEY` | ImageKit private key |
| `IMAGEKIT_URL_ENDPOINT` | Your ImageKit HTTPS URL endpoint |
| `IMAGEKIT_PUBLIC_KEY` | Optional public key, for consistency with the example settings |
| `SMTP_HOST` | Email provider host, such as `smtp.gmail.com` |
| `SMTP_PORT` | Email provider port, such as `587` |
| `SMTP_USER` | Sending account email |
| `SMTP_PASS` | Provider credential, such as your Gmail App Password |
| `SMTP_FROM` | Sending address |
| `ADMIN_NOTIFY_EMAIL` | Application notification recipient |

For SMS, also configure the existing `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, and `ADMIN_NOTIFY_PHONE` values. The existing `SMS_WEBHOOK_URL` and `EMAIL_WEBHOOK_URL` alternatives remain supported. Without a configured provider, applications still save but the corresponding notifications fail.

Use separate databases and credentials for Deploy Previews if you enable them. Redeploy after changing backend environment settings.

## 5. Deploy and check

After the deployment succeeds, open these addresses under your assigned `https://your-site.netlify.app` domain:

- `/` for the homepage.
- `/api/health` to confirm that the API function is running.
- `/api/settings/headlines` to confirm that MongoDB is reachable.
- `/admin.html` to sign in and manage headlines.
- `/applyForm.html` for reporter applications.

Create a headline with a thumbnail and check the homepage. Test the application flow and review Functions logs if a request fails. Do not publish real passwords or tokens in logs or support messages.

Thumbnail uploads are capped at **4 MB** on the frontend and backend to leave room for multipart encoding within Netlify Functions' binary request limit. Existing image URLs remain valid.

## Local development

Run `npm start` in `server/`, then open `http://localhost:5000`. The backend now also serves the frontend, so relative API URLs work locally. Restart the server after changing `.env`. Opening HTML files directly or through a separate static server will not route `/api` requests to this backend.

## References

- [Express on Netlify](https://docs.netlify.com/build/frameworks/framework-setup-guides/express/)
- [Netlify Functions request limits](https://www.netlify.com/knowledge-base/how-to-add-a-backend-api-endpoint-with-netlify-functions/)
- [Connect to MongoDB Atlas](https://www.mongodb.com/docs/atlas/connect-to-your-cluster/)
