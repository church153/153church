"""Fetch latest YouTube videos (3 long-form + 6 shorts) without an API key.

Uses the public YouTube channel RSS feed as primary source, verifies each
video's type (Shorts vs regular long-form video) by checking redirects on
https://www.youtube.com/shorts/{video_id}, and supplements from the public
/videos and /shorts channel pages when the 15-item RSS feed does not contain
enough items of either type.
"""

from __future__ import annotations

import argparse
import html as html_lib
import json
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

CHANNEL_ID = "UCOZmBl7EjtHdkLwxqOm923A"
CHANNEL_HANDLES = ["@153church", "@153church_kr"]
CHANNEL_NAME = "153교회"
CHANNEL_URL = f"https://www.youtube.com/channel/{CHANNEL_ID}"

TARGET_VIDEOS = 3
TARGET_SHORTS = 6

KST = timezone(timedelta(hours=9))

REQUEST_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
}

XML_NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "yt": "http://www.youtube.com/xml/schemas/2015",
    "media": "http://search.yahoo.com/mrss/",
}


def http_get_text(url: str, timeout: int = 15) -> tuple[str, str]:
    """Fetch a URL and return (final_url, decoded_body)."""
    req = urllib.request.Request(url, headers=REQUEST_HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        final_url = resp.geturl()
        body = resp.read().decode("utf-8", errors="replace")
    return final_url, body


def url_exists(url: str, timeout: int = 10) -> bool:
    """Return True if a HEAD request succeeds with HTTP 200."""
    req = urllib.request.Request(url, headers=REQUEST_HEADERS, method="HEAD")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status == 200
    except urllib.error.HTTPError:
        return False
    except urllib.error.URLError:
        return False


def resolve_channel_id(handles: list[str] | None = None) -> str:
    """Resolve the active YouTube channel ID from candidate handles, falling back to CHANNEL_ID."""
    for handle in handles or CHANNEL_HANDLES:
        clean_handle = handle if handle.startswith("@") else f"@{handle}"
        url = f"https://www.youtube.com/{clean_handle}"
        try:
            _, body = http_get_text(url, timeout=12)
        except (urllib.error.HTTPError, urllib.error.URLError):
            continue
        match = re.search(r'"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]+)"', body)
        if not match:
            match = re.search(r"channel_id=(UC[a-zA-Z0-9_-]+)", body)
        if match:
            return match.group(1)
    return CHANNEL_ID


def check_is_short(video_id: str) -> bool:
    """Classify a video ID by inspecting redirect behavior on /shorts/{video_id}.

    YouTube keeps /shorts/{id} for genuine Shorts and redirects regular
    long-form videos to /watch?v={id}.
    """
    shorts_url = f"https://www.youtube.com/shorts/{video_id}"
    for method in ("HEAD", "GET"):
        req = urllib.request.Request(shorts_url, headers=REQUEST_HEADERS, method=method)
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                final_url = resp.geturl()
                if "/shorts/" in final_url:
                    return True
                if "/watch" in final_url:
                    return False
                if method == "GET":
                    body = resp.read().decode("utf-8", errors="replace")
                    if f"/shorts/{video_id}" in body and '"isShortsEligible":true' in body:
                        return True
        except urllib.error.HTTPError as exc:
            if exc.code == 405 and method == "HEAD":
                continue
            break
        except urllib.error.URLError:
            break

    # Fallback: check watch page canonical / duration metadata
    try:
        _, watch_html = http_get_text(f"https://www.youtube.com/watch?v={video_id}", timeout=12)
        if f'"canonicalBaseUrl":"/shorts/{video_id}"' in watch_html:
            return True
    except (urllib.error.HTTPError, urllib.error.URLError):
        pass
    return False


def format_kst_date(iso_str: str) -> str:
    """Convert an ISO-8601 timestamp string to YYYY.MM.DD in KST."""
    if not iso_str:
        return ""
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        return dt.astimezone(KST).strftime("%Y.%m.%d")
    except ValueError:
        match = re.match(r"(\d{4})-(\d{2})-(\d{2})", iso_str)
        return f"{match.group(1)}.{match.group(2)}.{match.group(3)}" if match else ""


def clean_title(raw_title: str, *, is_short: bool) -> str:
    """Strip trailing hashtags and repetitive short-tag prefixes for clean UI display."""
    text = html_lib.unescape(raw_title).strip()
    # Remove YouTube's automatic ' - YouTube' suffix if parsed from HTML <title>
    text = re.sub(r"\s*-\s*YouTube\s*$", "", text)
    # Remove trailing hashtag groups such as ', #shorts, #예수님, #성경' or '#shorts #성경'
    text = re.sub(r"(?:[,\s]*#[^\s,#]+)+\s*$", "", text).strip()
    text = text.rstrip(",").strip()
    if is_short:
        text = re.sub(r"^\[하루한말씀\]\s*", "", text).strip()
    return text or html_lib.unescape(raw_title).strip()


def extract_scripture(title: str, description: str) -> str:
    """Extract a scripture reference from the video title or description when available."""
    # Match patterns like '시편 56편(2)', '시편56:10', '시 56:7~13'
    title_match = re.search(
        r"((?:창세기|출애굽기|레위기|민수기|신명기|여호수아|사사기|룻기|사무엘상|사무엘하|"
        r"열왕기상|열왕기하|역대상|역대하|에스라|느헤미야|에스더|욥기|시편|잠언|전도서|"
        r"아가|이사야|예레미야|예레미야애가|에스겔|다니엘|호세아|요엘|아모스|오바댜|요나|"
        r"미가|나훔|하박국|스바냐|학개|스가랴|말라기|마태복음|마가복음|누가복음|요한복음|"
        r"사도행전|로마서|고린도전서|고린도후서|갈라디아서|에베소서|빌립보서|골로새서|"
        r"데살로니가전서|데살로니가후서|디모데전서|디모데후서|디도서|빌레몬서|히브리서|"
        r"야고보서|베드로전서|베드로후서|요한일서|요한이서|요한삼서|유다서|요한계시록)"
        r"\s*\d+(?:편(?:\(\d+\))?|장)?(?::\d+(?:[~-]\d+)?)?)",
        title,
    )
    if title_match:
        return title_match.group(1).strip()

    desc_match = re.search(r"\(([^()\n]{2,30}\d+:\d+[^()\n]*)\)", description)
    if desc_match:
        return desc_match.group(1).strip()
    return "153교회 말씀"


def build_item(
    video_id: str,
    raw_title: str,
    published: str,
    description: str,
    *,
    is_short: bool,
) -> dict[str, Any]:
    """Construct a normalized video or short dictionary."""
    title = clean_title(raw_title, is_short=is_short)
    date_str = format_kst_date(published)

    if is_short:
        oar2_url = f"https://i.ytimg.com/vi/{video_id}/oar2.jpg"
        hq_url = f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
        thumb = oar2_url if url_exists(oar2_url) else hq_url
        return {
            "id": video_id,
            "type": "short",
            "title": title,
            "raw_title": html_lib.unescape(raw_title).strip(),
            "published": published,
            "date": date_str,
            "url": f"https://www.youtube.com/shorts/{video_id}",
            "thumbnail": thumb,
            "thumbnail_hq": hq_url,
        }

    return {
        "id": video_id,
        "type": "video",
        "title": title,
        "raw_title": html_lib.unescape(raw_title).strip(),
        "scripture": extract_scripture(title, description),
        "published": published,
        "date": date_str,
        "speaker": "안이삭 목사",
        "url": f"https://www.youtube.com/watch?v={video_id}",
        "thumbnail": f"https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg",
        "thumbnail_hq": f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
    }


def fetch_rss_entries(channel_id: str) -> list[dict[str, str]]:
    """Fetch and parse up to 15 recent entries from the YouTube channel RSS feed."""
    rss_url = f"https://www.youtube.com/feeds/videos.xml?channel_id={channel_id}"
    _, xml_text = http_get_text(rss_url, timeout=15)
    root = ET.fromstring(xml_text)

    entries: list[dict[str, str]] = []
    for entry in root.findall("atom:entry", XML_NS):
        video_id = entry.findtext("yt:videoId", default="", namespaces=XML_NS).strip()
        raw_title = entry.findtext("atom:title", default="", namespaces=XML_NS).strip()
        published = entry.findtext("atom:published", default="", namespaces=XML_NS).strip()
        description = entry.findtext("media:group/media:description", default="", namespaces=XML_NS).strip()
        if video_id:
            entries.append(
                {
                    "id": video_id,
                    "raw_title": raw_title,
                    "published": published,
                    "description": description,
                }
            )
    return entries


def fetch_tab_video_ids(channel_id: str, tab: str) -> list[str]:
    """Extract ordered unique video IDs from a public channel tab (/videos or /shorts)."""
    url = f"https://www.youtube.com/channel/{channel_id}/{tab}"
    _, html_text = http_get_text(url, timeout=15)
    match = re.search(r"var ytInitialData = (\{.*?\});</script>", html_text)
    search_blob = match.group(1) if match else html_text

    if tab == "shorts":
        # Prefer reelWatchEndpoint videoIds in display order, fallback to generic videoId
        ids = re.findall(r'"reelWatchEndpoint"\s*:\s*\{\s*"videoId"\s*:\s*"([a-zA-Z0-9_-]{11})"', search_blob)
        if not ids:
            ids = re.findall(r'"videoId"\s*:\s*"([a-zA-Z0-9_-]{11})"', search_blob)
    else:
        ids = re.findall(r'"videoId"\s*:\s*"([a-zA-Z0-9_-]{11})"', search_blob)

    return list(dict.fromkeys(ids))


def fetch_watch_metadata(video_id: str) -> dict[str, str]:
    """Fetch title, uploadDate, and description from a public watch page."""
    url = f"https://www.youtube.com/watch?v={video_id}"
    _, html_text = http_get_text(url, timeout=15)

    title_match = re.search(r"<title>(.*?)</title>", html_text, re.DOTALL)
    raw_title = html_lib.unescape(title_match.group(1)).strip() if title_match else video_id
    raw_title = re.sub(r"\s*-\s*YouTube\s*$", "", raw_title)

    date_match = (
        re.search(r'"uploadDate"\s*:\s*"([^"]+)"', html_text)
        or re.search(r'"publishDate"\s*:\s*"([^"]+)"', html_text)
        or re.search(r'<meta itemprop="datePublished" content="([^"]+)"', html_text)
    )
    published = date_match.group(1) if date_match else ""

    desc_match = re.search(r'"shortDescription"\s*:\s*"((?:\\.|[^"\\])*)"', html_text)
    description = ""
    if desc_match:
        try:
            description = json.loads(f'"{desc_match.group(1)}"')
        except json.JSONDecodeError:
            description = ""

    return {
        "id": video_id,
        "raw_title": raw_title,
        "published": published,
        "description": description,
    }


def collect_youtube_data(channel_id: str) -> dict[str, Any]:
    """Collect 3 latest long-form videos and 6 latest Shorts strictly separated."""
    rss_entries = fetch_rss_entries(channel_id)

    videos: list[dict[str, Any]] = []
    shorts: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    # Step 1: Classify RSS entries via /shorts/{video_id} redirect check
    for entry in rss_entries:
        vid = entry["id"]
        if vid in seen_ids:
            continue
        seen_ids.add(vid)

        is_short = check_is_short(vid)
        if is_short and len(shorts) < TARGET_SHORTS:
            shorts.append(
                build_item(vid, entry["raw_title"], entry["published"], entry["description"], is_short=True)
            )
        elif not is_short and len(videos) < TARGET_VIDEOS:
            videos.append(
                build_item(vid, entry["raw_title"], entry["published"], entry["description"], is_short=False)
            )

        if len(videos) >= TARGET_VIDEOS and len(shorts) >= TARGET_SHORTS:
            break

    # Step 2: Supplement long-form videos from /videos tab if RSS had fewer than 3
    if len(videos) < TARGET_VIDEOS:
        for vid in fetch_tab_video_ids(channel_id, "videos"):
            if vid in seen_ids:
                continue
            seen_ids.add(vid)
            if check_is_short(vid):
                continue
            meta = fetch_watch_metadata(vid)
            videos.append(
                build_item(vid, meta["raw_title"], meta["published"], meta["description"], is_short=False)
            )
            if len(videos) >= TARGET_VIDEOS:
                break

    # Step 3: Supplement Shorts from /shorts tab if RSS had fewer than 6
    if len(shorts) < TARGET_SHORTS:
        for vid in fetch_tab_video_ids(channel_id, "shorts"):
            if vid in seen_ids:
                continue
            seen_ids.add(vid)
            if not check_is_short(vid):
                continue
            meta = fetch_watch_metadata(vid)
            shorts.append(
                build_item(vid, meta["raw_title"], meta["published"], meta["description"], is_short=True)
            )
            if len(shorts) >= TARGET_SHORTS:
                break

    return {
        "channel": {
            "id": channel_id,
            "handle": "@153church",
            "name": CHANNEL_NAME,
            "url": f"https://www.youtube.com/channel/{channel_id}",
        },
        "updated_at": datetime.now(KST).isoformat(timespec="seconds"),
        "videos": videos[:TARGET_VIDEOS],
        "shorts": shorts[:TARGET_SHORTS],
    }


def content_changed(existing_path: Path, new_payload: dict[str, Any]) -> bool:
    """Return True if videos, shorts, or channel metadata differ from existing videos.json."""
    if not existing_path.exists():
        return True
    try:
        old_payload = json.loads(existing_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return True

    return (
        old_payload.get("channel") != new_payload.get("channel")
        or old_payload.get("videos") != new_payload.get("videos")
        or old_payload.get("shorts") != new_payload.get("shorts")
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch latest YouTube videos and shorts into videos.json")
    parser.add_argument("--output", default="videos.json", help="Output JSON file path (default: videos.json)")
    parser.add_argument("--resolve-channel", action="store_true", help="Resolve channel ID from handle before fetching")
    args = parser.parse_args()

    out_path = Path(args.output)
    if not out_path.is_absolute():
        out_path = Path(__file__).resolve().parent / out_path

    channel_id = resolve_channel_id() if args.resolve_channel else CHANNEL_ID
    payload = collect_youtube_data(channel_id)

    if len(payload["videos"]) < TARGET_VIDEOS or len(payload["shorts"]) < TARGET_SHORTS:
        print(
            f"[WARN] Collected {len(payload['videos'])} videos and {len(payload['shorts'])} shorts.",
            file=sys.stderr,
        )

    if content_changed(out_path, payload):
        out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(
            f"[UPDATED] {out_path.name}: {len(payload['videos'])} videos, "
            f"{len(payload['shorts'])} shorts (channel: {channel_id})"
        )
    else:
        print(
            f"[UNCHANGED] {out_path.name}: no changes in {len(payload['videos'])} videos "
            f"and {len(payload['shorts'])} shorts."
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
