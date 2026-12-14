# NSR Ambulance System: Configuration Management Baseline Plan and Preliminary Trade Study

Document ID: NSR-CM-001 | Revision: 5 | Date: 13 December 2026
Status: CDR
Prepared by: Team 2, Systems Engineering project.

## 1. Purpose and evidence

Establish a reproducible CDR configuration, link the eleven supplied risks to controlled requirements and interfaces, and compare candidate architectures before physical design selection. Configuration management preserves agreed controls and evidence; operational and clinical measures provide the actual risk reduction.

Sources reviewed: current NSR_team2/Notrhen Sea Route.capella, .aird and .afm; Team2_NSR Ambulance_5Ws1H.pptx; PS2_Ambulance_System_by_Team2.pdf; PS2_Ambulance_with_A1_Individual_by_Ilya_Niafiodau.pdf; problem set 1_B.docx; AMBULANCE_SYSTEM_RISK.pptx; SE 2026 - CDR Deliverables.pdf. The new user-supplied R1-R11 table supersedes the earlier presentation's R1-R8 identifiers for this plan. Preserve that older register as historical, with a separate namespace; do not silently reuse its IDs.

The project files support an operational, functional and preliminary logical configuration. Formal approval, a complete controlled requirements set, operational service agreements and a detailed physical configuration have not been established by the reviewed material. Earlier notes are research inputs, not evidence of contracted asset availability.

## 2. Baseline definition

Proposed baseline identifier: NSR-CDR-BL-001, revision 0. Scope: emergency detection/reporting, TMAS assessment, response planning, resource allocation, stabilisation, evacuation, and handover to clinically capable care. The mission is handover within a case-specific acceptable time window, using authorised resources under safety and regulatory constraints.

Freeze the functional baseline at CDR after approval; include the logical architecture as a preliminary allocated configuration with open allocations explicitly recorded. Establish a fuller allocated baseline after responsibilities, component requirements and interfaces are agreed. Establish a product baseline only after physical/software selections and verification are available. No specific aircraft, satellite terminal, hospital capacity or rescue time is guaranteed by this CDR baseline.

Control the current Capella trio together. The dated .old and .old2 files are historical snapshots, not current design authority. Record Capella 7.1.0 compatibility from the model header. Do not infer revision order solely from file modification dates.

Each baseline release must contain a manifest with CI ID, title, revision, exact relative path, SHA-256 digest, owner, status, approval reference, dependencies and applicable scenario/season. Retain an immutable released copy; develop changes in a separate working area. A file hash proves identity, not approval.

## 3. Configuration items and ownership

Named academic responsibilities follow the Team 2 project presentation. Operational organisations below are proposed accountable parties; their agreement is not assumed.

| CI | Controlled content | Project owner | Main risks |
|---|---|---|---|
| CI-01 | Scope, ConOps, operational envelope and scenario definitions | Evgeniya | R3, R4, R8, R9 |
| CI-02 | Numbered requirements, assumptions, acceptance criteria and traceability | Evgeniya | All |
| CI-03 | Capella .capella/.aird/.afm and approved diagram exports | Ivan | All |
| CI-04 | Reporting, case identity, coordinate/time formats, acknowledgement and fallback interface | Sergey | R1, R11 |
| CI-05 | Clinician-approved assessment, escalation and reassessment protocol | Ilya | R2, R6 |
| CI-06 | Crew qualifications, duty limits, roster and backup-service agreement specification | Evgeniya | R3 |
| CI-07 | Transport capability, readiness interface, range/payload/fuel constraints and dispatch procedures | Ivan | R4, R8 |
| CI-08 | Medical kit, monitoring, oxygen/power/endurance and replenishment specification | Ilya | R5, R6, R7 |
| CI-09 | Extraction, transport and handover interfaces, including receiving-facility capability | Sergey | R6-R9 |
| CI-10 | Applicable-rule register, clearance workflow and compliance evidence | Evgeniya | R10 |
| CI-11 | Risk register, treatment actions, decisions and signed residual acceptance | Ilya | All |
| CI-12 | V&V plan, exercises, test results and anomaly records | Sergey | All |
| CI-13 | Baseline manifest, change log, waivers and trade-study decision record | Ilya | All |

