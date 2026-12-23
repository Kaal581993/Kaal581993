import crypto from "node:crypto";

const COOKIE_NAME = "gh_oauth_state";

function signState(nonce, secret) {
  const sig = crypto.createHmac("sha256", secret).update(nonce).digest("hex");
  return `${nonce}.${sig}`;
}

export async function handler(event) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const stateSecret = process.env.OAUTH_STATE_SECRET;
  const siteUrl = (process.env.SITE_URL || `https://${event.headers.host}`).replace(/\/$/, "");

  if (!clientId || !stateSecret) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "OAuth server configuration is incomplete." }),
    };
  }

  const nonce = crypto.randomBytes(24).toString("hex");
  const signedState = signState(nonce, stateSecret);
  const redirectUri = `${siteUrl}/.netlify/functions/github-auth-callback`;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: "read:user user:email",
    state: nonce,
  });

  const isHttps = siteUrl.startsWith("https://");
  const cookie = [
    `${COOKIE_NAME}=${encodeURIComponent(signedState)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=600",
    ...(isHttps ? ["Secure"] : []),
  ].join("; ");

  return {
    statusCode: 302,
    headers: {
      Location: `https://github.com/login/oauth/authorize?${params.toString()}`,
      "Set-Cookie": cookie,
      "Cache-Control": "no-store",
    },
    body: "",
  };
}
