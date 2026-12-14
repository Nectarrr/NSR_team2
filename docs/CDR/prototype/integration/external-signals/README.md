# External signal fixtures

Synthetic canonical JSON examples only. No actual agency API or authorization is represented. Use a fixed test clock of 2026-12-03T10:05:00Z.

## Integration
Load request-registry.json into a test request registry, not production state. Map checkId to existing compliance IDs. Inject a simulation transport that emits selected fixtures asynchronously into the same inbound handler used by future adapters. Do not load all scenario files as one sequence: rejection, conditional and obsolete cases are independent alternatives; withdrawal follows the corresponding approval.

Validate with the included draft 2020-12 envelope schema and format checking enabled. Add project-specific payload schemas and semantic checks for each feed and decision type. Verify authenticated sender separately, then correlate request, mission revision, check and scope; check timestamps, expiry, sequence and duplicates. Store evidence, update existing state, evaluate dependencies, send newly eligible requests and recalculate readiness. Route refusal/withdrawal to existing conflict resolution. ACKs update delivery only. Feed updates update operational context, not approvals.

Feed coverage and values are illustrative, not navigational or medical data. A real adapter must supply actual coverage, source provenance and operational validity. Empty warning lists in these examples do not establish safe conditions.

## Tests
Use decisions for success paths; use scenarios individually for refusal, conditional, obsolete and expired responses. Replay a message to test deduplication. Change sender or scope to test quarantine. Use transport fixtures to verify that ACK and errors never approve a check. Generate dependent requests only when actual prerequisites are satisfied.

Production requires authenticated external interfaces, secure backend and verified authority mappings. The envelope schema is intentionally extensible and is not a complete domain validation specification.

## Minimal UI upgrade
Read `config/controller-routing.json` and `COORDINATION_README.md`. Group checks only for display; preserve actual issuer and individual mandatory checks.