These CI identifiers and allocations are proposed additions; they are not claimed to exist already.

## 4. Governance and change control

Proposed configuration control board (CCB): Ivan chairs integration and schedule decisions; Ilya maintains configuration records and risk traceability; Evgeniya assesses requirements, operations and compliance; Sergey assesses interfaces and verification. The team approves the academic design baseline. Clinical protocols require a designated clinical authority; flight limits require the aviation operator; operational residual risk requires the authorised service owner. A student CCB cannot grant medical, aviation or regulatory permissions.

Change sequence:
1. Raise CR-### against an identified baseline and CI revision. State the reason, affected risks, requirement/interface changes, options, cost/schedule effect and rollback proposal.
2. Assess effects across ConOps, requirements, Capella, interfaces, compliance, risk and verification. Invite the affected external authority where needed.
3. CCB records approval, rejection or deferral. Approval to investigate is distinct from approval to release.
4. Implement in a working version; cross-review; run the affected verification and regression checks.
5. Update the manifest, model, risk evidence and operating documents together. Release only after acceptance criteria are met and users are informed.

Major changes include clinical decision rules, aircraft/medical module substitutions, communications protocols, service area, operating limits, hospital routes and risk-acceptance criteria. They require full affected-authority review. Editorial changes may use owner plus independent reviewer approval if no technical meaning changes. An emergency deviation must state its authoriser, scope, safeguards and expiry; it cannot bypass applicable law or operator limits. Record it promptly and review before reuse.

Before CDR, reconcile three inconsistencies: report versus model scenario coverage; ship doctor/nurse versus TMAS-supported responder assumptions; the old likelihood-times-consequence scoring versus the supplied 1-12 lookup. Ensure remote care, medical delivery, direct evacuation, icebreaker treatment and icebreaker-assisted evacuation are consistently represented or explicitly excluded.

## 5. Risk scoring and treatment policy

Use the supplied matrix as a lookup, not probability multiplied by impact. Entries below are transcribed from the user's latest risk table. The supplied probabilities have no defined exposure period or supporting frequency data; preserve them as provisional ordinal judgements. Define probability per medical response case within a specified route segment and season before operational use. Do not interpret score differences as quantitative risk reductions or sum the scores into an expected-loss measure.

| Probability / Impact | 1 | 2 | 3 | 4 | 5 |
|---|---:|---:|---:|---:|---:|
| 5 | 2 | 3 | 6 | 9 | 12 |
| 4 | 2 | 3 | 5 | 8 | 11 |
| 3 | 1 | 2 | 4 | 7 | 10 |
| 2 | 1 | 2 | 3 | 5 | 8 |
| 1 | 1 | 1 | 2 | 3 | 5 |

Proposed review bands, requiring team approval: 1-3 routine owner review; 4-6 CCB treatment review; 7-9 priority treatment plus designated safety/clinical review; 10-12 escalation and unresolved-risk restriction for the affected operational scenario. These bands are project proposals, not a legend present in the image. Every impact-5 risk receives explicit catastrophic-consequence review regardless of score. Mandatory compliance is not waivable through a low matrix score. Operational release requires clinical/operator/regulatory gates in addition to these bands.

Avoid: remove the unsafe mode from the operational envelope and document the alternative. Control: reduce probability or consequence through verified measures. Delegate: assign delivery to a competent organisation through an agreed interface and service obligation; retain system integration accountability. Accept: document the remaining risk, justification, approver, exposure conditions, contingency and expiry/review trigger after controls are evidenced. No residual risk is accepted by this draft.

## 6. Risk-to-configuration treatment register

