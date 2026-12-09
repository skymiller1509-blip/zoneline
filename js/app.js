// Zoneline's page: the board, its filters, the visitor's clock, the shortlist and the
// calendar export. The page's own controls and the assistant (site-actions.js) call the
// same methods on App.page, so both follow one set of rules (js/board-core.js).
import { Board } from "./board-core.js";

/**
 * Saves small values in the browser's localStorage, or in memory where there is none
 * (private windows that block storage, and Node tests).
 */
class Store {
  static memory = new Map();

  /**
   * Read a saved value.
   *
   * :param key: The key.
   * :param fallback: The value to return when nothing is saved.
   * :return: The saved value, or fallback.
   */
  static get(key, fallback) {
    try {
      if (typeof localStorage !== "undefined") {
        const text = localStorage.getItem(key);
        return text === null ? fallback : JSON.parse(text);
      }
    } catch (error) {
      // Fall back to memory below.
    }
    return Store.memory.has(key) ? Store.memory.get(key) : fallback;
  }

  /**
   * Save a value.
   *
   * :param key: The key.
   * :param value: Plain JSON data.
   */
  static set(key, value) {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(key, JSON.stringify(value));
        return;
      }
    } catch (error) {
      // Fall back to memory below.
    }
    Store.memory.set(key, value);
  }
}

/**
 * Runs the Zoneline page. One instance, App.page, exists per page.
 *
 * Operations check their whole input first, refuse by returning {ok: false, reason,
 * field} and change nothing then. Focus moves stay in the page's own handlers.
 */
export class App {
  /**
   * Zones offered in the clock picker, besides the visitor's own.
   */
  static ZONES = [
    "UTC",
    "America/Los_Angeles",
    "America/New_York",
    "America/Sao_Paulo",
    "Europe/London",
    "Europe/Berlin",
    "Africa/Lagos",
    "Africa/Nairobi",
    "Asia/Dubai",
    "Asia/Kolkata",
    "Asia/Singapore",
    "Asia/Tokyo",
    "Australia/Sydney",
  ];

  /**
   * The partner site the assistant may ask, as the page shows it in "Works with".
   */
  static PARTNER = {
    name: "Spare Hours",
    link: "https://spare-hours-agent.pages.dev/",
    offers: "Typical hours by kind of entry, and the latest day to start at a given number of hours a week.",
  };

  static SHORTLIST_KEY = "zoneline.shortlist";
  static ZONE_KEY = "zoneline.zone";
  static FILE_NAME = "zoneline-shortlist.ics";

  /**
   * The page object that the page, site-actions.js and site.js share. Set once below.
   */
  static page = null;

  /**
   * Find the page's elements and load the saved shortlist and clock.
   */
  constructor() {
    this.zoneSelect = document.getElementById("zone-select");
    this.zoneLabel = document.getElementById("zone-label");
    this.nowLine = document.getElementById("now-line");
    this.windowField = document.getElementById("filter-window");
    this.prizeField = document.getElementById("filter-prize");
    this.tagBox = document.getElementById("filter-tags");
    this.resetButton = document.getElementById("filter-reset");
    this.count = document.getElementById("board-count");
    this.list = document.getElementById("board-list");
    this.shortList = document.getElementById("shortlist-list");
    this.shortEmpty = document.getElementById("shortlist-empty");
    this.exportButton = document.getElementById("export-ics");
    this.reminderField = document.getElementById("reminder-days");
    this.shortStatus = document.getElementById("shortlist-status");
    this.dataNote = document.getElementById("data-note");
    this.partnerLink = document.getElementById("partner-link");
    this.tagBoxes = new Map();
    const savedZone = Store.get(App.ZONE_KEY, null);
    this.zone = Board.isTimeZone(savedZone) ? savedZone : Board.browserTimeZone();
    this.shortlist = Store.get(App.SHORTLIST_KEY, []).filter(id => Board.find(id));
  }

