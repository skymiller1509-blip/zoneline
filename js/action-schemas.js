// The names, descriptions and input schemas of Zoneline's two reads. The page's
// actions (site-actions.js) and the bridge's shared reads (bridge/bridge-actions.js)
// both use them, so a partner's agent sees the same tools as this page's agent.
import { Board } from "./board-core.js";

/**
 * get_listings: read the board, with optional filters.
 */
export const GET_LISTINGS = {
  name: "get_listings",
  description: "Read the open hackathons and prize competitions, soonest deadline first, with prize, tags, team rule, official link, deadline in UTC and on the visitor's clock, time left and the current time. Filters are optional. Tags are the board's labels, not the organizer's. Call it before answering about any listing, and again in each turn that needs it. Changes nothing.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      closes_within_days: {
        type: "integer",
        minimum: 0,
        maximum: Board.MAX_WINDOW_DAYS,
        description: "Only listings that close within this many days from now. \"This week\" is 7.",
      },
      skills: {
        type: "array",
        maxItems: 10,
        items: {type: "string", enum: Board.allTags()},
        description: "Keep listings with any of these tags. Leave out for all.",
      },
      min_prize: {
        type: "number",
        minimum: 0,
        description: "Smallest total prize pool in US dollars.",
      },
      include_closed: {
        type: "boolean",
        description: "Also list closed ones. Default false.",
      },
      timezone: {
        type: "string",
        maxLength: 64,
        description: "IANA zone for the deadlines, such as Asia/Kolkata. Leave out for the visitor's own clock.",
      },
    },
  },
};

/**
 * convert_deadline: one listing's deadline on another clock.
 */
export const CONVERT_DEADLINE = {
  name: "convert_deadline",
  description: "Show one listing's deadline in UTC and in a time zone, with weekday, local date and time, and time left. Use it when the visitor names another city or zone. Changes nothing.",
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
      timezone: {
        type: "string",
        maxLength: 64,
        description: "IANA zone, such as America/New_York. Turn a city into its zone. Leave out for the visitor's own clock.",
      },
    },
  },
};
