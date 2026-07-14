import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SplitismApp } from "@/features/splitism/splitism-app";
import type { Ledger } from "@/lib/types";

const STORAGE_KEY = "splitism.ledger.v1";

const ledger: Ledger = {
  schemaVersion: 3,
  currency: "USD",
  updatedAt: "2026-01-01T00:00:00.000Z",
  people: [
    { id: "p1", name: "Ari", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "p2", name: "Bea", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "p3", name: "Chen", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "p4", name: "Dana", createdAt: "2026-01-01T00:00:00.000Z" }
  ],
  expenses: [
    {
      id: "e1",
      description: "Dinner",
      amountMinor: 9000,
      payments: [{ personId: "p1", amountMinor: 9000 }],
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
  payments: []
};

function openView(name: "Activity" | "People") {
  fireEvent.click(screen.getAllByRole("button", { name })[0]);
}

describe("SplitismApp editing and people removal", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ledger));
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("edits an expense in place and recalculates an equal split", async () => {
    render(<SplitismApp />);
    await screen.findByText("Dinner");

    openView("Activity");
    fireEvent.click(screen.getByRole("button", { name: "Edit Dinner" }));
    expect(screen.getByText("Editing expense")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Amount (USD)"), {
      target: { value: "120.00" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Chen" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "") as Ledger;
      expect(saved.expenses[0]).toMatchObject({
        id: "e1",
        amountMinor: 12000,
        splits: [
          { personId: "p1", amountMinor: 6000 },
          { personId: "p2", amountMinor: 6000 }
        ]
      });
    });
    expect(screen.queryByText("Editing expense")).toBeNull();
  });

  it("explains references instead of silently failing to remove a person", async () => {
    render(<SplitismApp />);
    await screen.findByText("Dinner");

    openView("People");
    fireEvent.click(screen.getByRole("button", { name: "Remove Ari" }));

    expect(screen.getByText("Ari is still used in this split")).toBeTruthy();
    expect(screen.getByText(/payer and participant/)).toBeTruthy();
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "") as Ledger;
    expect(saved.people.map((person) => person.name)).toContain("Ari");
  });

  it("removes a person immediately when no records reference them", async () => {
    render(<SplitismApp />);
    await screen.findByText("Dinner");

    openView("People");
    fireEvent.click(screen.getByRole("button", { name: "Remove Dana" }));

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "") as Ledger;
      expect(saved.people.map((person) => person.name)).not.toContain("Dana");
    });
    expect(screen.queryByText("Dana")).toBeNull();
  });
});