| Risk and supplied rating | Treatment and controlled decision | Proposed operational owner | Release evidence / contingency |
|---|---|---|---|
| R1 Emergency report issues: I3 P4, score 5 | CONTROL: mandatory minimum report, unique case ID, explicit missing-data flags and acknowledgement; CI-04. Do not make a complete report a prerequisite for an urgent alert. | MRCC reporting lead and ship master | Inject incomplete/duplicate reports and verify correct case capture; use voice fallback and confirm receipt. |
| R2 Misinterpretation of case: I5 P2, score 8 | CONTROL + DELEGATE clinical judgement to TMAS; structured history, clinician-approved escalation, uncertainty and repeat-assessment rules; CI-05. AVOID autonomous diagnostic closure as the sole decision basis. | TMAS clinical lead | Clinician-reviewed scenarios and disagreement analysis; escalate uncertain or deteriorating cases. |
| R3 Rescue crew unavailable: I5 P1, score 5 | CONTROL + DELEGATE staffing to an agreed provider with qualified backup, mobilisation obligations and roster updates; CI-06. ACCEPT only evidenced residual availability exposure. | Medical/aviation staffing providers | Roster and qualification audit; backup mobilisation exercise; trigger alternative provider/diversion if unavailable. |
| R4 Evacuation transport unavailable: I5 P3, score 10 | CONTROL with live readiness, backup transport agreements and replenishment/maintenance provisions; CI-07. AVOID promising universal immediate air response. | Transport operator and response coordinator | Availability records and concurrent-demand exercise; initiate sea/diversion/onboard-care plan. |
| R5 First-aid equipment unavailable: I3 P2, score 3 | CONTROL + DELEGATE inventory readiness to vessel operator; sealed kits where suitable, expiry checks, replenishment, compatibility records; CI-08. | Vessel operator / medical equipment lead | Pre-departure audit and replenishment drill; TMAS advice based on actual inventory. |
| R6 On-vessel deterioration: I3 P3, score 4 | CONTROL through monitoring, reassessment and prolonged-care capability matched to credible delay; CI-05/08/09. | Onboard care lead supported by TMAS | Delayed-rescue exercise and equipment endurance evidence; reassess urgency and diversion. Review whether I3 adequately covers fatal outcomes. |
| R7 In-flight deterioration: I3 P2, score 3 | CONTROL transport assessment, monitoring, escort competence, secured equipment and supply reserves; CI-08/09. DELEGATE delivery to medical transport provider. | Transport clinical lead | Simulated deterioration and power/oxygen interruption exercise; diversion plan. Review I3 if death is credible. |
| R8 Unable to reach vessel: I5 P2, score 8 | AVOID launches outside approved limits; CONTROL via position updates, reachable rendezvous, fuel/range assessment and alternative routing; CI-01/07/09. | Flight operator, master and response coordinator | Route/season coverage analysis and extraction assessment; icebreaker rendezvous or vessel diversion. |
| R9 Suitable medical facility unavailable: I5 P2, score 8 | CONTROL + DELEGATE receiving-care provision through capability/acceptance agreements, alternate destination and onward-transfer plan; CI-09. | Receiving network coordinator | Verify required clinical capability and acceptance during exercise; select alternate before committing transport where practicable. |
| R10 Regulatory non-compliance: I4 P1, score 3 | AVOID unauthorised configurations/missions; CONTROL applicability register, approvals and clearance workflow; CI-10. DELEGATE compliance tasks to competent providers without relinquishing integration assurance. | Compliance lead and authorised operators | Applicable approvals verified for configuration, area and mission; no release on a missing mandatory approval. |
| R11 Vessel-MRCC miscommunication: I5 P4, score 11 | CONTROL common message format, position datum, UTC timestamp, read-back, acknowledgement, language support and independent communications fallback; CI-04. | MRCC communications lead and ship master | Wrong-coordinate, lost-link and language exercises; confirm position and switch channels under an agreed procedure. |

R1 concerns completeness and registration of the report; R11 concerns correct exchange and shared understanding. They overlap and may share causes. Analyse their dependencies rather than treating them as independent events. R4 is availability of transport; R8 is ability of an available asset to reach and recover the patient.

Residual scores remain TBD until evidence supports reassessment. Clinical deterioration can be fatal: review the supplied I3 ratings for R6/R7 and possibly R1/R5 using explicit consequence definitions. Do not silently change the user's input.

