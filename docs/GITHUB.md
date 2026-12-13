# Publish SkyLab to GitHub

A local Git repository has been initialized at `D:\VS CODE\FYP` and the safe
project files are staged. The first commit has not been created because no Git
author identity is configured yet. The Git CLI is not installed on this machine;
use **GitHub Desktop** (recommended) or install Git first.

Do not upload `.env`, `server/.data`, `node_modules`, `dist`, upload folders,
test artifacts or any real patient/payment data. The repository `.gitignore`
already excludes them.

---

## Option A - GitHub Desktop (recommended)

1. Install GitHub Desktop from <https://desktop.github.com/> and sign in with
   your GitHub account.
2. Choose **File -> Add local repository**.
3. Select `D:\VS CODE\FYP`.
4. If GitHub Desktop says the folder is not a Git repository, click
   **create a repository**:
   - Name: `skylab`
   - Local path: the parent folder (`D:\VS CODE`)
   - Git ignore: **None** (the project already has `.gitignore`)
   - License: none, unless you want one
5. Open the **Changes** tab. The safe files are already staged. Confirm that
   these are **not** listed:
   - `node_modules`
   - `.env`
   - `server/.data`
   - `dist`
   - `test-results`, `playwright-report`
6. Enter a summary such as `Initial commit: SkyLab diagnostics platform` and
   click **Commit to main**.
7. Click **Publish repository**.
   - Keep **Keep this code private** checked unless you intentionally want a
     public repository.
   - Uncheck **Keep this code private** only after reviewing the file list.
8. GitHub Desktop uploads the committed files and opens the new repository in
   your browser.

If you already created an empty repository on github.com, use
**Repository -> Repository settings -> Remote** and set the remote URL, then
push instead of publishing a new repository.

## Option B - Git CLI

Install Git for Windows (this environment has `winget`):

```powershell
winget install --id Git.Git -e --source winget
```

Close and reopen the terminal, then:

```powershell
cd "D:\VS CODE\FYP"
git --version

git config --global user.name "Your Name"
git config --global user.email "you@example.com"

# The local repository already exists; refresh the staged snapshot instead.
git add .
git status
```

Read the `git status` list before committing. It must not contain `.env`,
`server/.data`, `node_modules` or build output. Then:

```powershell
git commit -m "Initial commit: SkyLab diagnostics platform"
git branch -M main
```

Create an empty repository on github.com (do not add a README, `.gitignore` or
license there), then connect and push:

```powershell
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

Git Credential Manager opens a browser window the first time. Sign in there; do
not paste a personal access token into a file in the project.

If you use the GitHub CLI instead, install it with
`winget install --id GitHub.cli -e --source winget` and run:

```powershell
gh auth login
gh repo create <your-repo> --private --source . --remote origin --push
```

## Before you publish: secret check

From the project root:

```powershell
git status --short
git check-ignore -v .env server/.data node_modules client/dist server/dist
```

The second command should print a matching `.gitignore` rule for each path.
You can also scan tracked files:

```powershell
git grep -n -I -E "sb_secret_|service_role|SUPABASE_SERVICE_ROLE_KEY=.+|DATABASE_URL=postgres|EASYPAISA_PASSWORD=.+|AI_API_KEY=.+"
```

The `.env.example` file contains empty variable names, which is safe. Real keys
must never appear. If a secret is committed:

1. Rotate it immediately in Supabase, Google Cloud and any other provider.
2. Delete the GitHub repository if it was just created.
3. Recreate the repository from a clean folder, or rewrite history with
   `git filter-repo` before pushing again.

## Recommended repository settings

- Keep the repository **private** while it contains project coursework or any
  deployment details.
- Add a short repository description: "AI-assisted lab booking, home sample
  collection and report management platform."
- Do not add screenshots containing real patient data, phone numbers, addresses
  or payment receipts.
- Keep deployment secrets in the hosting provider's environment settings, not in
  GitHub Actions files or committed `.env` files.
