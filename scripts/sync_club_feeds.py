#!/usr/bin/env python3
"""把社團公開的 Google 日曆與 Discord 伺服器說明整理成網站可直接顯示的快照。

輸出（內容沒變就不改檔，避免無意義的 commit）：
  data/generated/calendar_events.json  未來與進行中的活動：名稱、起訖、地點
  data/generated/discord.json          伺服器說明原文（社團在 Discord 後台維護）

只讀公開來源，不需要金鑰；不保存活動說明、與會者或連結。
"""

from __future__ import annotations

import json
import re
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "generated"
CALENDAR_URL = "https://calendar.google.com/calendar/ical/bmhc1968%40gmail.com/public/basic.ics"
INVITE_URL = "https://discord.com/api/v10/invites/uEQDCbnY8P?with_counts=false"
GUILD_NAME = "陽明交大竹韻口琴社"
TAIPEI = ZoneInfo("Asia/Taipei")
HORIZON = timedelta(days=400)
MAX_BYTES = 2_000_000
WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]


def unescape(value: str) -> str:
    text = re.sub(r"\\([,;\\nN])", lambda m: " " if m[1] in "nN" else m[1], value)
    return re.sub(r"\s+", " ", text).strip()


def parse_events(ics: str) -> list[dict[str, tuple[str, str]]]:
    """每個 VEVENT 轉成 {欄位: (參數, 值)}；EXDATE 可重複，以逗號合併。"""
    # 下載中斷時也可能有開頭，所以逐行核對每一層都有收尾；只認整行，活動文字裡出現相同字樣不算。
    lines = re.split(r"\r?\n", re.sub(r"\r?\n[ \t]", "", ics).rstrip("\r\n"))
    if lines[0] != "BEGIN:VCALENDAR" or lines[-1] != "END:VCALENDAR":
        raise ValueError("iCalendar 內容不完整")
    events, current, opened = [], {}, []
    for line in lines:
        if line.startswith("BEGIN:"):
            opened.append(line[6:])
            if opened[-1] == "VEVENT":
                current = {}
        elif line.startswith("END:"):
            if not opened or opened.pop() != line[4:]:
                raise ValueError("iCalendar 內容不完整")
            if line == "END:VEVENT":
                events.append(current)
        elif opened and opened[-1] == "VEVENT" and ":" in line:
            head, value = line.split(":", 1)
            name, _, params = head.partition(";")
            if name == "EXDATE" and name in current:
                value = current[name][1] + "," + value
            current[name] = (params, value)
    if opened:
        raise ValueError("iCalendar 內容不完整")
    return events


