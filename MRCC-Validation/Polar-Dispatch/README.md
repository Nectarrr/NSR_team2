# MRCC Ultimate Service 1.5

An English-language coordination exercise for Northern Sea Route medical evacuation. Open **Polar-Dispatch.html** from the extracted folder in a desktop browser. The standalone edition runs offline and stores cases, revisions, requests and evidence in IndexedDB for the same file location and browser profile.

For the local server edition, run `npm start` with Node.js 22.13 or later, then open the address printed in the terminal. The server stores cases in `data/dispatch.sqlite`. Both editions use the same domain rules and have separate local databases. No package installation is required.

## Try the coordination exercise

1. Select **Import case** and drop or open `C-048.json`. The import dialog includes a download link. The case comes with an exercise medical assessment, MRCC decision and proposed itinerary. Select **Initiate Mission Coordination** to send the simulated requests.
2. Each simulated response arrives after about five seconds. Accepted facility and transport requests reserve the resources for the case and draw the transport route once both are accepted. Further checks such as aviation coordination follow transport acceptance. Select a clearance row to see the issuer, evidence, validity and delivery status.
3. Use **Withdraw** by an accepted facility, aircraft or clearance to release that approval. Changing the destination requires withdrawing any accepted transport assigned to it. Other cases can use released resources. After withdrawal, select a revised plan or use **Resume coordination** to refile for the current plan.
4. Use **Record event** in the operation timeline to log **Departure**, **Patient arrival** and **Hospital handover**. Optional event notes appear in the case journal. An accepted handover moves the case to **Recently processed cases** and releases its reservations.
5. To plan another evacuation, use **Select** beside the receiving facility and aircraft, then record the medical assessment and MRCC decision. **Mission parameters** shows the vessel, selected resources, estimated flight time and arrival. Add a rendezvous vessel to include a maritime leg in the exercise. To try other simulated replies, use **Coordination options → Exercise response profile** before initiating coordination.
6. Use **Clear case** in the response plan or in an archived case's details to delete one case. Use **Clear queue** to delete all cases. Both actions require confirmation and remove the affected requests and reservations. You can import a deleted case again using its original mission ID.

### Specialist referral exercise

Open the existing **NSR-109** case and select **East Siberian Specialist Hub (exercise)**. Choose **Plan a rendezvous** and select **East Siberian rescue vessel (exercise) · EX-SAR-01**. Save the parameters and select **HEL-04**. Record **TMAS assessment** and the **MRCC decision** for evacuation, then initiate coordination. The timeline includes the rendezvous transfer before patient arrival and hospital handover.

The route assumes vessel travel at 18 knots and a 20-minute transfer. The resulting exercise ETA is about 11 hours from release, including aircraft mobilisation and flight. The hub and rescue vessel are fictional exercise resources. For a case with no listed care match, use **Record receiving referral** to document an exercise receiving team's capability confirmation at a known site. Patient acceptance and transport coordination follow that referral.

### Map, clocks and timeline

The workbook catalogue contains 51 medical-facility and 26 transport records. The specialist referral exercise adds one fictional hub and one staged rescue vessel. Prototype positions, readiness, stock and clinical capability overlays remain exercise data. For an example with two aircraft choices, select **NSR-023 · MV Polar Star** and **Bulun Central District Hospital**. Choose Taymyr District Hospital No. 1 with that case to see the no-aircraft advisory. **Operational context** on the map shows the latest in-scope simulated feeds.

The map draws schematic legs using the selected aircraft's exercise location, its pickup point and the receiving facility. A rendezvous route also shows the vessel transit. The five shift clocks use the same instant to show individual local dates, and the timeline records actual event time separately from the time of entry. The case journal includes both times and the coordination audit.

## Implementation and check mapping

The prior release had a ranked response planner, request history, internal clearance checks and a no-aircraft advisory. It did not have a separate conflict-resolution module. The upgrade extends the existing response plan with structured conflicts and **Recommended actions**, using the same feasibility checks and candidate ranking. The mission object remains the source for selected parameters, coordination revision, timeline and audit. Validated primary decisions project into the existing map and reservation view. The old manual provider inbox is available as read-only history.

