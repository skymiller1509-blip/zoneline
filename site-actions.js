// Registers Zoneline's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method on App.page, the page object js/app.js exports, so the
// assistant and the page's own controls share one set of rules. This module imports
// js/app.js by the same URL index.html loads it from, so both use the same page state.
import { App } from "./js/app.js";
import { Board } from "./js/board-core.js";
import { CONVERT_DEADLINE, GET_LISTINGS } from "./js/action-schemas.js";

/**
 * Describes the board's operations as actions the agents can call.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.getListingsAction());
    actions.register(SiteActions.convertDeadlineAction());
    actions.register(SiteActions.saveToShortlistAction());
    actions.register(SiteActions.exportCalendarAction());
  }

  /**
   * Describe the read of the board. On the page it also returns the visitor's shortlist.
   *
   * :return: The action definition.
   */
  static getListingsAction() {
    return {
      ...GET_LISTINGS,
      description: `${GET_LISTINGS.description} On this page the result also has the visitor's shortlist and the link to the partner site, Spare Hours.`,
      effect: "read",
      execute: SiteActions.getListings,
    };
  }

  /**
   * Read the board through the page.
   *
   * :param args: The validated filters.
   * :return: The listings and the shortlist, or a refusal.
   */
  static getListings(args) {
    return App.page.getListings(args);
  }

  /**
   * Describe the read that shows a deadline on another clock.
   *
   * :return: The action definition.
   */
  static convertDeadlineAction() {
    return {
      ...CONVERT_DEADLINE,
      effect: "read",
      execute: SiteActions.convertDeadline,
    };
  }

  /**
   * Convert a deadline through the page, on the page's clock by default.
   *
   * :param args: The validated id and zone.
   * :return: The conversion, or a refusal.
   */
  static convertDeadline(args) {
    return App.page.convertDeadline(args);
  }

  /**
   * Describe the write that saves a listing to the shortlist, or removes it.
   *
   * :return: The action definition.
   */
  static saveToShortlistAction() {
    return {
      name: "save_to_shortlist",
      description: "Call it only when the visitor asks to save or remove a listing. Saves it to the shortlist on this page, kept in this browser only, or removes it with remove true. Returns the new shortlist.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: {
            type: "string",
            enum: Board.ids(),
            description: "Listing id from website_get_listings.",
          },
          remove: {
            type: "boolean",
            description: "True to remove it from the shortlist.",
          },
        },
      },
      execute: SiteActions.saveToShortlist,
    };
  }

  /**
   * Describe the write that makes a calendar file and downloads it.
   *
   * :return: The action definition.
   */
  static exportCalendarAction() {
    return {
      name: "export_calendar_ics",
      description: "Call it only when the visitor asks for a calendar file. Downloads an .ics file in this browser with one event per listing, the hour before each deadline, and a reminder. Uses the shortlist when ids is left out. Adds nothing to any online calendar by itself.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          ids: {
            type: "array",
            minItems: 1,
            maxItems: Board.ids().length,
            items: {type: "string", enum: Board.ids()},
            description: "Listing ids from website_get_listings. Leave out for the shortlist.",
          },
          reminder_days: {
            type: "integer",
            minimum: 1,
            maximum: 30,
            description: "Days before each deadline for the reminder. Default 3.",
          },
        },
      },
      execute: SiteActions.exportCalendarIcs,
    };
  }

  /**
   * Save or remove through the page's own shortlist operation.
   *
   * :param args: The validated id and remove flag.
   * :return: The new shortlist, or a refusal.
   */
  static saveToShortlist(args) {
    return App.page.saveToShortlist(args);
  }

  /**
   * Export through the page's own calendar operation.
   *
   * :param args: The validated ids and reminder days.
   * :return: What the file holds, or a refusal.
   */
  static exportCalendarIcs(args) {
    return App.page.exportCalendarIcs(args);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
