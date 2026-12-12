import { describe, expect, it } from "vitest";
import { announcementPlainPreview, extractExternalUrl, parseAnnouncementText } from "./announcement-text";

describe("parseAnnouncementText", () => {
  it("preserves plain text and line breaks", () => {
    expect(parseAnnouncementText("Weigh-ins open at 8 AM.\nBring ID.")).toEqual([
      { type: "text", value: "Weigh-ins open at 8 AM.\nBring ID." },
    ]);
  });

  it("parses **highlighted** text", () => {
    expect(parseAnnouncementText("Registration closes **Sunday 8 PM** sharp.")).toEqual([
      { type: "text", value: "Registration closes " },
      { type: "highlight", value: "Sunday 8 PM" },
      { type: "text", value: " sharp." },
    ]);
  });

  it("parses markdown links, www URLs, and bare URLs while stripping trailing punctuation", () => {
    expect(
      parseAnnouncementText(
        "See [brackets](https://upnroll.in/brackets), follow www.instagram.com/up.n.roll, or visit https://upnroll.in/events."
      )
    ).toEqual([
      { type: "text", value: "See " },
      { type: "link", label: "brackets", href: "https://upnroll.in/brackets", external: true },
      { type: "text", value: ", follow " },
      {
        type: "link",
        label: "www.instagram.com/up.n.roll",
        href: "https://www.instagram.com/up.n.roll",
        external: true,
      },
      { type: "text", value: ", or visit " },
      { type: "link", label: "https://upnroll.in/events", href: "https://upnroll.in/events", external: true },
      { type: "text", value: "." },
    ]);
  });

  it("supports safe internal app links and rejects unsafe protocols", () => {
    expect(parseAnnouncementText("Open [Rankings](/rankings) now.")).toEqual([
      { type: "text", value: "Open " },
      { type: "link", label: "Rankings", href: "/rankings", external: false },
      { type: "text", value: " now." },
    ]);

    expect(parseAnnouncementText("Click [here](javascript:alert(1)) or [bad](//evil.com) now")).toEqual([
      { type: "text", value: "Click [here](javascript:alert(1)) or [bad](//evil.com) now" },
    ]);
  });

  it("builds a clean plain preview without markdown syntax", () => {
    expect(
      announcementPlainPreview("Win **₹5,000**.\nSee [Rankings](/rankings) now.")
    ).toBe("Win ₹5,000. See Rankings now.");
  });

  it("extracts a safe external URL for Instagram updates", () => {
    expect(extractExternalUrl("https://www.instagram.com/p/DgXJ2_fDgwl/")).toBe(
      "https://www.instagram.com/p/DgXJ2_fDgwl/"
    );
    expect(extractExternalUrl("Check www.instagram.com/up.n.roll!")).toBe(
      "https://www.instagram.com/up.n.roll"
    );
    expect(extractExternalUrl("javascript:alert(1)")).toBeNull();
  });
});