| Baseline check | Automated v1.2 interpretation |
| --- | --- |
| REG-01–03 | Accepted exercise MRCC decision, scoped route or itinerary and current restrictions. These are planning inputs for the exercise. |
| REG-04–08 | Distinct restricted-area, border, customs, SAR partner and port decisions when the corresponding condition is selected. |
| MED-01–02 | Accepted TMAS event with an evidence reference and a medical requirements scope. Changes in care or constraints require a new assessment. |
| MED-03 | Patient acceptance from the receiving facility. |
| MED-04 | Equipment and team confirmation from the medical operator when evacuation is planned. |
| TRN-01–02, COM-04 | Scoped operator acceptance of the resource, itinerary, patient transport requirements and mission task. |
| TRN-03–04, TRN-10 | Operator flight plan, separate ATS coordination and applicable aviation SAR coordination. An unresolved airspace decision is a blocker. |
| TRN-05, TRN-09, ENV-04 | Separate vessel coordination, landing site clearance and operator extraction feasibility with current weather and ice. |
| TRN-06–08 | Maritime route coordination and applicable icebreaker assistance, with separate participants for adjoining transfer legs. |
| ENV-01–03 | Valid weather, ice, navigation and applicable airspace updates. Blocking advisories and resource restrictions remain explicit findings. |
| COM-01–03 | Delivery and acknowledgements, explicit vessel and medical handover decisions, and the recorded contingency plan. |

The archive adds refueling, ground ambulance, landing site, transfer and handover rules. The controller expands adjoining legs to send an individual request to each transfer participant. Each request carries its minimum data, recipient, case and revision, check ID, scope fingerprint, idempotency key and deadline. Correlated decisions, acknowledgements, quarantine records and notifications retain separate histories. Cancellation releases provisional exercise claims. Known resource refusals survive plan revisions. Valid, reusable decisions survive only when scope is unchanged. The SQLite mutation checks reservation collisions and stale writes atomically.

## Files and verification

| Files | Responsibility |
| --- | --- |
| `integration/external-signals/` | Supplied schema, routing configuration and synthetic fixture tree. Fixed fixture clock is 3 December 2026 at 10:05 UTC. |
| `server/generate-signals.mjs`, `lib/signal-contract.mjs` | Generate the dependency-free contract used by both app editions. Only the envelope, routing and generic success examples enter the runtime build. |
| `lib/signals.mjs` | Envelope and payload validation, provenance, scope, coverage, sequencing, validity, deduplication and quarantine. |
| `lib/coordination-rules.mjs`, `lib/coordination.mjs` | Applicable dependency graph, request and notification outboxes, plan revisions, reservations, conflicts and readiness. |
| `lib/coordination-adapters.mjs` | Simulated transport and fail-closed production interface. |
| `lib/mission.mjs`, `lib/changes.mjs`, `lib/dispatch.mjs` | Integrate mission edits, accepted assessment and execution events, and current positions with the original planner. |
| `public/mission-ui.mjs`, `public/ui.mjs`, `public/style.css` | Compact compliance panel, map context, recommended alternatives and read-only evidence. |
| `server/api.mjs`, `server/local.mjs`, `server/offline-client.mjs`, `server/build.mjs`, `server/portable.mjs`, `server/modules.mjs`, `package.json` | Server and standalone builds, transactional storage, existing database compatibility and module integration. |
| `tests/coordination.test.mjs`, `tests/dashboard.test.mjs` | Protocol, failure and revision scenarios and generated HTML controller integration. |

Run `npm test` to rebuild and execute the test suite. Tests include all fixture envelopes, success and failure paths, independent and dependent sends, multimodal applicability, coverage and freshness, conditional evidence, unauthorized or obsolete replies, retries, cancellation and reservation conflicts. The generated standalone dashboard is exercised with a browser API harness and its offline network use is checked explicitly.

## Exercise assumptions and production boundary

- The app simulates every external exchange. The production adapter requires authenticated delivery and an explicit issuer-to-authority mapping. A live backend dispatcher is outside this package.
- Weather, ice, vessel, airspace and resource updates describe exercise conditions. They do not authorize any action. The prototype reevaluates when an open app polls, and an interrupted exercise resumes from the persistent outbox.
- The model uses one selected aircraft and one selected maritime resource. The planner uses the rendezvous coordinates for the aircraft pickup and includes the vessel transit and transfer in the ETA. A rendezvous with an unconfirmed position requires a positioned vessel before the planner can calculate an aircraft option. Range estimates exclude operational fuel reserves, performance limits and navigational routing.
- The archive names candidate roles and protocols. Potential GRIB2/BUFR, METAR/TAF/IWXXM, AIS/NMEA, NOTAM and FHIR decoders belong at a configured adapter boundary. Sources, channels, credentials, actual scopes of authority and operational procedures remain unverified. Use synthetic cases only.
