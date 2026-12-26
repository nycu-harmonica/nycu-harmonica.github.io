#!/usr/bin/env python3
"""sync_club_feeds.py 的離線自測。"""

from datetime import date, datetime

import sync_club_feeds as feeds

TODAY = date(2026, 12, 23)


def calendar(*events: str) -> str:
    body = "".join(f"BEGIN:VEVENT\r\nUID:{index}\r\n{event}\r\nEND:VEVENT\r\n" for index, event in enumerate(events))
    return f"BEGIN:VCALENDAR\r\n{body}END:VCALENDAR\r\n"


def test_all_day_range_drops_past_and_cancelled() -> None:
    result = feeds.upcoming(calendar(
        "DTSTART;VALUE=DATE:20270104\r\nDTEND;VALUE=DATE:20270108\r\nSUMMARY:寒訓",
        "DTSTART;VALUE=DATE:20261201\r\nDTEND;VALUE=DATE:20261202\r\nSUMMARY:已經過去",
        "DTSTART;VALUE=DATE:20270105\r\nDTEND;VALUE=DATE:20270106\r\nSUMMARY:取消\r\nSTATUS:CANCELLED",
    ), TODAY)
    assert result["complete"]
    assert result["events"] == [{"title": "寒訓", "start": "2027-01-04", "end": "2027-01-07", "all_day": True, "location": ""}]


def test_held_events_cover_this_academic_year_only() -> None:
    result = feeds.upcoming(calendar(
        "DTSTART;VALUE=DATE:20260731\r\nSUMMARY:上學年",
        "DTSTART;VALUE=DATE:20260901\r\nSUMMARY:團練",
        "DTSTART;VALUE=DATE:20260903\r\nSUMMARY:團練",
        "DTSTART;VALUE=DATE:20261204\r\nSUMMARY:成發",
        "DTSTART;VALUE=DATE:20261203\r\nSUMMARY:幹部會議",
    ), TODAY)
    assert result["events"] == []
    assert [(row["title"], [day[0] for day in row["days"]]) for row in result["held"]] == [("成發", ["2026-12-04"]), ("團練", ["2026-09-01", "2026-09-03"])], result["held"]


def test_titles_are_split_for_visitors() -> None:
    assert feeds.for_visitors("[揪聽]《新境》音樂會", "演藝廳") == {"title": "《新境》音樂會", "location": "演藝廳", "note": "揪團聆聽"}
    assert feeds.for_visitors("115學年度決賽預定期間（待公告）", "待公告") == {
        "title": "115 學年度決賽預定期間", "location": "", "note": "時間地點待公告", "tentative": True, "undated": True}
    assert feeds.for_visitors("確認115學年度決賽賽程公告", "網站")["reminder"]
    assert feeds.for_visitors("國際會議中心聯合演出", "").get("reminder") is None
    assert feeds.for_visitors("成發會議", "")["reminder"]
    assert feeds.for_visitors("音樂會", "Hsinchu County Performance Hall, No. 146")["location"] == "新竹縣政府文化局演藝廳"
    assert feeds.for_visitors("快閃", "待確認") == {"title": "快閃", "location": "", "note": "地點待確認"}
    assert "reminder" not in feeds.for_visitors("清大口琴社 & 竹韻口琴社 全國賽寒訓", "")


def test_utc_time_folding_and_escapes() -> None:
    row = feeds.upcoming(calendar(
        "DTSTART:20270113T113000Z\r\nDTEND:20270113T140000Z\r\nSUMMARY:音樂\r\n 會\r\nLOCATION:演藝廳\\, 1號\\n臺北",
    ), TODAY)["events"][0]
    assert row["title"] == "音樂會"
    assert row["location"] == "演藝廳, 1號 臺北"
    assert (row["start"], row["end"]) == ("2027-01-13T19:30:00+08:00", "2027-01-13T22:00:00+08:00")


