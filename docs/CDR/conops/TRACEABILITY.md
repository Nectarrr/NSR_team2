# Capella-to-ConOps traceability

Model source — local `ivan` semantic commit `39bc2f38eebdd6b887af716cb3bcb566fe4c25e2`. Presentation reference — `jennie` `c9038488b1d3c604d03a7bf226a60870644cc853`. The Capella index SHA-256 is `6081acfbe9a698d514e89f5cf734385b83b5fa02af880911fd526435080b4ecf`. The packaged AIRD and SVGs reflect the matching local export. Search for a visible element by UUID in its diagram, or select the scenario message and follow the linked exchange and function records. Workbook IDs come from `Project/CDR/NSR_Requirements (2).xlsx`, tabs Needs, OA, System requirements, Trace SyR and SyR allocation. Workbook identifiers are independent of Capella UUIDs.

## Context and decision authority

| Stage | Actual Capella element | UUID | Evidence |
|---|---|---|---|
| S0 | Patient | `5fdea450-3209-47e2-a092-b23e031a7cb1` | Operational entity and PDR p.5 operand wording |
| S0 | Ship | `6c7bad2c-6c3d-4c34-bc64-cf9763ee481a` | Operational entity and ES-1/2/3 alert lifeline |
| S0 | Provide qualified medical care to people on ships | `442a2164-5027-46e6-ae6d-0f93b1da6f5b` | OCB operational capability, SN-01–04 |
| S0 | Marine rescue service MRCC | `f9bcf9ba-4096-4704-87ab-2c4f43e1ce9c` | Operational entity, OAB |
| S0 | Ambulance System | `aaea3b8a-59d2-4b59-92dc-22d2c92297ef` | CSA/SAB system boundary |
| S0 | Marine rescue service MRCC | `0520c024-5c76-436c-9811-63ab4e59097e` | SAB, external system actor |
| S0 | Marine rescue service MRCC | `f2c7ed9d-0c09-4803-88d3-57af1ced51dd` | LAB, external logical actor |
| S0 | LC-01 Telemedicine centre | `1545153a-24e8-4189-94d3-4b687d7c9802` | LAB, inside Logical System |
| S0 | LC-02 Flight operations centre | `15d21ed3-ba3e-4f85-afda-fabfd552403d` | LAB, inside Logical System |
| S0 | LC-03 Patient air transport | `d6e9d4fb-8ecc-4aca-ac70-e1f84bfaccdb` | LAB, inside Logical System |
| S0 | LC-04 Medical cargo air delivery | `d4bfd03a-8248-47a2-a5d0-9ff7e1c7792f` | LAB, inside Logical System |
| S3 | Decide mode, task assets | `5d3e5514-96d6-4c28-a433-c156ea421fa8` | OA-05, allocated to MRCC. Stage previews are illustrative. |
| S3 | SC-3 Evacuate patient directrly from the ship | `0a5d64e6-fa75-4d58-9fa4-84ee2638f625` | MCB and ES-2, SN-02 |
| S3 | SC-4 Evacuate a patient through an icebreaker | `46304f3f-a7f2-46c7-a923-a15d8e753646` | MCB and ES-3, SN-02 |
| S3 | SC-2 Deliver medical supplies to a ship | `853aef14-8657-4c4a-949b-3f03033c0daa` | MCB, SN-03/17 |
| S3 | Supplies delivery by air | `c4141c46-f9d7-40cf-9392-df91e1ae9d8b` | SA functional chain, ES-1 event 10, SyR-19–22 |
| S3 | Supplies delivery by sea when flight is impossible | `d1994b62-ae9f-40b8-b9ad-2daad50dfe0a` | Native SA functional chain, ES-1 events 11/12 |

## Operational events

This table uses exact scenario event names and associated SA exchange UUIDs. The actor column gives the operational participants visible in the scene. Scenario lifelines can instead show the system boundary (e.g. Ambulance System for functions performed by TMAS or medical aviation). Each native scenario retains its own ordering. Equivalent common exchanges use ES-1 as the reference where they recur at the same position in ES-2 and ES-3.

