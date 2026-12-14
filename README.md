# Ardelle website and Employee Studio

This folder is the whole Ardelle website:

- `index.html` and `img/`: the public website.
- `studio/`: the **Employee login** area, linked from the website's menu and footer. It holds invoicing today, with room for inventory and team chat later.

There is no build step. The folder is plain HTML, CSS and JavaScript, so any static host can serve it.

## How the security works

- **Sign-in:** a one-time link is emailed to the person. Nobody has a password to leak.
- **Who gets in:** only emails an owner has invited on the Studio's **Team** page, plus the first owner's email. Anyone else can request a link, but after signing in they see a "No access" screen and no data.
- **Rules live in the database.** The protection is Supabase row-level security, not the page, so it can't be bypassed from a browser.

| | Owner | Team |
|---|---|---|
| Create and edit invoices, clients, payments | ✓ | ✓ |
| Download PDFs, copy email text | ✓ | ✓ |
| Use the price list | ✓ | ✓ |
| Change prices, business details, numbering | ✓ | |
| Delete invoices or clients | ✓ | |
| Invite people, change access, remove access | ✓ | |

Each invoice records who created it and who last edited it.

## One-time setup (about 15 minutes)

### 1. Create the database (Supabase, free)
1. Sign up at **supabase.com**. Signing in with GitHub is easiest. Then click **New project**, name it `ardelle`, choose a strong database password (keep it in your password manager) and pick the region closest to you, for example *Central US*.
2. When the project is ready, open **SQL Editor**, then **New query**.
3. Open `studio/supabase/schema.sql` and paste the whole file into the query box.
4. In the query box, not in the file, replace `YOUR-EMAIL@example.com` with **your own email**. That email becomes the first owner. Click **Run**, and you should see "Success".
5. Go to **Project Settings → API** (also called **Data API**). Copy the **Project URL** and the **anon public** key into `studio/config.js`.
   *Never use the `service_role` key anywhere.*

### 2. The site is already online (GitHub Pages, free)
It's published from this repository's `main` branch at
**https://elvisdanielmathews-cyber.github.io/ardelle-website/**. Every change pushed to `main` goes live within a minute or two.
To use your own domain later (about $12 a year), go to the repository's **Settings → Pages → Custom domain**.

To set the Supabase values, edit `studio/config.js` on GitHub using the pencil icon, then commit.

### 3. Connect sign-in to your site's address
In Supabase, go to **Authentication → URL Configuration**:
- **Site URL:** `https://elvisdanielmathews-cyber.github.io/ardelle-website/studio/`
- **Redirect URLs:** add `https://elvisdanielmathews-cyber.github.io/ardelle-website/studio/`, and your own domain's `/studio/` address once you have one.

Optional: under **Authentication → Emails**, change the "Magic Link" email subject to something like *Your Ardelle Studio sign-in link*.

### 4. Sign in and bring over your data
1. Open https://elvisdanielmathews-cyber.github.io/ardelle-website/, click **Employee login**, type your email and click the link in your inbox.
2. Go to **Business details → Bring in existing data** and choose `ardelle-invoicing-export.json` (sent separately; it holds client names, so don't put it in the website folder). This copies invoices, clients and settings from the earlier Claude version.
3. Fill in your phone number, email and payment handles.

### 5. Invite the team
Open **Team**, enter each person's email and name, and choose **Team** or **Owner**. Then send them the website address and tell them to use **Employee login**.

To take someone's access away, click **Remove access**. It takes effect on their next page load.

## Good to know
- **Free tier limits:** Supabase's free plan pauses a project after a week with no activity. Opening the Studio wakes it, or you can upgrade to Pro ($25 a month) to avoid pausing. Its built-in email sender is limited to a few sign-in emails an hour. That's fine for a small team, but for more, add a free sender such as Resend under **Authentication → SMTP**.
- **Backups:** Supabase Pro includes daily backups. On the free plan, use **Database → Backups**, or export from the Table editor now and then.
- **Updating the site:** push to `main`. GitHub Pages republishes automatically.
