# Deploying the client demo

Two separate parts, both on demo data only:

| Part | Where | URL (expected) |
|---|---|---|
| Demo app (Postgres + API + web) | Render, Frankfurt, from [`render.yaml`](render.yaml) | https://mobile-app-demo-web.onrender.com |
| User guide + walkthrough video | AWS S3 + CloudFront, password protected | https://&lt;id&gt;.cloudfront.net/mobile_app/ |

Nothing in the repo holds a real key. Render generates `JWT_SECRET` and the database password itself;
the docs password is typed in once when the AWS stack is created.

---

## 1. GitHub

1. Make the repo private: GitHub → `trushalshah123/Sales-Estimations` → Settings → General →
   Danger Zone → Change visibility → Private.
2. The project lives on the **`mobile_app`** branch. `main` is only an index.

## 2. Demo app on Render

1. Sign up at https://render.com with the GitHub account `trushalshah123` (or sign in).
2. When Render asks for GitHub access, allow it for the repo `Sales-Estimations` only.
3. Render dashboard → **New** → **Blueprint** → pick `Sales-Estimations`, branch **`mobile_app`**.
   Render reads `render.yaml` and lists three resources:

   | Resource | Plan | Approx. cost |
   |---|---|---|
   | `mobile-app-demo-db` (Postgres 17) | basic-256mb | about $6 / month |
   | `mobile-app-demo-api` (NestJS) + 1 GB disk | starter | about $7 / month + $0.25 |
   | `mobile-app-demo-web` (Next.js) | starter | about $7 / month |

   Check the prices on the screen; Render shows the current ones. Add a payment method when asked.
4. Click **Apply**. The first deploy takes about 5–8 minutes. The API log should show
   `Applying migration`, `Database is empty: seeding demo data`, `Seed complete`.
5. Check the addresses Render gave the two services (top of each service page).
   - If they are `mobile-app-demo-api.onrender.com` and `mobile-app-demo-web.onrender.com`: nothing to do.
   - If Render added a suffix (the name was taken):
     1. API service → Environment → `WEB_ORIGIN` = the web address, e.g. `https://mobile-app-demo-web-abcd.onrender.com` → Save and deploy.
     2. Web service → Environment → `NEXT_PUBLIC_API_URL` = the API address + `/api` → Save, rebuild and deploy.
     3. Edit the "Open the demo app" link in `deploy/aws/landing/index.html` before publishing the docs.
6. Open the web address, sign in as `office@gruen-demo.de` / `demo1234`, and open the dashboard.
   Other users: `employee@`, `teamleader@`, `manager@`, `admin@gruen-demo.de`, same password.

Cheaper option: set both services to `plan: free` and remove the `disk:` block. Then the services sleep
after 15 minutes idle (about a minute to wake), and uploaded photos, signatures and report PDFs
disappear on every restart, so seeded pictures break too. Free Postgres is deleted after 30 days.
Not recommended for a client demo.

### Resetting the demo data

API service → Environment → `FORCE_SEED` = `true` → Save and deploy. After the deploy is live,
set it back to `false` (otherwise every restart wipes the data again).

## 3. User guide and video on AWS (S3 + CloudFront)

1. Sign in to an AWS account that you may use for this. You need permission for CloudFormation,
   S3 and CloudFront.
2. Install the AWS CLI on this machine: `winget install Amazon.AWSCLI`, then open a new terminal.
3. Sign the CLI in: `aws configure sso` (recommended) or `aws configure` with an access key.
   You type the credentials in yourself; nothing is stored in the repo.
4. Choose a docs password (at least 10 characters) and create the stack (about 5–10 minutes,
   CloudFront is slow to create):

   ```bash
   aws cloudformation deploy \
     --region eu-central-1 \
     --stack-name mobile-app-docs \
     --template-file deploy/aws/docs-site.yaml \
     --parameter-overrides DocsUser=client DocsPassword='<your password>'
   ```

5. Upload the docs (from the repo root, in Git Bash):

   ```bash
   AWS_REGION=eu-central-1 bash deploy/aws/publish-docs.sh mobile-app-docs
   ```

   It prints the address, e.g. `https://d1234abcd.cloudfront.net/mobile_app/`.
6. Open the address. The browser asks for a user name and password: `client` and your password.
   You should see the landing page with the video, a link to the user guide and the demo app.
7. Send the client the address, the docs user and password, and the demo logins.

What gets published under `/mobile_app/`:

| Path | Content |
|---|---|
| `/mobile_app/` | landing page (`deploy/aws/landing/index.html`) |
| `/mobile_app/user-guide/` | `docs/user-guide/index.html` |
| `/mobile_app/video/` | walkthrough MP4, subtitles (SRT, VTT), narration script |

To publish changes later, run step 5 again. To change the password, run step 4 again with the new
password. The password is stored inside the CloudFront Function code, so anyone with access to that
AWS account can read it.

Already have a bucket and distribution? Run `bash deploy/aws/publish-docs.sh <bucket> <distribution-id>`
instead; the CloudFront Function in `docs-site.yaml` shows the basic-auth check to attach to it.
