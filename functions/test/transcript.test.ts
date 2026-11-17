import { describe, expect, it } from "vitest";
import { activeSegmentIndex, formatVttTime, parseSubtitles, parseTimestamp, segmentsToVtt } from "@shared/transcript";

describe("transcript utils", () => {
  it("formats and parses timestamps", () => {
    expect(formatVttTime(83.5)).toBe("00:01:23.500");
    expect(formatVttTime(3725.25)).toBe("01:02:05.250");
    expect(parseTimestamp("00:01:23,500")).toBeCloseTo(83.5);
    expect(parseTimestamp("2:03")).toBe(123);
    expect(parseTimestamp("nope")).toBeNaN();
  });

  it("round-trips segments through VTT", () => {
    const segs = [
      { start: 0, end: 2.5, text: "Bonjour à tous." },
      { start: 2.5, end: 6, text: "Voici la <b>carte</b> des risques." },
    ];
    const parsed = parseSubtitles(segmentsToVtt(segs));
    expect(parsed).toEqual([segs[0], { ...segs[1], text: "Voici la carte des risques." }]);
  });

  it("parses SRT", () => {
    const srt = "1\r\n00:00:01,000 --> 00:00:03,000\r\nPremière ligne\r\nsuite\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,000\r\nDeux\r\n";
    expect(parseSubtitles(srt)).toEqual([
      { start: 1, end: 3, text: "Première ligne suite" },
      { start: 4, end: 5, text: "Deux" },
    ]);
  });

  it("finds the active segment", () => {
    const segs = [
      { start: 0, end: 2, text: "a" },
      { start: 2, end: 5, text: "b" },
      { start: 9, end: 10, text: "c" },
    ];
    expect(activeSegmentIndex(segs, 0)).toBe(0);
    expect(activeSegmentIndex(segs, 3)).toBe(1);
    expect(activeSegmentIndex(segs, 7)).toBe(1);
    expect(activeSegmentIndex(segs, 9.5)).toBe(2);
    expect(activeSegmentIndex([], 1)).toBe(-1);
  });
});
