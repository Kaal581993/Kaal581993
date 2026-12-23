#!/usr/bin/env python3
"""Update the top public repositories table in README.md between marker comments."""

import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

USERNAME = os.environ.get("GITHUB_REPOSITORY_OWNER", "Kaal581993")
TOP_N = int(os.environ.get("TOP_REPOS_LIMIT", "20"))
README_PATH = Path(__file__).resolve().parents[2] / "README.md"
START_MARKER = "<!-- TOP_REPOS_START -->"
END_MARKER = "<!-- TOP_REPOS_END -->"


def fetch_owned_public_repos(username: str) -> list[dict]:
    """Fetch all non-fork, non-archived public repositories owned by username."""
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": f"{username}-profile-updater",
    }
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"

    repos: list[dict] = []
    page = 1
    while True:
        url = (
            f"https://api.github.com/users/{urllib.parse.quote(username)}/repos"
            f"?type=owner&per_page=100&page={page}"
        )
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=30) as resp:
            batch = json.loads(resp.read().decode("utf-8"))
        if not batch:
            break
        repos.extend(batch)
        if len(batch) < 100:
            break
        page += 1

    filtered = [
        repo
        for repo in repos
        if not repo.get("fork")
        and not repo.get("archived")
        and not repo.get("private")
        and repo.get("name") != username
    ]
    # Sort by stars descending, then most recently pushed descending.
    filtered.sort(
        key=lambda r: (r.get("stargazers_count", 0), r.get("pushed_at", "")),
        reverse=True,
    )
    return filtered[:TOP_N]


def render_table(username: str, repos: list[dict]) -> str:
    """Render the Markdown table for the given repositories."""
    lines = [
        "| Repository | Views | Stars |",
        "| :--- | :---: | :---: |",
    ]
    for repo in repos:
        name = repo["name"]
        html_url = repo["html_url"]
        encoded_name = urllib.parse.quote(name, safe="")
        views_url = (
            f"https://visitor-badge.laobi.icu/badge"
            f"?page_id={urllib.parse.quote(username, safe='')}.{encoded_name}"
            f"&left_color=0D1117&right_color=00BFA5"
        )
        stars_url = (
            f"https://img.shields.io/github/stars/"
            f"{urllib.parse.quote(username, safe='')}/{encoded_name}"
            f"?style=flat-square&color=00BFA5&labelColor=0D1117"
        )
        lines.append(
            f"| **[{name}]({html_url})** | ![Views]({views_url}) | ![Stars]({stars_url}) |"
        )
    return "\n".join(lines)


def main() -> None:
    content = README_PATH.read_text(encoding="utf-8")
    pattern = re.compile(
        rf"{re.escape(START_MARKER)}.*?{re.escape(END_MARKER)}",
        re.DOTALL,
    )
    if not pattern.search(content):
        raise SystemExit(f"Markers {START_MARKER} / {END_MARKER} not found in README.md")

    repos = fetch_owned_public_repos(USERNAME)
    table = render_table(USERNAME, repos)
    replacement = f"{START_MARKER}\n{table}\n{END_MARKER}"
    updated = pattern.sub(replacement, content, count=1)

    if updated != content:
        README_PATH.write_text(updated, encoding="utf-8")
        print(f"Updated README.md with {len(repos)} repositories.")
    else:
        print("README.md top repositories table is already up to date.")


if __name__ == "__main__":
    main()
