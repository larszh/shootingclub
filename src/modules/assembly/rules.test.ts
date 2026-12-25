import { describe, expect, it } from "vitest";
import { attendanceTotals, neededVotes, tally, tooManyVotes } from "./rules";

const c = (yes: number, no: number, abstain = 0) => ({ yes, no, abstain });

describe("Versammlung: Mehrheiten", () => {
  it("Mehrheit der Anwesenden: Enthaltungen wirken wie Nein (Art. 66 ZGB)", () => {
    expect(neededVotes("PRESENT", 40)).toBe(21);
    expect(neededVotes("PRESENT", 41)).toBe(21);
    expect(tally("PRESENT", c(20, 5, 15), 40)).toBe("REJECTED");
    expect(tally("PRESENT", c(21, 19), 40)).toBe("ACCEPTED");
  });

  it("Mehrheit der Stimmen: Enthaltungen zählen nicht", () => {
    expect(neededVotes("CAST", 40)).toBeNull();
    expect(tally("CAST", c(6, 5, 29), 40)).toBe("ACCEPTED");
    expect(tally("CAST", c(5, 6, 29), 40)).toBe("REJECTED");
    expect(tally("CAST", c(0, 0, 40), 40)).toBe("REJECTED");
  });

  it("zwei Drittel der Anwesenden", () => {
    expect(neededVotes("TWO_THIRDS", 30)).toBe(20);
    expect(neededVotes("TWO_THIRDS", 31)).toBe(21);
    expect(tally("TWO_THIRDS", c(20, 11), 31)).toBe("REJECTED");
  });

  it("Stimmengleichheit entscheidet die App nicht", () => {
    expect(tally("PRESENT", c(20, 20), 40)).toBe("TIE");
    expect(tally("CAST", c(3, 3, 9), 40)).toBe("TIE");
  });

  it("ohne Präsenz wird nichts angenommen", () => {
    expect(tally("TWO_THIRDS", c(0, 0), 0)).toBe("REJECTED");
  });

  it("erkennt zu viele Stimmen", () => {
    expect(tooManyVotes(c(20, 20, 1), 40)).toBe(true);
    expect(tooManyVotes(c(20, 19, 1), 40)).toBe(false);
  });

  it("zählt Präsenz, Stimmrecht und Entschuldigte", () => {
    expect(attendanceTotals([{ state: "PRESENT", canVote: true }, { state: "PRESENT", canVote: false }, { state: "EXCUSED", canVote: true }])).toEqual({ present: 2, voters: 1, excused: 1 });
  });
});