  /**
   * Build the filters and the clock picker, connect the page's controls and draw the board.
   */
  start() {
    for (const tag of Board.allTags()) {
      const label = document.createElement("label");
      label.className = "chip";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = tag;
      box.addEventListener("change", this.renderBoard.bind(this));
      label.append(box, ` ${tag}`);
      this.tagBox.append(label);
      this.tagBoxes.set(tag, box);
    }
    const zones = [...new Set([Board.browserTimeZone(), this.zone, ...App.ZONES])];
    for (const zone of zones) {
      const option = document.createElement("option");
      option.value = zone;
      option.textContent = zone === Board.browserTimeZone() ? `${zone} (this device)` : zone;
      this.zoneSelect.append(option);
    }
    this.zoneSelect.value = this.zone;
    this.zoneSelect.addEventListener("change", this.onZoneChange.bind(this));
    this.windowField.addEventListener("change", this.renderBoard.bind(this));
    this.prizeField.addEventListener("input", this.renderBoard.bind(this));
    this.resetButton.addEventListener("click", this.onReset.bind(this));
    this.exportButton.addEventListener("click", this.onExport.bind(this));
    this.dataNote.textContent = `${Board.NOTE} Last checked ${Board.CHECKED_ON}.`;
    this.partnerLink.href = App.PARTNER.link;
    this.partnerLink.textContent = App.PARTNER.name;
    this.render();
  }

  /**
   * The ids of the listings, for action schemas.
   *
   * :return: The ids.
   */
  catalogIds() {
    return Board.ids();
  }

  /**
   * Read the board through the same filters the page uses. Changes nothing.
   *
   * :param args: closes_within_days, skills, min_prize, include_closed and timezone.
   * :return: The listings, the clock used, and the visitor's shortlist, or a refusal.
   */
  getListings(args) {
    const result = Board.query(args, this.zone);
    if (result.ok === false) {
      return result;
    }
    return {
      ...result,
      pageTimeZone: this.zone,
      shortlist: this.shortlistState(),
      partner: {...App.PARTNER},
    };
  }

  /**
   * Show one deadline on another clock. Changes nothing.
   *
   * :param args: id and an optional timezone.
   * :return: The conversion, or a refusal.
   */
  convertDeadline(args) {
    return Board.convert(args, this.zone);
  }

  /**
   * The shortlist as plain data, soonest first.
   *
   * :return: Each saved listing's id, title and deadline on the page's clock.
   */
  shortlistState() {
    const now = Board.now();
    return this.shortlist
      .map(id => Board.find(id))
      .sort((a, b) => a.deadlineUtc.localeCompare(b.deadlineUtc))
      .map(listing => ({
        id: listing.id,
        title: listing.title,
        deadlineLocal: Board.inZone(new Date(listing.deadlineUtc), this.zone).text,
        timeLeft: Board.timeLeft(new Date(listing.deadlineUtc), now).text,
      }));
  }

  /**
   * Save a listing to the shortlist, or remove it, and keep it in this browser.
   *
   * :param args: id, and remove true to take it off.
   * :return: The new shortlist, or a refusal.
   */
  saveToShortlist(args) {
    const listing = Board.find(args.id);
    if (!listing) {
      return Board.refuse(`No listing has the id "${args.id}".`, "id");
    }
    const has = this.shortlist.includes(listing.id);
    let changed = false;
    if (args.remove && has) {
      this.shortlist = this.shortlist.filter(id => id !== listing.id);
      changed = true;
    } else if (!args.remove && !has) {
      this.shortlist = [...this.shortlist, listing.id];
      changed = true;
    }
    if (changed) {
      Store.set(App.SHORTLIST_KEY, this.shortlist);
      this.shortStatus.textContent = args.remove ? `Removed ${listing.title} from your shortlist.` : `Saved ${listing.title} to your shortlist.`;
      this.render();
    }
    return {
      ok: true,
      changed: changed,
      action: args.remove ? "removed" : "saved",
      title: listing.title,
      shortlist: this.shortlistState(),
    };
  }

  /**
   * Check a calendar export without making it. Changes nothing.
   *
   * :param args: ids (optional; the shortlist when left out) and reminder_days.
   * :return: The ids and reminder days to use, or a refusal.
   */
  checkExport(args) {
    const ids = args.ids && args.ids.length ? [...new Set(args.ids)] : [...this.shortlist];
    if (!ids.length) {
      return Board.refuse("The shortlist is empty. Save at least one listing first, or name the listings to export.", "ids");
    }
    for (const id of ids) {
      if (!Board.find(id)) {
        return Board.refuse(`No listing has the id "${id}".`, "ids");
      }
    }
    const reminderDays = args.reminder_days === undefined ? 3 : args.reminder_days;
    if (!Number.isInteger(reminderDays) || reminderDays < 1 || reminderDays > 30) {
      return Board.refuse("reminder_days must be a whole number from 1 to 30.", "reminder_days");
    }
    return {ok: true, ids: ids, reminderDays: reminderDays};
  }