## 7. Preliminary tradespace exploration

Decision: which architecture should be developed as the CDR reference configuration? This is a qualitative screening study using the existing concept and engineering judgement. No measured cost, response-time or reliability results are available. Scores below are illustrative preference judgements, not verified performance.

| Alternative | Configuration | Strength | Main limitation / risk exposure |
|---|---|---|---|
| A Shore-centred | TMAS plus shore-based helicopter evacuation; ship first aid | Fewer coordination interfaces; potentially rapid where reachable | R4/R8 concentration; weather and range limit coverage |
| B Icebreaker-centred | TMAS plus icebreaker rendezvous, treatment and onward evacuation | On-scene treatment platform when suitably located | Rendezvous delay, escort conflict, shared-asset availability and sea-transfer hazards |
| C Hybrid coordinated | TMAS + shore air transport + contracted icebreaker support + onboard prolonged care + receiving network | Multiple response paths; consistent with the model's capabilities | Greater integration burden and recurring readiness cost; common weather failures remain |
| D Hybrid with enhanced communications | C plus independent communication paths, compact structured reporting and rehearsed degraded operation | More resilient reporting and coordination, directly addressing R11/R1 | Additional procurement, integration and maintenance; does not fix range or hospital gaps |

Medical cargo UAV delivery may supplement B-D if justified. It is not counted as a replacement for patient evacuation or a qualified escort. Introducing an uncrewed patient-carrying aircraft requires a separate safety, clinical and regulatory trade study.

Hard gates before scoring any operational configuration: lawful operation; clinically acceptable transport/treatment capability; demonstrated communications fallback; achievable extraction; identified receiving pathway; and credible support until care arrives. A low-cost configuration failing a hard gate is infeasible for that scenario. The screening below is conditional on those gates being achievable; none is yet demonstrated across the NSR.

Proposed criteria and weights: timely access to appropriate care 30%; resilience 25%; geographic/seasonal reach 20%; affordability 15%; CDR development simplicity 10%. Scores use 1=least favourable and 5=most favourable. Weighted score = sum(weight x preference score). Affordability is an assumed relative burden, not a cost estimate. Scope is the full project operating concept, not a short coastal route.

| Alternative | Timely care 30% | Resilience 25% | Reach 20% | Affordability 15% | Simplicity 10% | Weighted score / 5 |
|---|---:|---:|---:|---:|---:|---:|
| A | 2 | 2 | 2 | 4 | 5 | 2.60 |
| B | 2 | 3 | 3 | 3 | 3 | 2.70 |
| C | 4 | 4 | 4 | 2 | 2 | 3.50 |
| D | 4 | 5 | 4 | 1 | 1 | 3.50 |

Interpretation: C and D tie under the assumed weights. B remains relevant as a response mode, and A could be appropriate for a restricted coastal sector. The table does not establish that either hybrid meets a clinical time window across the entire route.

Sensitivity: shift 10 percentage points from timely care to resilience (20/35/20/15/10): A=2.60, B=2.80, C=3.50, D=3.60. Shift 10 points from timely care to affordability (20/25/20/25/10): A=2.80, B=2.80, C=3.30, D=3.20. C versus D is preference-sensitive. With these assumed scores, D-C equals the resilience weight minus the affordability weight minus the simplicity weight. Also, reducing D's assumed resilience score from 5 to 4 makes its original total 3.25: the supposed redundancy benefit must be demonstrated.

Recommendation: carry C and D forward as shortlisted configurations. Use C as the working architecture reference and make resilient communications an unresolved safety requirement to be closed through testing and cost evidence. Do not approve operational use of C without satisfactory R11 controls. Select D if independent-path testing demonstrates meaningful improvement and its lifecycle burden is supportable. Independent paths must not share an unexamined single antenna, power source or network dependency.

## 8. Quantitative study needed to close the trade

For representative western, central and eastern sectors and navigable/icing seasons, compare direct air, icebreaker-assisted and diversion pathways. Obtain actual vessel distributions and people aboard, case rates, asset locations and availability, weather histories, aircraft performance, fuel sites, deck constraints and hospital capabilities. Annual unique ship count alone cannot determine medical demand.

