// Zoneline's business rules: the listings, filters, time-zone conversion and the
// calendar file. Nothing here reads or changes the page, so the page (js/app.js) and the
// action bridge (bridge/bridge-actions.js) share exactly the same rules.
import DATA from "../data/listings.json" with { type: "json" };

/**
 * The board's data and rules. Every method is static and returns plain JSON data.
 */
export class Board {
  /**
   * The listings, as published in data/listings.json.
   */
  static LISTINGS = DATA.listings;

  /**
   * When the listings were last checked against their sources, and the data note.
   */
  static CHECKED_ON = DATA.checkedOn;
  static NOTE = DATA.note;

  /**
   * A fixed clock for tests, as an ISO date-time string, or null for the real clock.
   */
  static fixedNow = null;

  /**
   * Longest window a filter may ask for, in days.
   */
  static MAX_WINDOW_DAYS = 366;

  /**
   * Return the current time, or the fixed test clock.
   *
   * :return: The current date and time.
   */
  static now() {
    return Board.fixedNow === null ? new Date() : new Date(Board.fixedNow);
  }

  /**
   * Every listing id, for action schemas.
   *
   * :return: The ids in board order.
   */
  static ids() {
    return Board.LISTINGS.map(listing => listing.id);
  }

  /**
   * Every tag used on the board, sorted, for filters and action schemas.
   *
   * :return: The tags.
   */
  static allTags() {
    const tags = new Set();
    for (const listing of Board.LISTINGS) {
      for (const tag of listing.tags) {
        tags.add(tag);
      }
    }
    return [...tags].sort();
  }

  /**
   * Find one listing by id.
   *
   * :param id: The listing id.
   * :return: The listing, or null.
   */
  static find(id) {
    return Board.LISTINGS.find(listing => listing.id === id) || null;
  }