  /**
   * Make the calendar file and start its download in this browser.
   *
   * :param args: ids (optional; the shortlist when left out) and reminder_days.
   * :return: What the file holds and whether the download started, or a refusal.
   */
  exportCalendarIcs(args) {
    const check = this.checkExport(args);
    if (!check.ok) {
      return check;
    }
    const ics = Board.buildIcs(check.ids, check.reminderDays);
    const started = App.download(App.FILE_NAME, ics);
    const titles = check.ids.map(id => Board.find(id).title);
    this.shortStatus.textContent = started
      ? `Downloaded ${App.FILE_NAME} with ${titles.length} deadline${titles.length === 1 ? "" : "s"}. Open it to add them to your calendar.`
      : `Made ${App.FILE_NAME} with ${titles.length} deadline${titles.length === 1 ? "" : "s"}, but this browser did not start the download.`;
    return {
      ok: true,
      fileName: App.FILE_NAME,
      download: started ? "started" : "not available in this browser",
      events: titles.length,
      titles: titles,
      reminderDaysBefore: check.reminderDays,
      eventTimes: "Each event is the hour before the deadline, stored in UTC, so the calendar shows it on the visitor's own clock.",
    };
  }

  /**
   * Start a file download, where the browser allows it.
   *
   * :param fileName: The file name.
   * :param text: The file's text.
   * :return: True when the download started.
   */
  static download(fileName, text) {
    if (typeof Blob === "undefined" || typeof URL.createObjectURL !== "function") {
      return false;
    }
    const link = document.createElement("a");
    if (typeof link.click !== "function" || !document.body || typeof document.body.append !== "function") {
      return false;
    }
    const url = URL.createObjectURL(new Blob([text], {type: "text/calendar;charset=utf-8"}));
    link.href = url;
    link.download = fileName;
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(URL.revokeObjectURL.bind(URL, url), 10000);
    return true;
  }

  /**
   * The page's own filter values.
   *
   * :return: Arguments for Board.query.
   */
  pageFilters() {
    const filters = {};
    if (this.windowField.value) {
      filters.closes_within_days = Number(this.windowField.value);
    }
    if (this.prizeField.value !== "" && Number(this.prizeField.value) >= 0) {
      filters.min_prize = Number(this.prizeField.value);
    }
    filters.skills = [];
    for (const [tag, box] of this.tagBoxes) {
      if (box.checked) {
        filters.skills.push(tag);
      }
    }
    return filters;
  }

  /**
   * Redraw the clock line, the board and the shortlist.
   */
  render() {
    this.zoneLabel.textContent = this.zone;
    this.nowLine.textContent = `Now: ${Board.inZone(Board.now(), this.zone).text}`;
    this.renderBoard();
    this.renderShortlist();
  }

  /**
   * Draw the listings that match the page's own filters.
   */
  renderBoard() {
    const result = Board.query(this.pageFilters(), this.zone);
    if (result.ok === false) {
      this.count.textContent = result.reason;
      return;
    }
    this.count.textContent = `${result.count} open ${result.count === 1 ? "competition" : "competitions"} · deadlines on ${this.zone}`;
    const cards = [];
    for (const item of result.listings) {
      cards.push(this.card(item));
    }
    if (!cards.length) {
      const empty = document.createElement("li");
      empty.className = "board-empty";
      empty.textContent = "Nothing open matches these filters. Widen the window or clear a tag.";
      cards.push(empty);
    }
    this.list.replaceChildren(...cards);
  }

