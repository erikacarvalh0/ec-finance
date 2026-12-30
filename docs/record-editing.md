# Record editing, recurrence end dates and overdue payments

## Editing finance records

Users can edit expense and income details through the existing expense and income pages. Every PATCH request resolves the current user on the server and restricts the record lookup and update to that owner. Amounts are stored as integer cents and dates are validated.

If an income has already been reconciled as received, editing its original values or schedule is blocked with HTTP 409, to prevent rewriting financial history.

## Editing an expense from a month

Paid months never block editing an expense, and stay paid.

An expense that repeats every month changes from the month on screen on. The original ends in the month before, and a new expense with the edited fields goes on from there (`startsOn`, its first month), taking the paid and canceled marks of its months. The dialog shows that month's date and says from when the changes apply. In the expense's first month there is nothing to keep, and the whole expense is edited in place.

After a split these are two expenses: editing the first one later does not change the second.

One-off and installment purchases are edited as a whole. If the purchase moves to another month, its paid marks move with it.

## Archiving an expense from a month

Archiving applies from the month on screen on, never to the months before, which stay in the list and in every total. An expense that repeats or has installments is split the same way as an edit: the rest is archived with its paid and canceled marks, and installments keep their numbers. In the first month, and for a one-off expense, everything is archived. Restoring brings the archived part back.

## Changing a recurring income from a date (e.g. a raise)

When a recurring income that started before the current month gets a new amount, the edit dialog asks from which date the new amount applies ("Novo valor vale a partir de", today by default). The income is split there: the original keeps its amount and ends on the last day of the previous month, and a new recurring income with the edited fields starts on that date. Received/pending marks from that month on move to the new income, so earlier months, including already received ones, keep their values.

A date in the income's first month edits the whole income, like any other edit. A date after the recurrence's end is rejected.

## Ending recurring items

Fixed monthly expenses and recurring income support an optional end date. A separate end-recurrence action updates **only the end date**, and remains available even if earlier occurrences have already been reconciled. Historical payments are preserved.

An end date is inclusive by calendar month. Future months after the selected end month are omitted from the forecast. Other kinds of expenses and income cannot be ended as recurring entries.

## Leaving a recurring expense out of one month

A pending fixed expense paid on its own has the row action "Remover deste mês" in Despesas. It cancels only that month's occurrence: the row stays as "Cancelada", leaves every total, and the other months do not change. "Restaurar neste mês" makes it pending again. A paid month must be marked as pending first. Card purchases paid through an invoice, installments and imported purchases do not have the action.

## Overdue payments

A scheduled expense becomes overdue only if it is pending and its scheduled calendar date precedes today's UTC calendar date. Settled and canceled occurrences are never marked overdue. The forecast page includes six past calendar months and the current month, so users can review and reconcile recently overdue expenses. The dashboard displays an overdue count and total for the previous six calendar months plus the current month; this is a bounded lookback, not an all-time debt balance.

Overdue indicators are based on user-entered reconciliation status, not banking confirmation. They do not automatically change payments to settled.

## Operational boundaries

Source record editing with pending or canceled individual occurrences can change future projections. Before editing a series, users should review any previously canceled months that may no longer be part of the revised schedule.

Apply the reviewed migration with `prisma migrate deploy`. No bank synchronization, credit card invoice reconciliation or external payment verification is included.
