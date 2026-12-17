# Financial goals

Financial goals are user-owned manual targets with a name, positive target in integer cents, reserved amount in integer cents, and an optional UTC deadline. Progress is calculated using exact bigint arithmetic and capped at 100%. The first version supports creating and viewing goals; editing, deleting, contributions, and automated account synchronization are future work.

Endpoints: authenticated `GET /api/goals` and `POST /api/goals`. Amounts are serialized as decimal strings to avoid JSON bigint precision loss. The page is at `/goals`.

Reserved amounts are user-provided snapshots, not verified bank balances. The interface currently accepts integer cent amounts to avoid ambiguous locale-specific currency parsing.

With "Ligar investimentos" on, "Nova meta" links the goal to the investments checked as it is created; the goal and its links are saved in one transaction (`createGoalWithInvestments`), and the reserved amount then follows the investments' balances instead of the typed one. Without any investment, the dialog opens "Novo investimento" on top and checks the new one. That investment is saved on its own, even if the goal is then cancelled.
