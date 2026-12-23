# Reviewer Access Gate (Netlify Functions + GitHub OAuth)

This folder contains the drop-in backend & React page for `portfolio-viral-prajapati.netlify.app` (`Kaal581993/Portfolio-React`) to verify reviewers via **GitHub OAuth**, email their verified GitHub profile details to the owner, and optionally send read-only collaborator invites for private repositories.

## Setup in `Kaal581993/Portfolio-React`

1. Copy `netlify/functions/` and `netlify.toml` into the root of `Portfolio-React`.
2. Copy `src/pages/ReviewerGate.tsx` into `Portfolio-React/src/pages/ReviewerGate.tsx` and wire route `/review` to `<ReviewerGate />` in your router.
3. Create a **GitHub OAuth App** (GitHub Settings -> Developer settings -> OAuth Apps):
   - Homepage URL: `https://portfolio-viral-prajapati.netlify.app`
   - Authorization callback URL: `https://portfolio-viral-prajapati.netlify.app/.netlify/functions/github-auth-callback`
4. Configure these **Netlify Environment Variables**:
   - `GITHUB_CLIENT_ID`: OAuth App Client ID
   - `GITHUB_CLIENT_SECRET`: OAuth App Client Secret
   - `OAUTH_STATE_SECRET`: Random 32+ char hex secret (`openssl rand -hex 32`)
   - `RESEND_API_KEY`: API key from [resend.com](https://resend.com) for transactional email delivery
   - `OWNER_EMAIL`: `viral.prajapati.nmims@gmail.com`
   - `SENDER_EMAIL`: Verified sender address (e.g. `Reviewer Gate <security@yourdomain.com>`)
   - `SITE_URL`: `https://portfolio-viral-prajapati.netlify.app`
   - *(Optional)* `GATED_REPOS`: Comma-separated private repo slugs (e.g. `Kaal581993/Repo1,Kaal581993/Repo2`)
   - *(Optional)* `GITHUB_PAT_INVITER`: Fine-grained PAT with `Administration: write` on those private repos to auto-send `pull` collaborator invitations
