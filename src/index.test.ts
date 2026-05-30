import { describe, expect, it } from "vitest";
import {
  holidayTimestamp,
  labelsFromHoliday,
  listLimit,
  matchesConfiguredFilters,
  matchesFilters,
  nagerHolidaySubjectId,
  nativeStatus,
  parseNagerHolidaySubjectId,
  priorityFromHoliday,
  readCountryCode,
  statusFromHoliday,
  subjectFromHoliday,
} from "./index";

const config = {
  apiUrl: "https://date.nager.at/api/v3",
  countryCode: "US",
  countryName: "United States",
  year: 2026,
  limit: 50,
};

const holiday = {
  date: "2026-01-01",
  localName: "New Year's Day",
  name: "New Year's Day",
  countryCode: "US",
  fixed: false,
  global: true,
  counties: null,
  launchYear: null,
  types: ["Public", "Bank"],
};

describe("Nager public holiday helpers", () => {
  it("builds ids and parses ids", () => {
    expect(nagerHolidaySubjectId(holiday)).toBe("nager.public_holiday:US:2026-01-01:New%20Year's%20Day");
    expect(parseNagerHolidaySubjectId("nager.public_holiday:US:2026-01-01:New%20Year's%20Day")).toEqual({ countryCode: "US", date: "2026-01-01", name: "New Year's Day" });
    expect(readCountryCode("us", "AT")).toBe("US");
    expect(readCountryCode("bad", "AT")).toBe("AT");
  });

  it("maps holidays to subjects", () => {
    const subject = subjectFromHoliday(config, holiday, "2025-12-01T00:00:00.000Z", "2025-12-01");
    expect(subject.kind).toBe("nager.public_holiday");
    expect(subject.title).toBe("United States holiday 2026-01-01: New Year's Day");
    expect(subject.status).toBe("ready");
    expect(subject.native_status).toBe("upcoming");
    expect(subject.priority).toBe(2);
    expect(subject.custom?.types).toEqual(["Public", "Bank"]);
  });

  it("maps status, priority, and timestamps", () => {
    expect(holidayTimestamp("2026-01-01")).toBe("2026-01-01T00:00:00.000Z");
    expect(nativeStatus(holiday, "2026-01-01")).toBe("today");
    expect(statusFromHoliday(holiday, "2026-01-01")).toBe("in-progress");
    expect(priorityFromHoliday(holiday, "2026-01-01")).toBe(1);
    expect(nativeStatus(holiday, "2026-01-02")).toBe("past");
  });

  it("labels and filters holidays", () => {
    expect(labelsFromHoliday(config, holiday, "2025-12-01")).toContain("type:public");
    expect(matchesConfiguredFilters({ ...config, type: "Bank", localQuery: "new year" }, holiday)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, type: "School" }, holiday)).toBe(false);
    expect(matchesFilters(config, holiday, { labels_all: ["nager", "global"] })).toBe(true);
    expect(matchesFilters(config, holiday, { assignee: ["Other"] })).toBe(false);
    expect(listLimit({ limit: 2 }, 50)).toBe(2);
    expect(listLimit({ limit: 500 }, 50)).toBe(50);
  });
});
