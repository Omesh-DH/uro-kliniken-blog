# URO Kliniken Blog

The blog as a stand-alone website, with an admin panel for posting without code.

| Part | Where |
| --- | --- |
| Blog | `index.html`, `ub-blog.js`, `ub-blog.css` |
| Admin panel | `admin/` (add `/admin/` to the blog's address) |
| All posts, settings, authors, clinics | `content/blog.json` |
| Uploaded photos | `uploads/` |

## Posting

1. Open the blog's address with `/admin/` at the end and log in with your access key.
2. Click **New post**, or **Edit** / **Delete** under an existing post.
3. Click **Publish**. The blog updates in about a minute.

Videos are added as YouTube or Facebook links. Photos are resized automatically.

## Access key

The admin panel logs in with a GitHub "fine-grained personal access token" limited to this repository, with the permission **Contents: Read and write**. The login page links to the right place. Treat the key like a password. If it is lost or leaked, delete it in GitHub under Settings > Developer settings > Personal access tokens, and create a new one.

Drafts are not shown on the blog, but they are stored in `content/blog.json`, so a technical person could read them. Never put confidential or patient information in a draft.

## Moving or renaming

If the repository gets a new name or owner, change `admin/config.js`. The site is plain files and runs on any web host that publishes from this repository.