def moment(params: str, value: str) -> date | datetime:
    """整天活動回傳 date，其他回傳帶原始時區的 datetime；重複活動要在原時區展開。"""
    if "VALUE=DATE" in params and "DATE-TIME" not in params:
        return datetime.strptime(value, "%Y%m%d").date()
    if value.endswith("Z"):
        return datetime.strptime(value, "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)
    zone = re.search(r"TZID=([^;:]+)", params)
    local = datetime.strptime(value, "%Y%m%dT%H%M%S")
    return local.replace(tzinfo=ZoneInfo(zone[1]) if zone else TAIPEI)


# 幹部自己看的待辦與籌備事項：訪客不能參加，不列在首頁清單（完整行事曆仍看得到）。
REMINDER = re.compile(r"^確認|截止|會議(?!中心|廳|室)|討論|開戶|郵局|幹部|幹訓|場勘|[彩綵]排|預備期|音響課")
# 少數標題同時是訪客能參加的活動：只解除對應的那個字，其他待辦字眼照樣算數。
OPEN_TO_VISITORS = [
    (re.compile(r"社課\s*[/／、與和＋+]"), "討論"),  # 聯合社課/成發討論
    (re.compile(r"[彩綵]排開放|開放[彩綵]排"), "排"),
    (re.compile(r"相見歡$"), "幹部"),
]


def is_reminder(title: str) -> bool:
    words = REMINDER.findall(title)
    for opened, word in OPEN_TO_VISITORS:
        if opened.search(title):
            words = [found for found in words if not found.endswith(word)]
    return bool(words)


# 「待公告」說的是什麼還沒定。只有明講是地點、曲目這類，才當作時間已經確定。
TIME_WORDS = re.compile(r"時間|日期|時段|期間")
PLACE_WORDS = re.compile(r"地點|場地|場館")
OTHER_WORDS = re.compile(r"(地點|場地|場館|曲目|名單|詳情|內容|票價|講者|報名方式)$")


# Google 地圖帶入的英文場館名改用中文；地址相同才列入（縣政九路 146 號＝新竹縣政府文化局）。
VENUES = {"Hsinchu County Performance Hall": "新竹縣政府文化局演藝廳"}


def for_visitors(title: str, location: str) -> dict:
    """把行事曆標題裡的標記拆成欄位；只搬動原本就有的字，不增加內容。"""
    venue = location.split(", ")[0]
    location = VENUES.get(venue, location)
    row = {"title": title, "location": location}
    if is_reminder(title):
        row["reminder"] = True
    notes = []
    tag = re.match(r"^\[揪聽\]\s*", title)
    if tag:
        row["title"] = title[tag.end():]
        notes.append("揪團聆聽")
    unknown_place = location in ("待公告", "待確認")
    if unknown_place:
        row["location"] = ""
    pending = re.search(r"([^（）()｜|－—\-\s，,]*)待公告", title)
    subject = pending[1] if pending else ""
    other = OTHER_WORDS.search(subject)
    time_open = bool(pending) and (bool(TIME_WORDS.search(subject)) or not other)
    place_open = unknown_place or bool(PLACE_WORDS.search(subject))
    if pending:
        # 括號或句尾只有這句話時從標題拿掉，改用標籤顯示；還帶著其他資訊就保留原文。
        row["title"] = re.sub(r"\s*[（(][^（）()，,]*待公告[）)]|\s*[－—\-｜|]?\s*(?:時間|日期|地點|場地|場館)*待公告$", "", row["title"])
    if time_open:
        row["tentative"] = True
        # 只說「時間」待公告時日期是確定的；其他寫法連日期都只是佔位。
        if not re.search(r"時間|時段", subject) or re.search(r"日期|期間", subject):
            row["undated"] = True
    if time_open or place_open:
        state = "待確認" if location == "待確認" and not time_open else "待公告"
        notes.append(("時間" if time_open else "") + ("地點" if place_open else "") + state)
    elif pending:
        notes.append(other[1] + "待公告")
    if notes:
        row["note"] = "・".join(notes)
    # 標點和網站其他文字一致：& 兩側留空格、斜線用全形、不帶表情符號。
    # 「R&B」「Q&A」這種兩側都是單一英文字母的縮寫不拆開。
    row["title"] = re.sub(r"(?<![A-Za-z])([A-Za-z])&([A-Za-z])(?![A-Za-z])|\s*&\s*", lambda m: m[0] if m[1] else " & ", row["title"])
    row["title"] = re.sub(r"(?<=[\u4e00-\u9fff])/(?=[\u4e00-\u9fff])", "／", row["title"])
    # 升降還原記號（♭♮♯）是調名的一部分，保留。
    plain = re.sub(r"\s*[\U0001F000-\U0001FAFF\u2600-\u266C\u2670-\u27BF\u2300-\u23FF\u2B00-\u2BFF\u203C\u2049\uFE0F\u200D\u20E3]+", "", row["title"]).strip()
    row["title"] = plain or row["title"]
    # 中文和英數之間留空格，和網站其他文字一致。
    row["title"] = re.sub(r"(?<=[\u4e00-\u9fff])(?=[A-Za-z0-9])|(?<=[A-Za-z0-9])(?=[\u4e00-\u9fff])", " ", row["title"])
    return row


def finish_of(begin: date | datetime, start: date | datetime, end: date | datetime) -> date | datetime:
    """每一次都和第一次一樣長；時間用 UTC 相減，跨夏令時間才不會多或少一小時。"""
    if not isinstance(begin, datetime):
        return begin + (end - start)
    return begin.astimezone(timezone.utc) + (end.astimezone(timezone.utc) - start.astimezone(timezone.utc))


def day_of(value: date | datetime) -> date:
    return value.astimezone(TAIPEI).date() if isinstance(value, datetime) else value


def weekly_starts(event: dict, start: date | datetime, last_day: date) -> list | None:
    """展開每週重複的活動；其他重複規則回傳 None，由呼叫端標記為不完整。"""
    rule = dict(part.split("=", 1) for part in event["RRULE"][1].split(";"))
    days = rule.get("BYDAY", WEEKDAYS[start.weekday()]).split(",")
    if rule.get("FREQ") != "WEEKLY" or not set(days) <= set(WEEKDAYS):
        return None
    limit = None
    if "UNTIL" in rule:
        limit = moment("VALUE=DATE" if len(rule["UNTIL"]) == 8 else "", rule["UNTIL"])

    def expired(candidate) -> bool:
        if day_of(candidate) > last_day:
            return True
        if limit is None:
            return False
        exact = isinstance(limit, datetime) and isinstance(candidate, datetime)
        return candidate > limit if exact else day_of(candidate) > day_of(limit)

    params, raw = event.get("EXDATE", ("", ""))
    skipped = {day_of(moment(params, value)) for value in raw.split(",") if value}
    remaining = int(rule.get("COUNT", 10_000))
    week = start - timedelta(days=start.weekday())
    starts = []
    while not expired(week) and remaining > 0:
        for name in sorted(days, key=WEEKDAYS.index):
            candidate = week + timedelta(days=WEEKDAYS.index(name))
            if candidate < start or expired(candidate) or remaining <= 0:
                continue
            remaining -= 1
            if day_of(candidate) not in skipped:
                starts.append(candidate)
        week += timedelta(weeks=int(rule.get("INTERVAL", 1)))
    return starts


def held_this_year(rows: list[dict]) -> list[dict]:
    """這學年已經辦過的活動，新的在前；同月同名的活動併成一筆，列出每一天。"""
    held: dict[tuple, dict] = {}
    for row in sorted(rows, key=lambda row: row["start"], reverse=True):
        # 時間未定的佔位活動過了日期也不代表辦過。
        if row.get("reminder") or row.get("tentative"):
            continue
        key = (row["start"][:7], row["title"], row["location"])
        entry = held.setdefault(key, {"month": key[0], "title": key[1], "location": key[2], "days": []})
        # 剛好在午夜結束的活動，最後一天是前一天。
        end = datetime.fromisoformat(row["end"])
        if row["end"] > row["start"] and "T00:00" in row["end"]:
            end -= timedelta(minutes=1)
        entry["days"].insert(0, [row["start"][:10], end.date().isoformat()])
    return list(held.values())


def upcoming(ics: str, today: date) -> dict:
    events = parse_events(ics)
    moved = {(e["UID"][1], day_of(moment(*e["RECURRENCE-ID"]))) for e in events if "RECURRENCE-ID" in e}
    rows, past, complete = [], [], True
    # 學年從 8 月開始。
    year_start = date(today.year if today.month >= 8 else today.year - 1, 8, 1)
    for event in events:
        title = unescape(event.get("SUMMARY", ("", ""))[1])
        if not title or "DTSTART" not in event or event.get("STATUS", ("", ""))[1] == "CANCELLED":
            continue
        start = moment(*event["DTSTART"])
        end = moment(*event["DTEND"]) if "DTEND" in event else start
        starts = [start]
        if "RRULE" in event:
            starts = weekly_starts(event, start, today + HORIZON)
            if starts is None:
                complete = False
                continue
            starts = [s for s in starts if (event["UID"][1], day_of(s)) not in moved]
        for begin in starts:
            finish = finish_of(begin, start, end)
            all_day = not isinstance(begin, datetime)
            # iCalendar 的整天活動結束日不含當天。
            last = max(begin, finish - timedelta(days=1)) if all_day else finish
            row = for_visitors(title, unescape(event.get("LOCATION", ("", ""))[1]))
            # 日期未定的活動留到那個月結束，不在佔位日隔天就消失。
            shown_until = day_of(last)
            if row.get("undated"):
                shown_until = (day_of(last).replace(day=1) + timedelta(days=32)).replace(day=1) - timedelta(days=1)
            if shown_until < year_start or day_of(begin) > today + HORIZON:
                continue
            if not all_day:
                begin, last = begin.astimezone(TAIPEI), last.astimezone(TAIPEI)
            (past if shown_until < today else rows).append({
                **row,
                "start": begin.isoformat(),
                "end": last.isoformat(),
                "all_day": all_day,
            })
    rows.sort(key=lambda row: (row["start"], row["title"]))
    return {"complete": complete, "events": rows, "held": held_this_year(past)}


def class_hours_current(source: str, now: datetime) -> bool:
    """data/class_schedule.yaml 的時段是否還在學期內；過期那天快照會改變，網站因此重建並撤下時段。"""
    until = re.search(r"^until:\s*(\S+)", source, re.M)
    return bool(until) and now < datetime.fromisoformat(until[1])


def guild_description(invite: dict) -> dict:
    guild = invite.get("guild") or {}
    if guild.get("name") != GUILD_NAME:
        raise ValueError("Discord 邀請不屬於竹韻的伺服器")
    text = re.sub(r"\s+", " ", str(guild.get("description") or "")).strip()
    if len(text) > 300 or re.search(r"[<>]", text):
        raise ValueError("Discord 說明內容不合理")
    return {"description": text}


def fetch(url: str) -> bytes:
    with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=20) as response:
        body = response.read(MAX_BYTES + 1)
    if len(body) > MAX_BYTES:
        raise ValueError(f"回應過大：{url}")
    return body


