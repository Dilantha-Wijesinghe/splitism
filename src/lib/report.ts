import { calculateBalances, calculateSettlements, getTotalSpent } from "@/lib/ledger";
import type { Ledger, SplitMode } from "@/lib/types";

export interface ReportBalance {
  personId: string;
  name: string;
  paidMinor: number;
  owedMinor: number;
  netMinor: number;
}

export interface ReportExpensePerson {
  personId: string;
  name: string;
  paidMinor: number;
  owedMinor: number;
}

export interface ReportExpense {
  id: string;
  description: string;
  date: string;
  amountMinor: number;
  splitMode: SplitMode;
  people: ReportExpensePerson[];
}

export interface ReportPayment {
  id: string;
  date: string;
  fromName: string;
  toName: string;
  amountMinor: number;
  note: string;
}

export interface ReportSettlement {
  fromName: string;
  toName: string;
  amountMinor: number;
}

export interface LedgerReport {
  generatedAt: string;
  currency: string;
  totalSpentMinor: number;
  peopleCount: number;
  expenseCount: number;
  paymentCount: number;
  balances: ReportBalance[];
  expenses: ReportExpense[];
  payments: ReportPayment[];
  settlements: ReportSettlement[];
}

function compareActivityDates(
  a: { date: string; createdAt: string },
  b: { date: string; createdAt: string }
) {
  return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);
}

export function buildLedgerReport(
  ledger: Ledger,
  generatedAt = new Date()
): LedgerReport {
  const peopleById = new Map(ledger.people.map((person) => [person.id, person]));
  const balances = calculateBalances(ledger);
  const settlements = calculateSettlements(balances);

  return {
    generatedAt: generatedAt.toISOString(),
    currency: ledger.currency,
    totalSpentMinor: getTotalSpent(ledger),
    peopleCount: ledger.people.length,
    expenseCount: ledger.expenses.length,
    paymentCount: ledger.payments.length,
    balances: balances.map((balance) => ({
      ...balance,
      name: peopleById.get(balance.personId)?.name ?? "Unknown"
    })),
    expenses: ledger.expenses.toSorted(compareActivityDates).map((expense) => {
      const paidByPerson = new Map<string, number>();
      const owedByPerson = new Map<string, number>();

      for (const payment of expense.payments) {
        paidByPerson.set(
          payment.personId,
          (paidByPerson.get(payment.personId) ?? 0) + payment.amountMinor
        );
      }
      for (const split of expense.splits) {
        owedByPerson.set(
          split.personId,
          (owedByPerson.get(split.personId) ?? 0) + split.amountMinor
        );
      }

      return {
        id: expense.id,
        description: expense.description,
        date: expense.date,
        amountMinor: expense.amountMinor,
        splitMode: expense.splitMode,
        people: ledger.people
          .filter(
            (person) => paidByPerson.has(person.id) || owedByPerson.has(person.id)
          )
          .map((person) => ({
            personId: person.id,
            name: person.name,
            paidMinor: paidByPerson.get(person.id) ?? 0,
            owedMinor: owedByPerson.get(person.id) ?? 0
          }))
      };
    }),
    payments: ledger.payments.toSorted(compareActivityDates).map((payment) => ({
      id: payment.id,
      date: payment.date,
      fromName: peopleById.get(payment.fromPersonId)?.name ?? "Unknown",
      toName: peopleById.get(payment.toPersonId)?.name ?? "Unknown",
      amountMinor: payment.amountMinor,
      note: payment.note
    })),
    settlements: settlements.map((settlement) => ({
      fromName: peopleById.get(settlement.fromPersonId)?.name ?? "Unknown",
      toName: peopleById.get(settlement.toPersonId)?.name ?? "Unknown",
      amountMinor: settlement.amountMinor
    }))
  };
}