Model time to first competent care separately from time to definitive care:
T_definitive = reporting + assessment/decision + mobilisation + travel-to-patient + stabilisation/extraction + transport + handover.
Some tasks run in parallel; use an activity network rather than blindly adding overlapping durations. Model patient-specific clinical deadlines with clinical authority input, not a universal golden-hour claim.

Compare: fraction of cases handed over within their clinical window; first-care delay; median and 90th/95th percentile handover time; probability of no feasible pathway; unserved cases under simultaneous demand; communication completion and recovery; lifecycle cost; icebreaker escort disruption. Use scenario simulation or Monte Carlo when calibrated inputs exist, preserving shared weather and infrastructure dependencies. Do not assume backup availability is statistically independent.

Collect a verified performance/cost range for each option, rerun scores and sensitivity, and record the decision with rejected alternatives and residual risks in CI-13. No quantitative evacuation coverage or savings are claimed by this preliminary study.

## 9. Verification, acceptance and monitoring

| Gate | Required evidence | Accountable review |
|---|---|---|
| CDR baseline release | Manifest and hashes; scenario consistency; numbered draft requirements; owners; risk links; open items with closure responsibility | Project CCB |
| Allocated baseline | Agreed interfaces, component requirements, external responsibility acceptance and updated trade evidence | CCB + affected providers |
| Product / operational release | Qualified equipment configuration, clinical/operator approvals, tested readiness, end-to-end exercises, documented residual decisions | Authorised service owner and clinical/aviation authorities |

Proposed prototype tests: incomplete report and acknowledgement (R1); ambiguous case with escalation (R2); unavailable crew/aircraft (R3/R4); missing kit (R5); delayed evacuation with deterioration (R6); in-flight equipment interruption (R7); unreachable vessel (R8); hospital refusal (R9); missing clearance (R10); wrong coordinates and lost link (R11). These are simulated exercises; they do not authorise clinical practice. Numerical pass criteria must be approved before testing and cannot be invented after observing results.

Accept residual risk only with its configuration revision, evidence, exposed scenarios, remaining consequence, rationale, contingency, accountable approver and review date. Acceptance expires on relevant configuration, operational-envelope or provider changes. Review R4/R11 first, plus all impact-5 scenarios. Do not label a risk closed merely because a mitigation document exists.

Ilya maintains weekly pre-CDR configuration/risk status: released revisions, pending changes, open anomalies, missing evidence and overdue actions. Reassess after failed exercises, incidents, provider changes, software/equipment changes and changes in season/coverage. Audit that requirements match the model, implemented interfaces match specifications, and deployed items match the released manifest. Preserve failed results and superseded decisions.

## 10. Immediate action list

1. Ilya: issue the R1-R11 register and matrix policy as draft; preserve the old register separately; build the release manifest.
2. Evgeniya: define clinical time-window method, probability exposure, consequence levels, operational envelope and applicable rules with competent external input.
3. Ivan: reconcile model scenarios and component allocations; keep C/D open pending trade evidence.
4. Sergey: draft reporting and handover interfaces and meaningful scenario acceptance tests.
5. Whole team: review ratings, criteria/weights and CI ownership; identify unresolved external authorities; approve only the complete, identified CDR package.

## References

Project sources are listed in section 1; the user-supplied eleven-risk image is the current risk input. General method references (not NSR-specific operational approvals):
- NASA, Configuration Management: https://www.nasa.gov/reference/6-5-configuration-management/
- NASA, System Design Processes (trade studies): https://www.nasa.gov/reference/4-0-system-design-processes/
- IMO, Polar Code: https://www.imo.org/en/ourwork/safety/pages/polar-code.aspx
- IMO, MSC/Circ.960, Medical Assistance at Sea: https://wwwcdn.imo.org/localresources/en/OurWork/Safety/Documents/Documents%20relevant%20to%20GMDSS/MSC.1-Circ.960.pdf
