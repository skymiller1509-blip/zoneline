// The reads Zoneline shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site's network, the bridge loads it in a hidden frame on this site's origin,
// which has no page: it uses only the board's data and rules (js/board-core.js), never
// the visitor's shortlist. Each read has the name and input of the page's own action.
import { Board } from "../js/board-core.js";
import { CONVERT_DEADLINE, GET_LISTINGS } from "../js/action-schemas.js";

/**
 * Shares the board and the deadline converter with every agent site.
 *
 * Both return only what the public page shows to everyone (listings, prizes, deadlines
 * and links) worked out on the clock of the browser they run in, so the site owner
 * chose "*" for them. The shortlist and the calendar export stay on this site's page.
 */
class BridgeActions {
  /**
   * Every site on the web may call these reads: they return only public facts.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads with the bridge's registry.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register({
      ...GET_LISTINGS,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      execute: BridgeActions.getListings,
    });
    actions.register({
      ...CONVERT_DEADLINE,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      execute: BridgeActions.convertDeadline,
    });
  }

  /**
   * Read the board on the clock of the browser the call runs in.
   *
   * :param args: The validated filters.
   * :return: The listings, or a refusal.
   */
  static getListings(args) {
    return Board.query(args, Board.browserTimeZone());
  }

  /**
   * Convert one deadline, on the browser's clock by default.
   *
   * :param args: The validated id and zone.
   * :return: The conversion, or a refusal.
   */
  static convertDeadline(args) {
    return Board.convert(args, Board.browserTimeZone());
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