def test_weekly_rule_with_exception_and_moved_day() -> None:
    zone = ";TZID=Asia/Taipei:"
    weekly = f"DTSTART{zone}20261222T190000\r\nDTEND{zone}20261222T210000\r\nRRULE:FREQ=WEEKLY;UNTIL=20270119T155959Z;BYDAY=TU\r\nEXDATE{zone}20270105T190000\r\nSUMMARY:社課"
    ics = calendar(weekly).replace("END:VCALENDAR", (
        f"BEGIN:VEVENT\r\nUID:0\r\nRECURRENCE-ID{zone}20270112T190000\r\nDTSTART{zone}20270113T190000\r\nDTEND{zone}20270113T210000\r\nSUMMARY:社課\r\nEND:VEVENT\r\nEND:VCALENDAR"))
    starts = [row["start"][:10] for row in feeds.upcoming(ics, TODAY)["events"]]
    assert starts == ["2026-12-29", "2027-01-13", "2027-01-19"], starts


def test_weekly_rule_expands_in_its_own_time_zone() -> None:
    zone = ";TZID=America/Los_Angeles:"
    # 洛杉磯週二 18:00 是臺灣週三 10:00；UNTIL 剛好在第二次開始前。
    rows = feeds.upcoming(calendar(
        f"DTSTART{zone}20261229T180000\r\nDTEND{zone}20261229T190000\r\nRRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20270106T015959Z\r\nSUMMARY:線上講座",
    ), TODAY)["events"]
    assert [row["start"] for row in rows] == ["2026-12-30T10:00:00+08:00"], rows


def test_repeats_keep_the_first_length_across_daylight_saving() -> None:
    zone = ";TZID=America/Los_Angeles:"
    # 2027-03-14 02:00 撥快一小時，01:30–03:30 實際只有一小時。
    rows = feeds.upcoming(calendar(
        f"DTSTART{zone}20270314T013000\r\nDTEND{zone}20270314T033000\r\nRRULE:FREQ=WEEKLY;COUNT=2\r\nSUMMARY:線上練習",
    ), TODAY)["events"]
    assert [(row["start"][5:16], row["end"][11:16]) for row in rows] == [("03-14T17:30", "18:30"), ("03-21T16:30", "17:30")], rows


def test_calendar_markers_inside_text_are_not_structure() -> None:
    rows = feeds.upcoming(calendar("DTSTART;VALUE=DATE:20270104\r\nSUMMARY:寒訓\r\nDESCRIPTION:BEGIN:VEVENT\r\nBEGIN:VALARM\r\nSUMMARY:提醒\r\nEND:VALARM"), TODAY)["events"]
    assert [row["title"] for row in rows] == ["寒訓"], rows


