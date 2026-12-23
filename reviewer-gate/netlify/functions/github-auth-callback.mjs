import crypto from "node:crypto";

const COOKIE_NAME = "gh_oauth_state";

function parseCookies(header = "") {
  return Object.fromEntries(
    header
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const idx = part.indexOf("=");
        return idx === -1
          ? [part, ""]
          : [part.slice(0, idx), decodeURIComponent(part.slice(idx + 1))];
      })
  );
}

function verifyState(nonce, signedCookie, secret) {
  if (!nonce || !signedCookie || !secret) return false;
  const parts = signedCookie.split(".");
  if (parts.length !== 2) return false;
  const [cookieNonce, providedSig] = parts;
  if (cookieNonce !== nonce) return false;
  const expectedSig = crypto.createHmac("sha256", secret).update(nonce).digest("hex");
  const a = Buffer.from(providedSig, "hex");
  const b = Buffer.from(expectedSig, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function exchangeCodeForToken(code, clientId, clientSecret, redirectUri) {
  const resp = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });
  if (!resp.ok) {
    throw new Error(`Token exchange failed with HTTP ${resp.status}`);
  }
  const data = await resp.json();
  if (!data.access_token) {
    throw new Error(data.error_description || "Missing access_token from GitHub");
  }
  return data.access_token;
}

async function fetchGitHubReviewer(accessToken) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "Kaal581993-Reviewer-Gate",
  };
  const userResp = await fetch("https://api.github.com/user", { headers });
  if (!userResp.ok) {
    throw new Error(`GitHub /user lookup failed with HTTP ${userResp.status}`);
  }
  const user = await userResp.json();

  let primaryEmail = user.email || null;
  const emailResp = await fetch("https://api.github.com/user/emails", { headers });
  if (emailResp.ok) {
    const emails = await emailResp.json();
    const verifiedPrimary = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified);
    if (verifiedPrimary) {
      primaryEmail = verifiedPrimary.email;
    }
  }
  return { user, primaryEmail };
}

async function sendOwnerEmail({ user, primaryEmail, clientIp, userAgent, timestamp }) {
  const apiKey = process.env.RESEND_API_KEY;
  const ownerEmail = process.env.OWNER_EMAIL || "viral.prajapati.nmims@gmail.com";
  const senderEmail = process.env.SENDER_EMAIL || "Reviewer Gate <onboarding@resend.dev>";
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const html = `
    <h2>GitHub Reviewer Access Notification</h2>
    <p>A reviewer authenticated via GitHub OAuth on your portfolio Reviewer Access Gate.</p>
    <table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse;">
      <tr><td><strong>GitHub Username</strong></td><td><a href="${escapeHtml(user.html_url)}">@${escapeHtml(user.login)}</a></td></tr>
      <tr><td><strong>GitHub User ID</strong></td><td>${escapeHtml(user.id)}</td></tr>
      <tr><td><strong>Name</strong></td><td>${escapeHtml(user.name || "N/A")}</td></tr>
      <tr><td><strong>Verified Email</strong></td><td>${escapeHtml(primaryEmail || "Hidden / Not Provided")}</td></tr>
      <tr><td><strong>Company</strong></td><td>${escapeHtml(user.company || "N/A")}</td></tr>
      <tr><td><strong>Location</strong></td><td>${escapeHtml(user.location || "N/A")}</td></tr>
      <tr><td><strong>Public Repos / Followers</strong></td><td>${escapeHtml(user.public_repos)} / ${escapeHtml(user.followers)}</td></tr>
      <tr><td><strong>Account Created</strong></td><td>${escapeHtml(user.created_at)}</td></tr>
      <tr><td><strong>Timestamp (UTC)</strong></td><td>${escapeHtml(timestamp)}</td></tr>
      <tr><td><strong>Client IP</strong></td><td>${escapeHtml(clientIp)}</td></tr>
      <tr><td><strong>User-Agent</strong></td><td>${escapeHtml(userAgent)}</td></tr>
    </table>
  `;

  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: senderEmail,
      to: [ownerEmail],
      subject: `[Security Notice] GitHub Reviewer Verified: @${user.login}`,
      html,
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Email delivery failed (${resp.status}): ${errText}`);
  }
}

async function inviteToGatedRepos(login) {
  const pat = process.env.GITHUB_PAT_INVITER;
  const rawRepos = process.env.GATED_REPOS || "";
  const repos = rawRepos.split(",").map((r) => r.trim()).filter(Boolean);
  if (!pat || repos.length === 0) return [];

  const invited = [];
  for (const repoSlug of repos) {
    const resp = await fetch(
      `https://api.github.com/repos/${repoSlug}/collaborators/${encodeURIComponent(login)}`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${pat}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
          "User-Agent": "Kaal581993-Reviewer-Gate",
        },
        body: JSON.stringify({ permission: "pull" }),
      }
    );
    if (resp.ok) {
      invited.push(repoSlug);
    }
  }
  return invited;
}

export async function handler(event) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  const stateSecret = process.env.OAUTH_STATE_SECRET;
  const siteUrl = (process.env.SITE_URL || `https://${event.headers.host}`).replace(/\/$/, "");
  const clearCookie = `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

  const { code, state } = event.queryStringParameters || {};
  const cookies = parseCookies(event.headers.cookie || "");

  if (!code || !verifyState(state, cookies[COOKIE_NAME], stateSecret)) {
    return {
      statusCode: 400,
      headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": clearCookie },
      body: "<h2>Invalid or expired OAuth state. Please restart sign-in.</h2>",
    };
  }

  try {
    const redirectUri = `${siteUrl}/.netlify/functions/github-auth-callback`;
    const accessToken = await exchangeCodeForToken(code, clientId, clientSecret, redirectUri);
    const { user, primaryEmail } = await fetchGitHubReviewer(accessToken);

    const clientIp =
      event.headers["x-nf-client-connection-ip"] ||
      event.headers["x-forwarded-for"] ||
      "unknown";
    const userAgent = event.headers["user-agent"] || "unknown";
    const timestamp = new Date().toISOString();

    await sendOwnerEmail({ user, primaryEmail, clientIp, userAgent, timestamp });
    const invitedRepos = await inviteToGatedRepos(user.login);

    const inviteNote = invitedRepos.length
      ? `<p>Read-only repository invitations sent for: <strong>${escapeHtml(invitedRepos.join(", "))}</strong>.</p>`
      : "<p>Your review access request has been sent to the owner for approval.</p>";

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Set-Cookie": clearCookie,
        "Cache-Control": "no-store",
      },
      body: `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Reviewer Verified</title></head>
<body style="background:#0D1117;color:#E6EDF3;font-family:system-ui,sans-serif;padding:40px;max-width:640px;margin:0 auto;">
  <h1 style="color:#00BFA5;">Reviewer Identity Verified</h1>
  <p>Thank you, <strong>@${escapeHtml(user.login)}</strong>. Your GitHub profile details have been recorded and shared with the owner for security and compliance.</p>
  ${inviteNote}
  <p><a href="https://github.com/Kaal581993" style="color:#00BFA5;">Return to GitHub Profile</a></p>
</body>
</html>`,
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": clearCookie },
      body: `<h2>Verification failed</h2><p>${escapeHtml(err.message)}</p>`,
    };
  }
}
