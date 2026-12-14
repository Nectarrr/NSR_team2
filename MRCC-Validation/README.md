# MRCC validation workspace

Run a local comparison of Polar Dispatch 1.5 and a conventional MRCC workspace. Both interfaces share one exercise clock, scenario definitions and simulated provider replies. The conventional screens represent a workflow based on the documented functions of Poisk-More and Viktoriya-Next.

## Start the workspace

Use Python 3.9 or later and a current browser. From the repository root, run the following command.

```bash
python3 start.py
```

On Windows, use `py -3 start.py`. Open the **Validation** address printed in the terminal or select **Open validation test** on slide 21. The operator and facilitator can use the same browser. The launcher chooses a free local port if 4182 is occupied.

The project’s `Polar-Dispatch/` folder is a copy of Polar-Dispatch 8. The exercise uses the copy’s browser interface and coordination rules through its own simulator. Python saves run data under `data/runs/`. Use `MRCC_RUN_DIR` to choose a different results folder. Keep the terminal and operator tab open and visible during scored runs so the browser processes messages on schedule. Reloading the operator tab preserves the run and elapsed time.

## Run an exercise

1. On **Run setup**, enter a pseudonymous participant code. Choose the scenario, condition and version manually, or select a slot in the run order table. The letters in the slot identify the condition and case version. The right-hand four-run sequence also includes the scenario letter.
2. Use the same participant code and provider delay across their runs. The five-second delay is the standard exercise setting. The two- and fifteen-second settings are available for sensitivity checks. Mark rehearsals as **Practice run**.
3. Select **Open operator run**. The participant reads the briefing, then selects **Start exercise** to reveal the case and start the clock.
4. Use **Send report** for a readiness, hold or verified hospital status report. A readiness report asks for the planned hospital, aircraft, UTC ETA, patient acceptance reference and transport acceptance reference. A transfer status report asks for the verified patient holder, revised UTC ETA and the receiving crew’s reference.
5. When the run ends, record the participant’s effort rating. Return to **Run setup** for the next slot.

| Condition | Operator workflow |
| --- | --- |
| A · Separate tools | Incident log, vessel traffic, resources and communications with manual follow-up. |
| M · Explicit follow-up | Same interface as A. The briefing assigns explicit ownership of outstanding transfers. Available in R. |
| P · Polar Dispatch | The integrated copy with automatic checks, a case timeline and the same simulator communications and reporting controls. |

The separate tools allow search, a side-by-side communications view, a batch of independent requests and delegation of downstream aviation checks to the air operator. **Delivery acknowledges transmission. Provider acceptance is a separate message.**

## Facilitator walkthrough

Read this section separately from the operator briefing. Use it in practice, then follow the run order for scored sessions.

| Scenario | Start state and workflow | Primary measurement |
| --- | --- | --- |
| D · Direct evacuation | Start with a registered incident. Check vessel position and resources, record the clinician’s assessment and the MRCC decision, then save the itinerary. Send independent requests in Communications or use **Initiate Mission Coordination** in Polar. A manual operator can delegate flight planning and aviation coordination with the transport request, or file them once transport accepts. Use the provider evidence to send the readiness report. | Time from case reveal to the first correct readiness report. Limit 240 seconds. |
| W · Hospital withdrawal | Start with a confirmed plan before departure. At about 15 seconds the original hospital withdraws. Send a **Hold mission** report. Release the transport commitment, select the alternative in the liaison message and reconfirm the changed itinerary. In Polar, withdraw the Transport Operator group if required, then select **Resume coordination** after editing the plan. A delayed provider approval for the old plan follows the first revised request. | Time from withdrawal delivery to the first correct revised report. Limit 225 seconds from the scheduled withdrawal. |
| R · Rendezvous transfer | Start after departure. Around 20 seconds the sending vessel reports completion. Identify the current aircraft and ask that crew to verify the patient holder and ETA in Communications. Report the verified status, then record the transfer, arrival and hospital handover as the confirming reports arrive. The hospital receipt arrives separately from landing. | Time from the disputed transfer message to the first correct hospital update. Primary window 90 seconds. The run continues through the handover, ending at 180 seconds. |

In R the exercise clock governs when messages arrive. The ETA in each message is the projected hospital arrival in the simulated operation. Use the message reference when recording a milestone. The incident log and Polar timeline retain both an event time and its time of entry. The evaluator checks the external confirmation separately from the journal entry.

## Compare and export

The **Results** page shows per-run outcomes and critical errors, success counts by condition, and paired differences. Pairing uses the first scored attempt for each participant, scenario, condition and reply delay. Unsuccessful attempts take the full time limit for the capped-time comparison. The median among pairs where both runs succeeded is shown separately when available. A positive saving favours the second condition in the row. Practice runs can be viewed in history and are excluded from comparisons.

Use **Export CSV** for per-run metrics. **Export JSON** includes condition summaries and paired differences. Open a finished run’s **Log** to export message delivery, requests, provider decisions, operator action times, reports and scoring notes. **Results** treats the simulated flight and sea travel as scenario context. Its measurements concern coordination.

## Verify and maintain

- `lab/scenarios.mjs` defines the case variants, resources, conditions and run order.
- `lab/provider.mjs` schedules delivery and provider decisions for both interfaces.
- `lab/run.mjs` injects the scenario events and records operator actions.
- `lab/scoring.mjs` evaluates reports and actual handover evidence, then pairs the results.
- `public/` contains the operator and facilitator screens. `public/worker.mjs` runs the shared scenario and scoring code in the browser.
- The repository’s `start.py` serves the files and saves run records on the viewer’s computer.

Before collecting scored data, rehearse each scenario with a facilitator. Review the conventional workflow with a maritime or rescue dispatcher when available. The timing assumptions and case data are synthetic. The two simulated workflows support an exploratory comparison with the published Dikson procedures. [Dikson basin plan, §§2.3–2.3.2](https://morspas.ru/upload/iblock/462/7wkut82o6jpf5nvmduafyu8pudck0cnf.pdf#page=11) · [Marine Rescue Service description of the coordination tools](https://morspas.ru/press-center/news/predsedatel-morskoy-kollegii-rf-nikolay-patrushev-poznakomilsya-s-rabotoy-mskts-dikson/).