  /**
   * Make one listing's card.
   *
   * :param item: The listing as Board.describe returns it.
   * :return: The card element.
   */
  card(item) {
    const card = document.createElement("li");
    const soon = !item.closed && new Date(item.deadlineUtc).getTime() - Board.now().getTime() < 7 * 86400000;
    card.className = soon ? "card card--soon" : "card";
    const head = document.createElement("div");
    head.className = "card-head";
    const countdown = document.createElement("p");
    countdown.className = "countdown";
    countdown.textContent = item.closed ? "Closed" : `${item.timeLeft} left`;
    const title = document.createElement("h3");
    title.textContent = item.title;
    const org = document.createElement("p");
    org.className = "organizer";
    org.textContent = item.organizer;
    head.append(countdown, title, org);
    const summary = document.createElement("p");
    summary.className = "summary";
    summary.textContent = item.summary;
    const facts = document.createElement("dl");
    facts.className = "facts";
    const rows = [
      ["Your deadline", item.deadlineLocal + (item.clockTimeStated ? "" : " *")],
      ["In UTC", item.deadlineUtc.replace("T", " ").replace(":00Z", " UTC")],
      ["Prize", item.prize],
      ["Team", item.teamRule],
    ];
    for (const [label, value] of rows) {
      const term = document.createElement("dt");
      term.textContent = label;
      const detail = document.createElement("dd");
      detail.textContent = value;
      facts.append(term, detail);
    }
    const tags = document.createElement("ul");
    tags.className = "tags";
    for (const tag of item.tags) {
      const chip = document.createElement("li");
      chip.textContent = tag;
      tags.append(chip);
    }
    const foot = document.createElement("div");
    foot.className = "card-foot";
    const link = document.createElement("a");
    link.href = item.officialPage;
    link.textContent = "Official page ↗";
    link.rel = "noopener";
    link.target = "_blank";
    const links = document.createElement("span");
    links.className = "card-links";
    links.append(link);
    if (item.checkedAgainst !== item.officialPage) {
      const source = document.createElement("a");
      source.href = item.checkedAgainst;
      source.textContent = " · Source";
      source.className = "source-link";
      source.rel = "noopener";
      source.target = "_blank";
      links.append(source);
    }
    const saved = this.shortlist.includes(item.id);
    const button = document.createElement("button");
    button.type = "button";
    button.className = saved ? "save saved" : "save";
    button.textContent = saved ? "✓ Saved" : "Save";
    button.setAttribute("aria-pressed", saved ? "true" : "false");
    button.addEventListener("click", this.onSave.bind(this, item.id, saved));
    foot.append(links, button);
    card.append(head, summary, facts, tags, foot);
    if (!item.clockTimeStated) {
      const note = document.createElement("p");
      note.className = "card-note";
      note.textContent = `* ${item.deadlineNote}`;
      card.append(note);
    }
    return card;
  }

  /**
   * Draw the shortlist.
   */
  renderShortlist() {
    const items = [];
    for (const entry of this.shortlistState()) {
      const row = document.createElement("li");
      const text = document.createElement("span");
      text.textContent = `${entry.title} — ${entry.deadlineLocal}`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "link-button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${entry.title}`);
      remove.addEventListener("click", this.onSave.bind(this, entry.id, true));
      row.append(text, remove);
      items.push(row);
    }
    this.shortList.replaceChildren(...items);
    this.shortEmpty.hidden = items.length > 0;
    this.exportButton.disabled = items.length === 0;
  }

  /**
   * The page's Save, Saved and Remove buttons.
   *
   * :param id: The listing id.
   * :param remove: True to remove it.
   */
  onSave(id, remove) {
    this.saveToShortlist({id: id, remove: remove});
  }

  /**
   * The page's clock picker.
   */
  onZoneChange() {
    if (Board.isTimeZone(this.zoneSelect.value)) {
      this.zone = this.zoneSelect.value;
      Store.set(App.ZONE_KEY, this.zone);
      this.render();
    }
  }

  /**
   * The page's Clear filters button.
   */
  onReset() {
    this.windowField.value = "";
    this.prizeField.value = "";
    for (const box of this.tagBoxes.values()) {
      box.checked = false;
    }
    this.renderBoard();
  }

  /**
   * The page's calendar button.
   */
  onExport() {
    const result = this.exportCalendarIcs({reminder_days: Number(this.reminderField.value) || 3});
    if (result.ok === false) {
      this.shortStatus.textContent = result.reason;
    }
  }
}

App.page = new App();
App.page.start();