| Stage | Path | Scenario event and native name | Operational direction | Source function → target function | Sequence message UUID | SA exchange UUID | Workbook anchors |
|---|---|---|---|---|---|---|---|
| S1 | All | ES-1.1 Medical alert | Shipmaster → MRCC | Report medical emergency → Recive alert | `c6cb7114-5714-4689-b6b4-44824acd00f3` | `c146fe25-9cf7-4ddb-b3c3-dd19e2d1a742` | OA-01/04, OI-21, SyR-01 |
| S2 | All | ES-1.2 Case data | MRCC → TMAS doctor | Recive alert → Remote medical advice | `685f1084-4ff1-48d2-bfa5-c59801cbe6f5` | `33eb8957-85da-4f00-9474-e54753919bbc` | OA-04/06, OI-02, SyR-01 |
| S2 | All | ES-1.3 Clinical data | Shipmaster → TMAS doctor | Report medical emergency → Remote medical advice | `3c10a0c6-1bd0-4c9d-9c84-24875a6aae5e` | `4031b0ef-bf5c-4860-8ff4-c79793c16933` | OA-01/06, OI-01, SyR-04 |
| S2 | All | ES-1.4 Assessment | TMAS doctor | Remote medical advice → Advise treatment and destination | `1e4cc79f-dd08-428f-a212-f9c0bcdfc1ef` | `4ba9d28e-1441-4913-ac31-c8c0f1a0cb4e` | OA-06/07, OI-03, SyR-07 |
| S2 | All | ES-1.5 Treatment advice | TMAS doctor → Ship doctor | Advise treatment and destination → Give first aid under guidance | `ac339fe6-e44a-415d-a91f-e9712100a159` | `3196469a-6363-4f7e-82ec-21b66e33474e` | OA-07/02, OI-04, SyR-11 |
| S2 | All | ES-1.6 Urgency class, destination | TMAS doctor → MRCC | Advise treatment and destination → Decide mode, task assets | `f8acd972-061d-4b42-8352-1fffa31d4a66` | `4da0f680-0e04-40bb-8262-db963dca7f04` | OA-07/05, OI-06, SyR-07–10 |
| S2 | All | ES-1.7 Weather forecast | Roshydromet → MRCC | Provide weather and ice forecast → Decide mode, task assets | `a28e1a50-9e46-441c-b994-7c3852a944bf` | `faed8a4a-d794-4739-9f1c-c3c7c08baf90` | OA-19/05, OI-28 |
| S3 | Direct | ES-2.8 Responce decision | MRCC → TMAS doctor | Decide mode, task assets → Advise treatment and destination | `89f370b2-767b-45df-bfcb-7cb90e55f759` | `a8dd9fc5-7a0a-4739-8c47-7dec9062fbc7` | OA-05/07, OI-32, SyR-13/14 |
| S3 | Supply | ES-1.8 Responce decision | MRCC → TMAS doctor | Decide mode, task assets → Advise treatment and destination | `107f8128-1b47-4957-a153-de9d2d4cdbfc` | `a8dd9fc5-7a0a-4739-8c47-7dec9062fbc7` | OA-05/07, OI-32, SyR-14 |
| S4 | Ice | ES-3.8 Meeting request | MRCC → icebreaker | Decide mode, task assets → Meeting, take the patient on board | `e4a0174b-1425-4630-837e-5d623b704be1` | `cce67af1-b40e-45b6-8465-ea694519e199` | OA-05/08, OI-10, SyR-30 |
| S4 | Ice | ES-3.9 Meeting conformation | Icebreaker → MRCC | Meeting, take the patient on board → Decide mode, task assets | `e2bf8105-4a80-4488-b5f0-b444956c0a57` | `9d29d087-f91f-470c-aec4-4a1a4480ae12` | OA-08/05, OI-33, SyR-30 |
| S4 | Ice | ES-3.10 Responce decision | MRCC → TMAS doctor | Decide mode, task assets → Advise treatment and destination | `ee8e96df-187e-4f3e-8614-c91b2a49315b` | `a8dd9fc5-7a0a-4739-8c47-7dec9062fbc7` | OA-05/07, OI-32, SyR-13 |
| S4 | Ice | ES-3.11 Treatment plan | TMAS doctor → Icebreaker's doctor | Advise treatment and destination → Treat on board the icebreaker | `cba97195-01ac-417f-b831-935d32e13857` | `fad49808-10bc-4189-933b-b758ccda6e98` | OA-07/09, OI-07, SyR-13 |
| S4 | Ice | ES-3.12 Mission tasking | MRCC → EMERCOM aviation | Decide mode, task assets → Plan the flight | `b65fe8f5-a000-48be-ba4b-27ebfa430680` | `49a088a8-eed5-48c4-bceb-ccdecc2c142a` | OA-05/16, OI-13, SyR-23/24 |
| S4 | Ice | ES-3.13 Weather forecast briefing | Roshydromet → EMERCOM aviation | Provide weather and ice forecast → Plan the flight | `5c44d533-b98a-490d-bbd6-120028351d2e` | `51ec7090-bac1-4e1f-b39b-7c833ad442a2` | OA-19/16, OI-29, SyR-27/29 |
| S4 | Direct | ES-2.9 Mission tasking | MRCC → EMERCOM aviation | Decide mode, task assets → Plan the flight | `4c7647b2-87b7-4c0c-8516-970fd6c7f32e` | `49a088a8-eed5-48c4-bceb-ccdecc2c142a` | OA-05/16, OI-13, SyR-23/24 |
| S4 | Direct | ES-2.10 Weather forecast briefing | Roshydromet → EMERCOM aviation | Provide weather and ice forecast → Plan the flight | `b8d02ae5-814a-4288-8680-1bea3cdc600e` | `51ec7090-bac1-4e1f-b39b-7c833ad442a2` | OA-19/16, OI-29, SyR-27/29 |
| S4 | Supply | ES-1.11 Supplies delivery request | MRCC → icebreaker | Decide mode, task assets → Deliver medical supplies by sea | `6967e6ea-1fb9-4bc6-897b-8ae86b9094c8` | `7390aa00-9eba-404e-b810-6d893717fda9` | OA-05/10, OI-11 |
| S5 | Ice | ES-3.14 Flight plan | EMERCOM aviation → Rosaviation | Plan the flight → Clear the flight | `3f087c64-9e9c-46c7-b38c-0a2a10520d5c` | `c7b1b218-c63b-432d-b90a-f4f00ef68a1d` | OA-16/11, OI-14, SyR-23 |
| S5 | Ice | ES-3.15 Flight acceptance | Rosaviation → EMERCOM aviation | Clear the flight → Plan the flight | `7d4a702c-5441-483c-8b9f-02861a8c4f59` | `86378b63-94e2-4b3a-8f2a-e78845dd2f6b` | OA-11/16, OI-15, SyR-28 |
| S5 | Ice | ES-3.16 Flight ETA | EMERCOM aviation → MRCC | Plan the flight → Decide mode, task assets | `9c407f25-4eaf-4134-86a2-cfbb7d0ebd39` | `3656c735-1916-4a61-89e6-b7193b068035` | OA-16/05, OI-25, SyR-24–26 |
| S5 | Ice | ES-3.17 Evacuation notice | MRCC → Ship doctor | Decide mode, task assets → Prepare patient for transfer | `e986c42c-9d6e-4c39-9468-54c5ea0ed769` | `05113fdc-313c-4ef0-89e3-71ac734b1f4e` | OA-05/03, OI-22 |
| S5 | Ice | ES-3.18 Pre-alert | MRCC → Hospital | Decide mode, task assets → Recieve and treat patient | `2da8911e-2f5b-45c2-b5e6-54734176789f` | `876bde93-2d62-45f9-9b7d-5f2a11036b77` | OA-05/15, OI-12, SyR-26 |
| S5 | Direct | ES-2.11 Flight plan | EMERCOM aviation → Rosaviation | Plan the flight → Clear the flight | `ffc58c16-b6ca-4e1d-9f39-68b5db3bbd6e` | `c7b1b218-c63b-432d-b90a-f4f00ef68a1d` | OA-16/11, OI-14, SyR-23 |
| S5 | Direct | ES-2.12 Flight acceptance | Rosaviation → EMERCOM aviation | Clear the flight → Plan the flight | `2820cdf3-e0b3-48e5-abe1-c5f9835c4a45` | `86378b63-94e2-4b3a-8f2a-e78845dd2f6b` | OA-11/16, OI-15, SyR-28 |
| S5 | Direct | ES-2.13 Flight ETA | EMERCOM aviation → MRCC | Plan the flight → Decide mode, task assets | `52588be1-66da-4c26-80f3-94cc7544cbd0` | `3656c735-1916-4a61-89e6-b7193b068035` | OA-16/05, OI-25, SyR-24–26 |
| S5 | Direct | ES-2.14 Evacuation notice | MRCC → Ship doctor | Decide mode, task assets → Prepare patient for transfer | `cf35e947-be94-4872-9d1d-20d49223878c` | `05113fdc-313c-4ef0-89e3-71ac734b1f4e` | OA-05/03, OI-22 |
| S5 | Direct | ES-2.15 Pre-alert | MRCC → Hospital | Decide mode, task assets → Recieve and treat patient | `03f35f60-08c8-43cc-bfb7-0f5b3637711d` | `876bde93-2d62-45f9-9b7d-5f2a11036b77` | OA-05/15, OI-12, SyR-26 |
| S6 | Direct | ES-2.16 Flight order | EMERCOM aviation | Plan the flight → Fly to the ship or icebreaker | `f5184a07-8c3a-45a0-8b66-bb596321303a` | `255ac652-6100-4ebd-8b51-3deabd2b12fe` | OA-16/12, OI-24, SyR-28/32 |
| S6 | Direct | ES-2.17 Aircraft on scene | EMERCOM aviation | Fly to the ship or icebreaker → Embark patient | `8ec14229-ed64-40c3-9547-860bd2cec298` | `5a0c7172-226d-4538-a7d3-380b0ef7fb5d` | OA-12/13, OI-18, SyR-40/42 |
| S6 | Direct | ES-2.18 Patient ready for transfer | Ship doctor → EMERCOM aviation | Prepare patient for transfer → Embark patient | `1ef44662-2703-432e-91b8-fcb658d525ea` | `4289e771-b4ea-4c32-91c1-9896bc2f8275` | OA-03/13, OI-23, SyR-40/42 |
| S6 | Direct | ES-2.19 Embarked patient | EMERCOM aviation | Embark patient → Transport with medical escort | `f7ffc00b-c88f-4b62-b9d7-7b1e69c03b0f` | `ac123f66-5a9d-45b7-a7ff-509b3e5e667f` | OA-13/14, OI-19, SyR-42–46 |
| S6 | Ice | ES-3.19 Patient | Ship doctor → icebreaker | Prepare patient for transfer → Meeting, take the patient on board | `5f22ebce-0e4f-45d4-9c56-ebb81a8311cc` | `49b8ee56-c87b-4697-b1d0-01a3cdd5d9cc` | OA-03/08, OI-09 |
| S6 | Ice | ES-3.20 Patient on board | Icebreaker → Icebreaker's doctor | Meeting, take the patient on board → Treat on board the icebreaker | `e5211f10-b397-470e-b013-40a38f8f7383` | `ef656b08-88eb-4388-8a83-015622dbd46b` | OA-08/09, OI-16, SyR-13 |
| S6 | Ice | ES-3.21 Flight order | EMERCOM aviation | Plan the flight → Fly to the ship or icebreaker | `6a0320b6-a47b-4655-b105-b817a75a2b9f` | `255ac652-6100-4ebd-8b51-3deabd2b12fe` | OA-16/12, OI-24, SyR-28/32 |
| S6 | Ice | ES-3.22 Aircraft on scene | EMERCOM aviation | Fly to the ship or icebreaker → Embark patient | `5e829204-1e8c-4015-a743-f8bd0d66e817` | `5a0c7172-226d-4538-a7d3-380b0ef7fb5d` | OA-12/13, OI-18, SyR-41/42 |
| S6 | Ice | ES-3.23 Stabilized patient | Icebreaker's doctor → EMERCOM aviation | Treat on board the icebreaker → Embark patient | `76ffc6e2-fef1-45fe-a5f0-fd785bf5054d` | `c30f5b8c-2867-4ecf-b17b-7eb7d56e4351` | OA-09/13, OI-17, SyR-41 |
| S6 | Ice | ES-3.24 Embarked patient | EMERCOM aviation | Embark patient → Transport with medical escort | `0028a0c5-07cc-4a0c-bd3e-ad4666357ca5` | `ac123f66-5a9d-45b7-a7ff-509b3e5e667f` | OA-13/14, OI-19, SyR-42–46 |
| S6 | Supply | ES-1.10 Medical cargo | Ambulance System → Ship | Deliver medical supplies by air → Give first aid under guidance | `c9f298b8-503e-4ab4-9744-3eaeac042003` | `c58d321c-bc6c-4764-930f-934ff3fe828e` | SyR-19–22 |
| S6 | Supply | ES-1.12 Medical cargo | Icebreaker → Ship doctor | Deliver medical supplies by sea → Give first aid under guidance | `5b7296bf-003c-4d18-bf81-f88c044a1936` | `db6b2498-ada5-4057-b023-dfb117425ba8` | OA-10/02, OI-08 |
| S7 | Direct | ES-2.20 Patient, medical record | Medical escort → Hospital | Transport with medical escort → Recieve and treat patient | `81d430cb-f4e5-4464-bcd9-17bc84e98999` | `3e0baba7-5230-4e96-89be-fe35be0bcf9c` | OA-14/15, OI-20, SyR-47/50 |
| S7 | Ice | ES-3.25 Patient, medical record | Medical escort → Hospital | Transport with medical escort → Recieve and treat patient | `08295586-5b34-4070-a02b-e207ae05f03c` | `3e0baba7-5230-4e96-89be-fe35be0bcf9c` | OA-14/15, OI-20, SyR-47/50 |
| S7 | Supply | ES-1.13 Patient condition | Ship doctor → TMAS doctor | Give first aid under guidance → Advise treatment and destination | `7c55c6a2-1926-48e5-9e68-b373f3eb53b6` | `aa2e1916-8bf5-4a3f-9a8b-b1edb0251769` | OA-02/07, OI-05, SyR-12/14 |
| S7 | Supply | ES-1.14 Treatment advice | TMAS doctor → Ship doctor | Advise treatment and destination → Give first aid under guidance | `25c6a19a-ad25-4319-a59b-3d098379a373` | `3196469a-6363-4f7e-82ec-21b66e33474e` | OA-07/02, OI-04, SyR-11/14 |