  /**
   * Tell whether a string is an IANA time zone this browser knows, such as "Asia/Tokyo".
   *
   * :param zone: The zone name.
   * :return: True when Intl accepts it.
   */
  static isTimeZone(zone) {
    if (typeof zone !== "string" || !zone.trim()) {
      return false;
    }
    try {
      new Intl.DateTimeFormat("en-GB", {timeZone: zone.trim()});
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * The time zone of the browser this runs in: the visitor's own clock.
   *
   * :return: An IANA zone name, or "UTC" when the browser gives none.
   */
  static browserTimeZone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch (error) {
      return "UTC";
    }
  }

  /**
   * Describe an instant on the clock of one time zone.
   *
   * :param date: The instant.
   * :param zone: An IANA zone name.
   * :return: The date as YYYY-MM-DD, the weekday, the time as HH:MM, the zone's offset
   *   and one readable line.
   */
  static inZone(date, zone) {
    const parts = {};
    const format = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZoneName: "shortOffset",
    });
    for (const part of format.formatToParts(date)) {
      parts[part.type] = part.value;
    }
    const numeric = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
    return {
      date: numeric,
      weekday: parts.weekday,
      time: `${parts.hour}:${parts.minute}`,
      offset: parts.timeZoneName,
      text: `${parts.weekday}, ${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute} (${zone}, ${parts.timeZoneName})`,
    };
  }

  /**
   * How long is left until a deadline.
   *
   * :param deadline: The deadline.
   * :param now: The current time.
   * :return: Whether it has closed, the hours left and a readable phrase.
   */
  static timeLeft(deadline, now) {
    const minutes = Math.floor((deadline.getTime() - now.getTime()) / 60000);
    if (minutes <= 0) {
      return {closed: true, hoursLeft: 0, text: "Closed"};
    }
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    let text = `${minutes % 60} min`;
    if (days > 0) {
      text = `${days} day${days === 1 ? "" : "s"} ${hours} h`;
    } else if (hours > 0) {
      text = `${hours} h ${minutes % 60} min`;
    }
    return {closed: false, hoursLeft: Math.round(minutes / 6) / 10, text: text};
  }

  /**
   * Build a refusal: nothing changed, and the reason says what to fix.
   *
   * :param reason: What is wrong.
   * :param field: The argument it is about.
   * :return: The refusal.
   */
  static refuse(reason, field) {
    return {ok: false, reason: reason, field: field};
  }

  /**
   * Resolve the zone a call asks for, or the default one.
   *
   * :param zone: The zone the caller gave, or undefined.
   * :param fallback: The zone to use when none is given.
   * :return: {zone} or a refusal.
   */
  static resolveZone(zone, fallback) {
    if (zone === undefined || zone === null || zone === "") {
      return {zone: fallback};
    }
    if (!Board.isTimeZone(zone)) {
      return Board.refuse(`"${zone}" is not a time zone this browser knows. Use an IANA name such as Europe/London, America/New_York or Asia/Kolkata.`, "timezone");
    }
    return {zone: zone.trim()};
  }

  /**
   * One listing as the board shows it, with its deadline on one clock.
   *
   * :param listing: The listing.
   * :param zone: An IANA zone name.
   * :param now: The current time.
   * :return: The listing's public facts as plain data.
   */
  static describe(listing, zone, now) {
    const deadline = new Date(listing.deadlineUtc);
    return {
      id: listing.id,
      title: listing.title,
      organizer: listing.organizer,
      summary: listing.summary,
      prize: listing.prizeText,
      prizeUsdTotal: listing.prizeUsd,
      format: listing.format,
      tags: [...listing.tags],
      teamRule: listing.teamRule,
      deadlineUtc: listing.deadlineUtc,
      deadlineLocal: Board.inZone(deadline, zone).text,
      clockTimeStated: listing.timeStated,
      deadlineNote: listing.deadlineNote,
      timeLeft: Board.timeLeft(deadline, now).text,
      closed: Board.timeLeft(deadline, now).closed,
      officialPage: listing.url,
      checkedAgainst: listing.sourceUrl,
    };
  }

  /**
   * Find listings that match the filters, soonest deadline first.
   *
   * :param args: closes_within_days, skills, min_prize, include_closed and timezone, all optional.
   * :param fallbackZone: The zone to show deadlines in when args has none.
   * :return: The matching listings with the clock used, or a refusal.
   */
  static query(args, fallbackZone) {
    const options = args || {};
    const resolved = Board.resolveZone(options.timezone, fallbackZone);
    if (resolved.ok === false) {
      return resolved;
    }
    const window = options.closes_within_days;
    if (window !== undefined && (!Number.isInteger(window) || window < 0 || window > Board.MAX_WINDOW_DAYS)) {
      return Board.refuse(`closes_within_days must be a whole number from 0 to ${Board.MAX_WINDOW_DAYS}.`, "closes_within_days");
    }
    const minPrize = options.min_prize;
    if (minPrize !== undefined && (typeof minPrize !== "number" || minPrize < 0)) {
      return Board.refuse("min_prize must be a number of US dollars, 0 or more.", "min_prize");
    }
    const skills = options.skills || [];
    const known = Board.allTags();
    for (const skill of skills) {
      if (!known.includes(skill)) {
        return Board.refuse(`"${skill}" is not a tag on this board. Tags: ${known.join(", ")}.`, "skills");
      }
    }
    const now = Board.now();
    const zone = resolved.zone;
    const matches = [];
    for (const listing of Board.LISTINGS) {
      const deadline = new Date(listing.deadlineUtc);
      const left = Board.timeLeft(deadline, now);
      if (left.closed && !options.include_closed) {
        continue;
      }
      if (window !== undefined && (left.closed || deadline.getTime() - now.getTime() > window * 86400000)) {
        continue;
      }
      if (minPrize !== undefined && listing.prizeUsd < minPrize) {
        continue;
      }
      if (skills.length && !skills.some(skill => listing.tags.includes(skill))) {
        continue;
      }
      matches.push(listing);
    }
    matches.sort((a, b) => a.deadlineUtc.localeCompare(b.deadlineUtc));
    return {
      ok: true,
      now: Board.inZone(now, zone).text,
      today: Board.inZone(now, zone).date,
      timeZone: zone,
      filters: {
        closes_within_days: window === undefined ? null : window,
        skills: [...skills],
        min_prize: minPrize === undefined ? null : minPrize,
        include_closed: Boolean(options.include_closed),
      },
      count: matches.length,
      listings: matches.map(listing => Board.describe(listing, zone, now)),
      dataNote: `${Board.NOTE} Last checked ${Board.CHECKED_ON}.`,
    };
  }

  /**
   * Show one listing's deadline on another clock.
   *
   * :param args: id and an optional timezone.
   * :param fallbackZone: The zone to use when args has none.
   * :return: The deadline in UTC and in that zone, with the time left, or a refusal.
   */
  static convert(args, fallbackZone) {
    const listing = Board.find(args.id);
    if (!listing) {
      return Board.refuse(`No listing has the id "${args.id}".`, "id");
    }
    const resolved = Board.resolveZone(args.timezone, fallbackZone);
    if (resolved.ok === false) {
      return resolved;
    }
    const deadline = new Date(listing.deadlineUtc);
    const now = Board.now();
    return {
      ok: true,
      id: listing.id,
      title: listing.title,
      timeZone: resolved.zone,
      deadlineUtc: Board.inZone(deadline, "UTC").text,
      deadlineLocal: Board.inZone(deadline, resolved.zone).text,
      localDate: Board.inZone(deadline, resolved.zone).date,
      localTime: Board.inZone(deadline, resolved.zone).time,
      clockTimeStated: listing.timeStated,
      deadlineNote: listing.deadlineNote,
      timeLeft: Board.timeLeft(deadline, now).text,
      now: Board.inZone(now, resolved.zone).text,
    };
  }

  /**
   * Escape text for an iCalendar property value (RFC 5545, 3.3.11).
   *
   * :param text: Plain text.
   * :return: The escaped text.
   */
  static icsText(text) {
    return String(text).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }

  /**
   * Fold one content line at 75 octets, as RFC 5545 asks.
   *
   * :param line: One unfolded line.
   * :return: The folded line.
   */
  static icsFold(line) {
    const bytes = new TextEncoder().encode(line);
    if (bytes.length <= 75) {
      return line;
    }
    const pieces = [];
    let current = "";
    let size = 0;
    for (const char of line) {
      const length = new TextEncoder().encode(char).length;
      const limit = pieces.length === 0 ? 75 : 74;
      if (size + length > limit) {
        pieces.push(current);
        current = "";
        size = 0;
      }
      current += char;
      size += length;
    }
    pieces.push(current);
    return pieces.join("\r\n ");
  }

  /**
   * Format an instant as an iCalendar UTC date-time, such as 20261219T075900Z.
   *
   * :param date: The instant.
   * :return: The formatted value.
   */
  static icsDate(date) {
    return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  }

  /**
   * Build a calendar file with one event per listing: the hour before each deadline,
   * ending at the deadline, with a reminder some days before.
   *
   * :param ids: The listing ids, already checked.
   * :param reminderDays: Days before the deadline for the reminder.
   * :return: The calendar text, with CRLF line ends.
   */
  static buildIcs(ids, reminderDays) {
    const stamp = Board.icsDate(Board.now());
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Zoneline//Deadline calendar//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:Zoneline shortlist",
    ];
    for (const id of ids) {
      const listing = Board.find(id);
      const end = new Date(listing.deadlineUtc);
      const start = new Date(end.getTime() - 3600000);
      const description = `${listing.prizeText}. ${listing.deadlineNote} Official page: ${listing.url} . Always confirm the deadline on the official page.`;
      lines.push(
        "BEGIN:VEVENT",
        `UID:${listing.id}-${Board.icsDate(end)}@zoneline`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${Board.icsDate(start)}`,
        `DTEND:${Board.icsDate(end)}`,
        `SUMMARY:${Board.icsText(`Deadline: ${listing.title}`)}`,
        `DESCRIPTION:${Board.icsText(description)}`,
        `URL:${listing.url}`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${Board.icsText(`${listing.title} closes in ${reminderDays} day${reminderDays === 1 ? "" : "s"}`)}`,
        `TRIGGER;RELATED=END:-P${reminderDays}D`,
        "END:VALARM",
        "END:VEVENT",
      );
    }
    lines.push("END:VCALENDAR");
    return lines.map(Board.icsFold).join("\r\n") + "\r\n";
  }
}
