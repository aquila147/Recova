/** Whole cents. All money maths runs on integers so results are exact and repeatable. */
export type Cents = number;

export function dollarsToCents(dollars: number): Cents {
  return Math.round(dollars * 100);
}

/** Applies a rate (0 to 1) and rounds to the nearest cent. */
export function applyRate(amount: Cents, rate: number): Cents {
  return Math.round(amount * rate);
}

export function sumCents(amounts: readonly Cents[]): Cents {
  return amounts.reduce((total, amount) => total + amount, 0);
}