def test_truncated_download_is_rejected() -> None:
    whole = calendar("DTSTART;VALUE=DATE:20270104\r\nSUMMARY:寒訓")
    for broken in (whole[: len(whole) // 2], whole.replace("END:VEVENT\r\n", ""), "<html>", "", "BEGIN:VCALENDAR\r\nX-WR-CALNAME:END:VCALENDAR", "BEGIN:VCALENDAR\r\nX-WR-CALNAME:END:VCALENDAR\r\n"):
        try:
            feeds.upcoming(broken, TODAY)
        except ValueError:
            continue
        raise AssertionError(broken)


def test_unsupported_rule_is_reported() -> None:
    result = feeds.upcoming(calendar("DTSTART;VALUE=DATE:20270101\r\nRRULE:FREQ=MONTHLY\r\nSUMMARY:月會"), TODAY)
    assert result == {"complete": False, "events": [], "held": []}


def test_titles_use_the_site_punctuation() -> None:
    assert feeds.for_visitors("清大口琴社&交大竹韻口琴社聯合交換禮物🎁", "")["title"] == "清大口琴社 & 交大竹韻口琴社聯合交換禮物"
    assert feeds.for_visitors("聯合社課/成發討論", "")["title"] == "聯合社課／成發討論"
    for raw, shown in (("R&B之夜", "R&B 之夜"), ("迎新Q&A", "迎新 Q&A"), ("⭐社慶‼️", "社慶"), ("👨‍👩‍👧家庭日", "家庭日"), ("🎵", "🎵"), ("B♭大調合奏", "B♭大調合奏")):
        assert feeds.for_visitors(raw, "")["title"] == shown, feeds.for_visitors(raw, "")


def test_notes_and_open_events() -> None:
    assert feeds.for_visitors("[揪聽]星夜音樂會（待公告）", "") == {"title": "星夜音樂會", "location": "", "tentative": True, "undated": True, "note": "揪團聆聽・時間待公告"}
    assert feeds.for_visitors("成果發表（地點待公告）", "") == {"title": "成果發表", "location": "", "note": "地點待公告"}
    for title in ("成果發表（場地待公告）", "音樂會（曲目待公告）", "迎新茶會（詳情待公告）"):
        row = feeds.for_visitors(title, "")
        assert "tentative" not in row and row["note"].endswith("待公告") and "時間" not in row["note"], row
    for title in ("決賽預定期間 待公告", "成果發表－時間待公告", "成果發表（時間待公告，地點清大）", "決賽（待公告）"):
        assert feeds.for_visitors(title, "").get("tentative"), title


def test_only_real_events_escape_the_reminder_words() -> None:
    for title in ("竹韻x清大口琴社聯合社課/成發討論", "成果發表會彩排開放", "迎新｜幹部與新生相見歡", "國際會議中心聯合演出"):
        assert not feeds.is_reminder(title), title
    for title in ("期末音樂會彩排", "成果發表音樂會綵排", "音樂會籌備會議", "社課幹部會議", "相見歡籌備會議", "星夜音樂會場勘",
                  "音樂會音控預備期", "社課場地討論", "社課音響課", "確認社課場地", "音樂會報名截止"):
        assert feeds.is_reminder(title), title


def test_tentative_placeholder_is_never_listed_as_held() -> None:
    ics = calendar("DTSTART;VALUE=DATE:20270301\r\nSUMMARY:決賽預定期間（待公告）\r\nLOCATION:待公告")
    assert feeds.upcoming(ics, date(2027, 2, 1))["events"][0]["note"] == "時間地點待公告"
    # 日期未定：到月底前都還列著，之後消失，也不算辦過。
    assert len(feeds.upcoming(ics, date(2027, 3, 31))["events"]) == 1
    assert feeds.upcoming(ics, date(2027, 4, 1)) == {"complete": True, "events": [], "held": []}
    span = calendar("DTSTART;VALUE=DATE:20270224\r\nDTEND;VALUE=DATE:20270316\r\nSUMMARY:決賽預定期間（待公告）")
    assert len(feeds.upcoming(span, date(2027, 3, 10))["events"]) == 1 and not feeds.upcoming(span, date(2027, 4, 1))["events"]
    assert "undated" not in feeds.for_visitors("成果發表（時間待公告）", "")
    assert feeds.for_visitors("成果發表（日期、時間待公告）", "")["undated"]


def test_term_end_is_recorded_even_when_discord_is_down() -> None:
    saved = []
    keep = feeds.fetch, feeds.save, feeds.class_hours_current
    def down(_url): raise OSError("down")
    feeds.fetch, feeds.save, feeds.class_hours_current = down, lambda name, value: saved.append((name, value)), lambda *_: False
    try:
        feeds.discord_snapshot()
    except OSError:
        pass
    finally:
        feeds.fetch, feeds.save, feeds.class_hours_current = keep
    assert saved[0][0] == "discord.json" and saved[0][1]["class_hours_current"] is False
    # 社團可以把說明清空，所以只要求保留原本的內容。
    assert saved[0][1]["description"] == feeds.json.loads((feeds.OUT / "discord.json").read_text(encoding="utf-8"))["description"]


def test_class_hours_expire_with_the_term() -> None:
    source = "text: 每週二\nuntil: 2027-01-31T23:59:59+08:00\n"
    assert feeds.class_hours_current(source, datetime(2026, 12, 23, tzinfo=feeds.TAIPEI))
    assert not feeds.class_hours_current(source, datetime(2027, 2, 1, tzinfo=feeds.TAIPEI))
    assert not feeds.class_hours_current("text: 每週二\n", datetime(2026, 12, 23, tzinfo=feeds.TAIPEI))


def test_discord_description_must_come_from_the_club() -> None:
    assert feeds.guild_description({"guild": {"name": feeds.GUILD_NAME, "description": " 定期社課：週二 \n"}}) == {"description": "定期社課：週二"}
    for guild in ({"name": "別的伺服器"}, {"name": feeds.GUILD_NAME, "description": "<b>x</b>"}):
        try:
            feeds.guild_description({"guild": guild})
        except ValueError:
            continue
        raise AssertionError(guild)


if __name__ == "__main__":
    tests = [value for name, value in list(globals().items()) if name.startswith("test_")]
    for test in tests:
        test()
    print(f"{len(tests)}/{len(tests)} passed")
