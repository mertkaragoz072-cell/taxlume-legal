import { eventFields } from "../../i18n/t";
import { grantAdBonus, initialState } from "../useEconomy";

describe("the bonus for watching an ad", () => {
  it("puts the amount in the treasury and says so in the log", () => {
    const s0 = initialState();
    const s1 = grantAdBonus(s0, 120);
    expect(s1.cash).toBe(s0.cash + 120);
    expect(s1.lastEvent?.id).toBe(s0.nextId);
    expect(s1.nextId).toBe(s0.nextId + 1);
    expect(s1.eventLog[0]).toBe(s1.lastEvent);
    expect(s1.lastEvent).toMatchObject({
      ...eventFields(s0.language, "msg.adBonus", { amount: 120 }),
      tone: "good",
    });
  });

  it("does nothing for no amount, a negative one or nonsense", () => {
    const s0 = initialState();
    expect(grantAdBonus(s0, 0)).toBe(s0);
    expect(grantAdBonus(s0, -50)).toBe(s0);
    expect(grantAdBonus(s0, NaN)).toBe(s0);
  });
});