def discord_snapshot() -> dict:
    current = class_hours_current((ROOT / "data/class_schedule.yaml").read_text(encoding="utf-8"), datetime.now(TAIPEI))
    try:
        return {**guild_description(json.loads(fetch(INVITE_URL))), "class_hours_current": current}
    except Exception:
        # Discord 讀不到時保留說明，但學期是否結束和 Discord 無關，照樣更新。
        path = OUT / "discord.json"
        if path.exists():
            save("discord.json", {**json.loads(path.read_text(encoding="utf-8")), "class_hours_current": current})
        raise


def save(name: str, value: dict) -> None:
    path = OUT / name
    text = json.dumps(value, ensure_ascii=False, indent=2) + "\n"
    if path.exists() and path.read_text(encoding="utf-8") == text:
        print(f"{name}：沒有變更")
        return
    path.write_text(text, encoding="utf-8")
    print(f"{name}：已更新")


def main() -> int:
    failed = False
    jobs = {
        "calendar_events.json": lambda: upcoming(fetch(CALENDAR_URL).decode("utf-8"), datetime.now(TAIPEI).date()),
        "discord.json": discord_snapshot,
    }
    for name, job in jobs.items():
        # 一個來源失敗時保留它上次的快照，另一個照常更新。
        try:
            save(name, job())
        except Exception as error:  # noqa: BLE001 - 網路與格式錯誤都保留舊檔
            failed = True
            print(f"{name}：保留上次的快照（{error}）", file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
