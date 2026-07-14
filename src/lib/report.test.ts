import { describe, expect, it } from "vitest";
import { buildLedgerReport } from "@/lib/report";
import type { Ledger } from "@/lib/types";

const ledger: Ledger = {
  schemaVersion: 3,
  currency: "USD",
  updatedAt: "2026-01-03T00:00:00.000Z",
  people: [
    { id: "p1", name: "Ari", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "p2", name: "Bea", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "p3", name: "Chen", createdAt: "2026-01-01T00:00:00.000Z" }
  ],
  expenses: [
    {
      id: "e2",
      description: "Taxi",
      amountMinor: 3000,
      payments: [{ personId: "p3", amountMinor: 3000 }],
      date: "2026-01-02",
      createdAt: "2026-01-02T00:00:00.000Z",
      splitMode: "exact",
      splits: [
        { personId: "p1", amountMinor: 1000 },
        { personId: "p2", amountMinor: 2000 }
      ]
    },
    {
      id: "e1",
      description: "Dinner",
      amountMinor: 9000,
      payments: [
        { personId: "p1", amountMinor: 6000 },
        { personId: "p2", amountMinor: 3000 }
      ],
      date: "2026-01-01",
      createdAt: "2026-01-01T00:00:00.000Z",
      splitMode: "equal",
      splits: [
        { personId: "p1", amountMinor: 3000 },
        { personId: "p2", amountMinor: 3000 },
        { personId: "p3", amountMinor: 3000 }
      ]
    }
  ],
  payments: [
    {
      id: "pay1",
      fromPersonId: "p2",
      toPersonId: "p3",
      amountMinor: 500,
      date: "2026-01-03",
      note: "Cash",
      createdAt: "2026-01-03T00:00:00.000Z"
    }
  ]
};

describe("ledger report", () => {
  it("projects a chronological, per-person expense breakdown", () => {
    const report = buildLedgerReport(ledger, new Date("2026-02-01T00:00:00.000Z"));

    expect(report.generatedAt).toBe("2026-02-01T00:00:00.000Z");
    expect(report.totalSpentMinor).toBe(12000);
    expect(report.expenses.map((expense) => expense.id)).toEqual(["e1", "e2"]);
    expect(report.expenses[0].people).toEqual([
      { personId: "p1", name: "Ari", paidMinor: 6000, owedMinor: 3000 },
      { personId: "p2", name: "Bea", paidMinor: 3000, owedMinor: 3000 },
      { personId: "p3", name: "Chen", paidMinor: 0, owedMinor: 3000 }
    ]);
    expect(report.expenses[1].people).toEqual([
      { personId: "p1", name: "Ari", paidMinor: 0, owedMinor: 1000 },
      { personId: "p2", name: "Bea", paidMinor: 0, owedMinor: 2000 },
      { personId: "p3", name: "Chen", paidMinor: 3000, owedMinor: 0 }
    ]);
  });

  it("includes recorded payments in balances and final settlements", () => {
    const report = buildLedgerReport(ledger);

    expect(report.payments[0]).toMatchObject({
      fromName: "Bea",
      toName: "Chen",
      amountMinor: 500,
      note: "Cash"
    });
    expect(report.balances.map(({ name, netMinor }) => ({ name, netMinor }))).toEqual([
      { name: "Ari", netMinor: 2000 },
      { name: "Bea", netMinor: -1500 },
      { name: "Chen", netMinor: -500 }
    ]);
    expect(report.settlements).toEqual([
      { fromName: "Bea", toName: "Ari", amountMinor: 1500 },
      { fromName: "Chen", toName: "Ari", amountMinor: 500 }
    ]);
  });
});
