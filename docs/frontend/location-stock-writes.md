# Location-aware stock writes

The active Item Detail, Quick Purchase, and Shopping Trip Quantity purchase forms use the household locations endpoint (`GET /api/households/:householdId/locations`). A location selector defaults to the item's `preferredRestockLocation` when the API returns one. Users can choose another household location; Quantity Restock sends `locationId`, Quick Purchase sends it with the Restock request, and Shopping saves it on the trip entry before Finish.

The preferred location is a default for future stock writes. It does not describe the physical location of every existing batch. Batch placement continues to come from Item Detail batch `location` data returned by the API.

When a mutation returns `LOCATION_REQUIRED`, the shared API error retains the response `code` and `itemId`. The UI asks for a location for that item and exposes an explicit retry control. Shopping first saves the selected entry location, then retries Finish only after the user confirms. `LOCATION_NOT_FOUND` and `INVALID_LOCATION_ID` show the API's returned message. No stock calculation or placement fallback is implemented in the frontend.

Location input is limited to Quantity Restock, existing-item Quantity Quick Purchase, and Quantity Shopping entries. Add Item continues to use its required atomic `locationId`; nonquantity purchase flows do not send a stock batch location.

## Check Location

Inventory links to `/households/:householdId/locations/:locationId/check`. This checklist is independent of a Shopping Trip. It displays the server's complete ordered `items[]`, location-scoped `stock`, `status`, `reason`, `stockRevision`, and saved check time/actor presence. Confirm and Correct send the latest response's `stockRevision` as `expectedRevision` to the location-scoped PUT endpoint.

Quantity correction uses the selected-location total. If the API returns `BATCH_DETAIL_REQUIRED`, the page refetches the API-provided batch list and reveals per-batch observation inputs, additional unopened quantity, and optional expiry. State-mode inputs appear only for fields present in that item's selected-location `stock` object. A `STOCK_CHANGED` response triggers a refetch and asks the user to review the latest values; the client never retries automatically.

After a saved check, the page refreshes household-scoped queries so Inventory, Item Detail, Home, stock intelligence, Shopping stock checks, and this location checklist see API results. The server remains responsible for validation, totals, revision changes, and batch writes.
