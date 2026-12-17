# Income history search and pagination

The `/incomes` page supports an optional case-insensitive search against the description or responsible party, optional type filtering (salary, recurring or other) and paginated loading (10, 25 or 50 rows, 25 by default).

Every query is restricted to the authenticated user ID, sorted by creation timestamp descending and then record ID descending. Cursor pagination avoids unstable offsets while new records are inserted. Filtering clears the cursor; the next page keeps active search/type filters.

Income records are not modified by filtering. Filtered by month, the list also shows the salary and recurring income that repeat in that month (the same rule as the totals). It does not provide bank-verified reconciliation. The maximum search term length is 100 characters.
