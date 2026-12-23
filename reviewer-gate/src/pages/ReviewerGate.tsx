import React from "react";

/**
 * Drop-in React page for Portfolio-React (/review route).
 * Initiates GitHub OAuth via Netlify Functions so reviewer profile details
 * are verified and emailed to the owner before granting private repo access.
 */
export default function ReviewerGate() {
  return (
    <main
      style={{
        minHeight: "100vh",
        backgroundColor: "#0D1117",
        color: "#E6EDF3",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "2rem",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <section
        style={{
          maxWidth: "720px",
          width: "100%",
          border: "2px solid #00BFA5",
          borderRadius: "12px",
          padding: "2rem",
          backgroundColor: "#161B22",
        }}
      >
        <h1 style={{ color: "#00BFA5", marginTop: 0 }}>
          Security &amp; Compliance Reviewer Gate
        </h1>
        <p style={{ fontSize: "1.125rem", lineHeight: 1.6 }}>
          Reviewer GitHub profile details submitted via this Reviewer Access
          Gate are recorded and shared with the Owner for security and
          compliance purposes. Any malicious activity will be reported and
          investigated immediately. Please do not misuse the repositories for
          any malicious activity or illegal actions that may violate the
          repository&apos;s terms of service, Cyber Crime laws, or community
          guidelines. Violating these guidelines may result in legal
          consequences.
        </p>
        <a
          href="/.netlify/functions/github-auth-start"
          style={{
            display: "inline-block",
            marginTop: "1.25rem",
            padding: "0.85rem 1.5rem",
            backgroundColor: "#00BFA5",
            color: "#0D1117",
            fontWeight: 700,
            borderRadius: "8px",
            textDecoration: "none",
          }}
        >
          Sign in with GitHub to Request Review Access
        </a>
      </section>
    </main>
  );
}
