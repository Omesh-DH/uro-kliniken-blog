# URO Kliniken Blog

The blog as a stand-alone website, with an admin panel for posting without code.

| Part | Where |
| --- | --- |
| Blog | `index.html`, `ub-blog.js`, `ub-blog.css` |
| Admin panel | `admin/` (add `/admin/` to the blog's address) |
| All posts, settings, authors, clinics | `content/blog.json` |
| Uploaded photos | `uploads/` |

## Posting

1. Open the blog's address with `/admin/` at the end and enter your password.
2. Click **New post**, or **Edit** / **Delete** under an existing post.
3. Click **Publish**. The blog updates in about a minute.

Videos are added as YouTube or Facebook links. Photos are resized automatically.

## Password

The admin panel opens with a password. It is set once, on the first visit to `/admin/`: the setup page asks for a GitHub "fine-grained personal access token" limited to this repository (Contents: Read and write) and locks it with the password (AES-256-GCM, PBKDF2) in `admin/login.json`.

That file is public, so the password must be long and random. The token expires after a year; then use **Forgot the password?** to set it up again. If the password leaks, delete the token in GitHub (Settings > Developer settings > Personal access tokens) and set it up again. Changing the password alone is not enough, because old versions of the file stay in the history.

Drafts are not shown on the blog, but they are stored in `content/blog.json`, so a technical person could read them. Never put confidential or patient information in a draft.

## Moving or renaming

If the repository gets a new name or owner, change `admin/config.js`. The site is plain files and runs on any web host that publishes from this repository.