## Presentation behaviour and open evidence

| Stage | Presentation event or abstraction | Evidence status and limit |
|---|---|---|
| S0 | MRCC coordination workspace | User-confirmed operational viewpoint. MRCC appears outside the formal SAB and LAB boundary. The presentation workspace is illustrative. |
| S1 | Patient pulse, then MRCC case registration | Pulse is a visual cue. OA-01/04 and the SA alert establish the report. SyR-01 and LA `Register the case` support the case concept. |
| S2 | Ship and icebreaker positions and onboard capabilities, transport options and general hospital status | These assessment inputs are illustrative. Formal hospital acceptance for evacuation follows in S4. The weather input retains the ES-1.7 trace above. |
| S3 | Operator compares pathway previews and selects the strategy | The presentation depicts the decision as a local pulse at MRCC. The table above records the native MRCC-to-TMAS exchanges, including the ES-3 exchange shown later in S4. |
| S4 | For evacuation, request hospital acceptance, then confirm transport for the accepted facility | Simulated workflow informed by Polar Dispatch. The refusal exercise depicts Hospital A and Hospital B at separate illustrative locations, with separate simulated helicopter assignments and flight destinations. Acceptance, refusal and transport confirmation have no verified native exchange UUIDs. |
| S4 · ICE | Confirm onward transport, then request the icebreaker rendezvous when direct pickup from the ship is infeasible | Presentation sequence. Native ES-3 orders meeting request and confirmation (8–9) before mission tasking (12). The model inspector retains the native order. |
| S5 | Preparation confirmations and operator readiness review | Illustrative workflow. SyR-24–30 support flight timing, safety and pickup constraints. ES-2/3 include hospital pre-alert and Rosaviation acceptance. |
| S4–6 | Hospital stages cargo, the helicopter takes it to the icebreaker, and the icebreaker supplies the ship | This presentation combines an illustrative hospital-to-icebreaker air leg and an icebreaker-to-ship sea leg. ES-1.10 shows air delivery to the ship. ES-1.11/12 show the icebreaker request and sea delivery to the ship. Hospital sourcing, transport availability confirmation and the air-to-sea handoff are storyboard additions. |
| S6 | Status checks, transport progress and cargo receipt reported to MRCC | Simulated monitoring cues, presentation status only. No source UUID is assigned. SyR-44 supports in-flight vital-sign monitoring, with no numerical measurements depicted. |
| S4 | Transport unavailable before confirmation, candidate reassessment, alternative presented and MRCC approval | Polar Dispatch supports training provider decisions and availability screening. The combined contingency and operator approval sequence is an illustrative proposal. |
| S7 | Separate visual patient transfer and record flow | OA-14/15 and the joint exchange support both operands; LA exchange `03d89310-ffea-4765-8567-3a8a17f8a71f` and SyR-47/50 preserve the record association. The demo displays “Appropriate care received” on confirmed handover. |
| S6–7 | Onboard receipt closes the supply case in the presentation | The demonstration assumes the medicines are sufficient for this case and closes on the confirmed handoff. ES-1.13/14 remain the native follow-up exchanges in Capella. |

All screen durations are presentation timings. SyR-09, SyR-19 and SyR-24 are requirement targets. The current model includes four named native SA functional chains. The workbook's FC-5 reference remains a workbook discrepancy.
